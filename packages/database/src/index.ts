import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

export { BusinessCategory, RecordStatus } from './generated/prisma/enums';
export type { Prisma } from './generated/prisma/client';
export type { OrganizationRole, PlatformRole } from './generated/prisma/enums';

export function createPrismaClient(connectionString: string) {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      connectionTimeoutMillis: 2000,
      query_timeout: 2000,
    }),
    omit: {
      user: { passwordHash: true },
      refreshSession: { tokenHash: true },
      staffCredentialSetup: { tokenHash: true },
    },
  });
}
