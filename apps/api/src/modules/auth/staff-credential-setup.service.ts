import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Prisma } from '@qms/database';
import {
  PRISMA,
  type DatabaseClient,
} from '../../infrastructure/infrastructure.module.js';
import { hashPassword } from './password.js';

const setupTimeout = 24 * 60 * 60 * 1000;
const digest = (code: string) =>
  createHash('sha256').update(code).digest('hex');

@Injectable()
export class StaffCredentialSetupService {
  constructor(@Inject(PRISMA) private readonly prisma: DatabaseClient) {}

  async issue(tx: Prisma.TransactionClient, userId: string) {
    const code = randomBytes(32).toString('base64url');
    const data = {
      tokenHash: digest(code),
      expiresAt: new Date(Date.now() + setupTimeout),
    };
    await tx.staffCredentialSetup.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return { code, expiresAt: data.expiresAt };
  }

  async claim(code: string, password: string) {
    const tokenHash = digest(code);
    const pending = await this.prisma.staffCredentialSetup.findUnique({
      where: { tokenHash, expiresAt: { gt: new Date() } },
      select: { userId: true },
    });
    if (!pending)
      throw new UnauthorizedException('Invalid or expired setup code');

    const passwordHash = await hashPassword(password);
    await this.prisma.$transaction(async (tx) => {
      // Both claiming and reissuing lock the user before touching the setup code.
      const updated = await tx.user.updateMany({
        where: {
          id: pending.userId,
          status: 'INACTIVE',
          passwordHash: null,
          memberships: { some: { role: 'OWNER', status: 'ACTIVE' } },
        },
        data: { passwordHash, status: 'ACTIVE' },
      });
      if (!updated.count)
        throw new UnauthorizedException('Invalid or expired setup code');
      const consumed = await tx.staffCredentialSetup.deleteMany({
        where: {
          userId: pending.userId,
          tokenHash,
          expiresAt: { gt: new Date() },
        },
      });
      if (!consumed.count)
        throw new UnauthorizedException('Invalid or expired setup code');
      await tx.auditLog.create({
        data: {
          actorUserId: pending.userId,
          entityId: pending.userId,
          entityType: 'User',
          action: 'staff.credential_setup_completed',
        },
      });
    });
  }
}
