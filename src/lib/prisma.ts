/**
 * ANCHOR: lib_prisma
 * PURPOSE: Prisma client singleton for database access
 * Dependencies: @prisma/client
 * CRITICAL:
 *   - Use singleton pattern to prevent connection exhaustion
 *   - Handle connection errors gracefully
 */

import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}