import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { rewriteFileUrls } from "@/lib/storage/public-url";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pgPool: Pool | undefined;
  pgWarningFilterInstalled?: boolean;
};

/**
 * Prisma's query interpreter fans out relation loads with Promise.all on a
 * single transaction connection. pg@8.20+ logs a DeprecationWarning for that;
 * results are still correct today, but the noise floods Vercel logs.
 * Tracked upstream: prisma/prisma#29407 / #31112.
 */
function silencePgConcurrentQueryWarning() {
  if (globalForPrisma.pgWarningFilterInstalled) return;
  globalForPrisma.pgWarningFilterInstalled = true;

  const re =
    /Calling client\.query\(\) when the client is already executing a query/i;
  const original = process.emitWarning.bind(process);

  process.emitWarning = ((
    warning: string | Error,
    ...args: unknown[]
  ) => {
    const message =
      typeof warning === "string"
        ? warning
        : warning instanceof Error
          ? warning.message
          : String(warning);
    if (re.test(message)) return;
    return (original as (...a: unknown[]) => void)(warning, ...args);
  }) as typeof process.emitWarning;
}

function getPool() {
  if (!globalForPrisma.pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set");
    }
    // Explicit Pool so concurrent Prisma reads use separate connections
    // instead of piling onto one Client (which triggers the pg warning).
    globalForPrisma.pgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
    });
    globalForPrisma.pgPool.on("error", (err) => {
      console.error("[pg pool] idle client error", err);
    });
  }
  return globalForPrisma.pgPool;
}

function createPrismaClient() {
  silencePgConcurrentQueryWarning();

  const adapter = new PrismaPg(getPool());
  const base = new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn"] : ["error"],
  });

  return base.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          const result = await query(args);
          return rewriteFileUrls(result);
        },
      },
    },
  });
}

if (!globalForPrisma.prisma) {
  globalForPrisma.prisma = createPrismaClient() as unknown as PrismaClient;
}

export const prisma = globalForPrisma.prisma;
