import { existsSync } from 'node:fs';
import { env, loadEnvFile } from 'node:process';
import { createPrismaClient } from '@qms/database';
import { emailSchema, staffPasswordLimits } from '@qms/validation';
import { z } from 'zod';
import { rootEnvFile } from '../../config/environment.js';
import type { DatabaseClient } from '../../infrastructure/infrastructure.module.js';
import { hashPassword } from './password.js';

class BootstrapConflict extends Error {}

export async function bootstrapAdmin(
  prisma: DatabaseClient,
  email: string,
  password: string,
) {
  const passwordHash = await hashPassword(password);
  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.user.findUnique({
        where: { email },
        select: { platformRole: true, status: true },
      });
      if (
        existing?.platformRole === 'SUPER_ADMIN' &&
        existing.status === 'ACTIVE'
      )
        return 'already-present';
      if (existing)
        throw new BootstrapConflict(
          'The requested email already belongs to an existing account',
        );
      if (
        await tx.user.findFirst({
          where: { platformRole: 'SUPER_ADMIN' },
          select: { id: true },
        })
      ) {
        throw new BootstrapConflict('A superadmin already exists');
      }

      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName: 'Platform',
          lastName: 'Administrator',
          platformRole: 'SUPER_ADMIN',
        },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          entityId: user.id,
          entityType: 'User',
          action: 'platform.super_admin_bootstrapped',
        },
      });
      return 'created';
    },
    { isolationLevel: 'Serializable' },
  );
}

async function main() {
  if (existsSync(rootEnvFile)) loadEnvFile(rootEnvFile);
  const inputs = z
    .object({
      DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
      BOOTSTRAP_ADMIN_EMAIL: emailSchema,
      BOOTSTRAP_ADMIN_PASSWORD: z
        .string()
        .min(staffPasswordLimits.minimum)
        .max(staffPasswordLimits.maximum),
    })
    .safeParse(env);
  if (!inputs.success)
    throw new BootstrapConflict(
      `Set DATABASE_URL, BOOTSTRAP_ADMIN_EMAIL, and a BOOTSTRAP_ADMIN_PASSWORD of ${staffPasswordLimits.minimum}–${staffPasswordLimits.maximum} characters`,
    );

  const prisma = createPrismaClient(inputs.data.DATABASE_URL);
  try {
    const result = await bootstrapAdmin(
      prisma,
      inputs.data.BOOTSTRAP_ADMIN_EMAIL,
      inputs.data.BOOTSTRAP_ADMIN_PASSWORD,
    );
    console.log(
      result === 'created'
        ? 'Created the first superadmin.'
        : 'The requested superadmin already exists.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (import.meta.main) {
  void main().catch((error: unknown) => {
    console.error(
      error instanceof BootstrapConflict
        ? error.message
        : 'Could not bootstrap the superadmin',
    );
    process.exitCode = 1;
  });
}
