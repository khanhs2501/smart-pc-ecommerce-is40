import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __pcforgePrisma: PrismaClient | undefined;
}

const JSON_STRING_FIELDS = new Set(["specsJson", "rawCallbackJson"]);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== "object") return false;
  if (val instanceof Date || Buffer.isBuffer(val) || ArrayBuffer.isView(val)) {
    return false;
  }
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function prepareArgsForSqlite(val: unknown, currentKey?: string): unknown {
  if (currentKey && JSON_STRING_FIELDS.has(currentKey) && val !== null && val !== undefined) {
    if (typeof val === "object" && !(val instanceof Date)) {
      return JSON.stringify(val);
    }
    return val;
  }

  if (Array.isArray(val)) {
    return val.map((item) => prepareArgsForSqlite(item));
  }

  if (isPlainObject(val)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      // SQLite Prisma connector does not support Postgres `mode: "insensitive"` (LIKE is already case-insensitive for ASCII)
      if (k === "mode" && v === "insensitive") {
        continue;
      }
      out[k] = prepareArgsForSqlite(v, k);
    }
    return out;
  }

  return val;
}

function hydrateResultFromSqlite(val: unknown, currentKey?: string): unknown {
  if (
    currentKey &&
    JSON_STRING_FIELDS.has(currentKey) &&
    typeof val === "string"
  ) {
    try {
      return JSON.parse(val);
    } catch {
      return val;
    }
  }

  if (Array.isArray(val)) {
    return val.map((item) => hydrateResultFromSqlite(item));
  }

  if (isPlainObject(val)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = hydrateResultFromSqlite(v, k);
    }
    return out;
  }

  return val;
}

function createPrismaClient(): PrismaClient {
  const base = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

  if (process.env.USE_SQLITE !== "true") {
    return base;
  }

  return base.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          const prepared = prepareArgsForSqlite(args) as typeof args;
          const result = await query(prepared);
          return hydrateResultFromSqlite(result);
        },
      },
    },
  }) as unknown as PrismaClient;
}

export const prisma = global.__pcforgePrisma || createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  global.__pcforgePrisma = prisma;
}
