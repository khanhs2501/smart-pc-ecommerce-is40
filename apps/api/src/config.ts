import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

export const config = {
  port: Number(process.env.PORT || 4000),
  databaseUrl:
    process.env.DATABASE_URL ||
    "postgresql://pcforge:pcforge_secret@localhost:5432/pcforge_is40?schema=public",
  webOrigin: process.env.WEB_ORIGIN || "http://localhost:3000",

  jwt: {
    accessSecret:
      process.env.JWT_ACCESS_SECRET || "pcforge-is40-access-secret-key-2026",
    refreshSecret:
      process.env.JWT_REFRESH_SECRET || "pcforge-is40-refresh-secret-key-2026",
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "30m",
    refreshExpiresInDays: Number(process.env.JWT_REFRESH_EXPIRES_IN_DAYS || 7),
  },

  gemini: {
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "",
    model: process.env.GEMINI_MODEL || "gemini-helium",
  },

  vnpay: {
    tmnCode: process.env.VNP_TMNCODE || "PCFORGE1",
    hashSecret:
      process.env.VNP_HASHSECRET || "PCFORGEIS40VNPAYHASHSECRET2026ABCDEF",
    vnpUrl: process.env.VNP_URL || "",
    returnUrl: process.env.VNP_RETURN_URL || "http://localhost:3000/orders",
  },

  payos: {
    clientId: process.env.PAYOS_CLIENT_ID || "pcforge-payos-client-demo",
    apiKey: process.env.PAYOS_API_KEY || "pcforge-payos-api-key-demo",
    checksumKey:
      process.env.PAYOS_CHECKSUM_KEY || "PCFORGEIS40PAYOSCHECKSUMSECRET2026",
  },
};
