import fs from "fs";
import path from "path";

// Resolve paths BEFORE loading Next.js standalone server (which calls process.chdir)
const API_DIST_DIR = __dirname;
const API_ROOT_DIR = path.resolve(API_DIST_DIR, "..");
const SEED_DB_PATH = path.resolve(API_ROOT_DIR, "prisma", "pcforge-seed.db");
const NEXT_SERVER_PATH = path.resolve(API_DIST_DIR, "../../web/server.js");

function prepareSqliteDatabase() {
  const runtimeDbPath = process.env.SQLITE_DB_PATH || "/tmp/pcforge.db";
  fs.mkdirSync(path.dirname(runtimeDbPath), { recursive: true });

  if (!fs.existsSync(runtimeDbPath)) {
    if (!fs.existsSync(SEED_DB_PATH)) {
      throw new Error(`Missing pre-seeded SQLite database at ${SEED_DB_PATH}`);
    }
    fs.copyFileSync(SEED_DB_PATH, runtimeDbPath);
    console.log(
      `[CloudRun Boot] Copied pre-seeded SQLite DB to ${runtimeDbPath}`
    );
  } else {
    console.log(`[CloudRun Boot] Using existing SQLite DB at ${runtimeDbPath}`);
  }

  process.env.DATABASE_URL = `file:${runtimeDbPath}`;
  process.env.USE_SQLITE = "true";
}

async function main() {
  const useSqlite =
    process.env.USE_SQLITE === "true" || !process.env.DATABASE_URL;

  const apiPort = Number(process.env.API_INTERNAL_PORT || 4000);
  const webPort = Number(process.env.PORT || 8080);

  // Guard so Next.js rewrites agree on internal API origin
  process.env.API_INTERNAL_ORIGIN = `http://127.0.0.1:${apiPort}`;

  if (useSqlite) {
    prepareSqliteDatabase();
  }

  // Dynamically require AFTER DATABASE_URL is configured
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { prisma } = require("./prisma") as typeof import("./prisma");
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createApp } = require("./app") as typeof import("./app");

  const app = createApp();
  const apiServer = await new Promise<import("http").Server>((resolve) => {
    const s = app.listen(apiPort, "127.0.0.1", () => {
      console.log(
        `[CloudRun Boot] Express API listening on http://127.0.0.1:${apiPort}/api/v1/health`
      );
      resolve(s);
    });
  });

  // Start Next.js standalone server on 0.0.0.0:$PORT in the same process
  process.env.HOSTNAME = "0.0.0.0";
  process.env.PORT = String(webPort);

  console.log(
    `[CloudRun Boot] Loading Next.js standalone server from ${NEXT_SERVER_PATH} on 0.0.0.0:${webPort}`
  );
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require(NEXT_SERVER_PATH);

  const shutdown = async () => {
    console.log("[CloudRun Boot] Shutting down...");
    apiServer.close();
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error("[CloudRun Boot] Fatal startup error:", err);
  process.exit(1);
});
