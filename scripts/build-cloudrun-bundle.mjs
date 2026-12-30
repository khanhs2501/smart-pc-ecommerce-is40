import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BUNDLE = path.join(ROOT, ".deploy-bundle");

function run(cmd, cwd = ROOT, envOverrides = {}) {
  console.log(`\n> ${cmd} (in ${path.relative(ROOT, cwd) || "."})`);
  execSync(cmd, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...envOverrides },
  });
}

function copyDir(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true, dereference: true });
}

function pruneNoise(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === ".cache" || entry.name === "cache") {
        if (full.includes(".next") || full.includes("node_modules")) {
          fs.rmSync(full, { recursive: true, force: true });
          continue;
        }
      }
      pruneNoise(full);
    } else if (
      entry.name.endsWith(".map") ||
      entry.name.endsWith(".d.ts") ||
      entry.name.endsWith(".d.cts") ||
      entry.name.endsWith(".d.mts") ||
      entry.name.endsWith(".tsbuildinfo")
    ) {
      fs.rmSync(full, { force: true });
    }
  }
}

function buildSqliteSchema(pgSchemaSrc) {
  const enums = {};
  // Extract and strip enum blocks
  let sqliteSchema = pgSchemaSrc.replace(
    /enum\s+(\w+)\s*\{([\s\S]*?)\}/g,
    (_match, name, body) => {
      const values = body
        .split("\n")
        .map((line) => line.replace(/\/\/.*$/, "").trim())
        .filter(Boolean);
      enums[name] = values;
      return "";
    }
  );

  // Switch datasource provider to sqlite
  sqliteSchema = sqliteSchema.replace(
    /provider\s*=\s*"postgresql"/,
    'provider = "sqlite"'
  );

  // Set explicit generator output inside bundle's node_modules/.prisma/client
  sqliteSchema = sqliteSchema.replace(
    /generator\s+client\s*\{([\s\S]*?)\}/,
    (_match, body) => {
      const cleaned = body.replace(/output\s*=\s*"[^"]*"\s*/g, "").trim();
      return `generator client {\n  ${cleaned}\n  output = "../node_modules/.prisma/client"\n}`;
    }
  );

  // Replace enum field types with String and @default(VALUE) with @default("VALUE")
  const enumNames = Object.keys(enums);
  const allEnumValues = new Set(Object.values(enums).flat());

  sqliteSchema = sqliteSchema
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("//")) return line;

      let updated = line;
      for (const enumName of enumNames) {
        const re = new RegExp(`^(\\s*\\w+\\s+)${enumName}(\\??)(\\s|$)`);
        if (re.test(updated)) {
          updated = updated.replace(re, "$1String$2$3");
        }
      }

      // Replace standalone Json / Json? field types with String / String?
      updated = updated.replace(/^(\s*\w+\s+)Json(\??)(\s|$)/, "$1String$2$3");

      // Quote enum defaults
      updated = updated.replace(/@default\((\w+)\)/g, (m, val) => {
        if (allEnumValues.has(val)) {
          return `@default("${val}")`;
        }
        return m;
      });

      return updated;
    })
    .join("\n");

  return { sqliteSchema, enums };
}

if (process.env.SKIP_BUILD !== "1") {
  console.log("🚀 Building all workspaces for Cloud Run deployment...");
  run("npm run build");
} else {
  console.log("⏭️  SKIP_BUILD=1 set, reusing existing build artifacts...");
}

if (!fs.existsSync(path.join(ROOT, "apps/web/.next/standalone"))) {
  throw new Error(
    "Missing apps/web/.next/standalone — ensure output: 'standalone' is set in apps/web/next.config.ts"
  );
}

console.log("\n🧹 Cleaning .deploy-bundle...");
fs.rmSync(BUNDLE, { recursive: true, force: true });
fs.mkdirSync(BUNDLE, { recursive: true });

console.log("📦 Copying Next.js standalone server & assets...");
copyDir(path.join(ROOT, "apps/web/.next/standalone"), BUNDLE);
copyDir(
  path.join(ROOT, "apps/web/.next/static"),
  path.join(BUNDLE, "apps/web/.next/static")
);
if (fs.existsSync(path.join(ROOT, "apps/web/public"))) {
  copyDir(
    path.join(ROOT, "apps/web/public"),
    path.join(BUNDLE, "apps/web/public")
  );
}

console.log("📝 Writing Cloud Run root package.json, Procfile & .gcloudignore...");
fs.writeFileSync(
  path.join(BUNDLE, "package.json"),
  JSON.stringify(
    {
      name: "pcforge-is40-cloudrun",
      version: "1.0.0",
      private: true,
      scripts: {
        start: "node apps/api/dist/cloudrun-boot.js",
      },
      engines: {
        node: ">=22.0.0",
      },
    },
    null,
    2
  ) + "\n"
);

fs.writeFileSync(
  path.join(BUNDLE, "Procfile"),
  "web: node apps/api/dist/cloudrun-boot.js\n"
);

fs.writeFileSync(
  path.join(BUNDLE, ".gcloudignore"),
  `.git/
.env*
.venv/
venv/
__pycache__/
*.pyc
.next/cache/
node_modules/.cache/
.cache/
.turbo/
coverage/
*.map
*.d.ts
*.tsbuildinfo
`
);

console.log("📦 Copying Express API dist...");
const bundleApi = path.join(BUNDLE, "apps/api");
const bundlePrismaDir = path.join(bundleApi, "prisma");
copyDir(path.join(ROOT, "apps/api/dist"), path.join(bundleApi, "dist"));
fs.mkdirSync(bundlePrismaDir, { recursive: true });

console.log("📦 Installing lean API runtime dependencies (omit=dev, no PGlite)...");
const rootApiPkg = JSON.parse(
  fs.readFileSync(path.join(ROOT, "apps/api/package.json"), "utf8")
);
const apiRuntimeDeps = {
  "@google/genai": rootApiPkg.dependencies["@google/genai"],
  "@prisma/client": rootApiPkg.dependencies["@prisma/client"],
  bcryptjs: rootApiPkg.dependencies.bcryptjs,
  cors: rootApiPkg.dependencies.cors,
  dotenv: rootApiPkg.dependencies.dotenv,
  express: rootApiPkg.dependencies.express,
  jsonwebtoken: rootApiPkg.dependencies.jsonwebtoken,
  zod: rootApiPkg.dependencies.zod,
};

fs.writeFileSync(
  path.join(bundleApi, "package.json"),
  JSON.stringify(
    {
      name: "@pcforge/api",
      version: "1.0.0",
      private: true,
      main: "./dist/cloudrun-boot.js",
      dependencies: apiRuntimeDeps,
    },
    null,
    2
  ) + "\n"
);

run(
  "npm install --omit=dev --workspaces=false --no-audit --no-fund --ignore-scripts",
  bundleApi
);

console.log("📦 Copying @pcforge/shared...");
const bundleSharedDir = path.join(bundleApi, "node_modules/@pcforge/shared");
fs.mkdirSync(bundleSharedDir, { recursive: true });
fs.copyFileSync(
  path.join(ROOT, "packages/shared/package.json"),
  path.join(bundleSharedDir, "package.json")
);
copyDir(
  path.join(ROOT, "packages/shared/dist"),
  path.join(bundleSharedDir, "dist")
);

console.log("🗄️  Generating SQLite Prisma schema & client for Cloud Run...");
const pgSchemaSrc = fs.readFileSync(
  path.join(ROOT, "apps/api/prisma/schema.prisma"),
  "utf8"
);
const { sqliteSchema, enums } = buildSqliteSchema(pgSchemaSrc);
const sqliteSchemaPath = path.join(bundlePrismaDir, "schema.sqlite.prisma");
fs.writeFileSync(sqliteSchemaPath, sqliteSchema);

run(
  `./node_modules/.bin/prisma generate --schema=${JSON.stringify(sqliteSchemaPath)}`
);

// Append runtime enum maps to generated SQLite Prisma Client so @prisma/client imports match PostgreSQL
const bundlePrismaClientDir = path.join(
  bundleApi,
  "node_modules/.prisma/client"
);
const bundlePrismaIndexPath = path.join(bundlePrismaClientDir, "index.js");
let indexJs = fs.readFileSync(bundlePrismaIndexPath, "utf8");
const enumBlocks = Object.entries(enums).map(([name, values]) => {
  const entries = values.map((v) => `  ${v}: '${v}'`).join(",\n");
  return `exports.${name} = {\n${entries}\n};`;
});
const enumNamespaceEntries = Object.keys(enums)
  .map((name) => `  ${name}: exports.${name}`)
  .join(",\n");
const enumFooter = `\n// --- Appended SQLite Enum Compatibility Exports ---\n${enumBlocks.join("\n\n")}\nexports.$Enums = {\n${enumNamespaceEntries}\n};\n`;
indexJs += enumFooter;
fs.writeFileSync(bundlePrismaIndexPath, indexJs);

// Keep only Debian OpenSSL 3.0 query engine binary if multiple exist
if (fs.existsSync(bundlePrismaClientDir)) {
  for (const f of fs.readdirSync(bundlePrismaClientDir)) {
    if (
      f.startsWith("libquery_engine-") &&
      f !== "libquery_engine-debian-openssl-3.0.x.so.node"
    ) {
      fs.rmSync(path.join(bundlePrismaClientDir, f), { force: true });
    }
  }
}

console.log("🌱 Pushing SQLite schema & pre-seeding pcforge-seed.db...");
const seedDbPath = path.join(bundlePrismaDir, "pcforge-seed.db");
const seedDbUrl = `file:${seedDbPath}`;

run(
  `./node_modules/.bin/prisma db push --schema=${JSON.stringify(sqliteSchemaPath)} --skip-generate --accept-data-loss`,
  ROOT,
  { DATABASE_URL: seedDbUrl }
);

const seedTmpScriptPath = path.join(bundleApi, "_seed_tmp.cjs");
const seedExecScript = `
const path = require("path");
process.env.USE_SQLITE = "true";
process.env.DATABASE_URL = ${JSON.stringify(seedDbUrl)};
const { prisma } = require(${JSON.stringify(path.join(bundleApi, "dist/prisma.js"))});
const { seedDatabase } = require(${JSON.stringify(path.join(bundleApi, "dist/seed-runner.js"))});
seedDatabase(prisma)
  .then(() => prisma.$disconnect())
  .catch((err) => {
    console.error("SQLite seed failed:", err);
    process.exit(1);
  });
`;
fs.writeFileSync(seedTmpScriptPath, seedExecScript);
try {
  run("node _seed_tmp.cjs", bundleApi, {
    USE_SQLITE: "true",
    DATABASE_URL: seedDbUrl,
  });
} finally {
  fs.rmSync(seedTmpScriptPath, { force: true });
}

console.log("🧹 Pruning source maps, type declarations, and caches...");
pruneNoise(BUNDLE);

run(
  "du -sh .deploy-bundle .deploy-bundle/node_modules .deploy-bundle/apps/api/node_modules .deploy-bundle/apps/web && ls -lh .deploy-bundle/apps/api/prisma/pcforge-seed.db"
);
console.log("\n✅ Lightweight SQLite Cloud Run bundle ready at .deploy-bundle/");
