import "server-only";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

// Kept on globalThis in every environment: avoids duplicate clients during dev
// hot-reload, and lets lib/storage-core.ts reuse this one connection pool.
globalForPrisma.prisma = db;
