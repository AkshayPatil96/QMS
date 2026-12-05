import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

export function createPrismaClient(connectionString: string) {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      connectionTimeoutMillis: 2000,
      query_timeout: 2000,
    }),
    omit: { user: { passwordHash: true }, refreshSession: { tokenHash: true } },
  });
}
