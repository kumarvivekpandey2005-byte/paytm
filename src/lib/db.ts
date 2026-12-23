/**
 * FinJourney AI — Authoritative PostgreSQL Database Client (Prisma)
 *
 * Configured for Neon Serverless PostgreSQL with connection pooling.
 * Server-only singleton to prevent connection leaks during Next.js hot module reloads.
 */

import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export default prisma;
