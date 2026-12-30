import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

export {
  BusinessCategory,
  EstablishmentType,
  FeatureKey,
  OrganizationRole,
  PaymentMethod,
  QueueSessionStatus,
  RecordStatus,
  TokenStatus,
  WebsiteTier,
} from './generated/prisma/enums';
export { Prisma } from './generated/prisma/client';
export type { BusinessSettings, Token } from './generated/prisma/client';
export type {
  PlatformRole,
  WhatsappMessageKind,
  WhatsappMessageStatus,
} from './generated/prisma/enums';
export { hashPassword } from './password';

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
      staffInvitation: { tokenHash: true },
    },
  });
}
