import { createHash, randomBytes } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@qms/database';
import { requireStrongPassword } from '../../common/password-policy.js';
import type { Environment } from '../../config/environment.js';
import {
  PRISMA,
  type DatabaseClient,
} from '../../infrastructure/infrastructure.module.js';
import { sendEmail } from '../staff-invitations/resend.js';
import { hashPassword } from './password.js';

const setupTimeout = 24 * 60 * 60 * 1000;
const resetTimeout = 60 * 60 * 1000;
const digest = (code: string) =>
  createHash('sha256').update(code).digest('hex');
const invalidCode = () =>
  new UnauthorizedException('Invalid or expired setup code');

@Injectable()
export class StaffCredentialSetupService {
  private readonly logger = new Logger(StaffCredentialSetupService.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async issue(
    tx: Prisma.TransactionClient,
    userId: string,
    timeout = setupTimeout,
  ) {
    const code = randomBytes(32).toString('base64url');
    const data = {
      tokenHash: digest(code),
      expiresAt: new Date(Date.now() + timeout),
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
      select: { userId: true, user: { select: { email: true } } },
    });
    if (!pending) throw invalidCode();
    requireStrongPassword(password, pending.user.email);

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
      if (!updated.count) throw invalidCode();
      await this.consume(tx, pending.userId, tokenHash);
      await tx.auditLog.create({
        data: {
          actorUserId: pending.userId,
          entityId: pending.userId,
          entityType: 'User',
          action: 'staff.credential_setup_completed',
        },
      });
    });
    return pending.user.email;
  }

  // Always resolves, so the response never reveals whether an account exists.
  requestReset(email: string): void {
    this.sendReset(email).catch((error: unknown) =>
      this.logger.error('Password reset request failed', error),
    );
  }

  private async sendReset(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, status: true, passwordHash: true },
    });
    if (!user || user.status !== 'ACTIVE' || !user.passwordHash) return;
    const { code } = await this.prisma.$transaction((tx) =>
      this.issue(tx, user.id, resetTimeout),
    );
    const webUrl = this.config.get('APP_WEB_URL', { infer: true });
    const apiKey = this.config.get('RESEND_API_KEY', { infer: true });
    const from = this.config.get('STAFF_INVITE_FROM_EMAIL', { infer: true });
    // Reset links are credentials, so they are only ever emailed, never logged.
    if (!apiKey || !from || !webUrl) {
      this.logger.warn('Password reset email is not configured');
      return;
    }
    const link = new URL('/reset-password', webUrl);
    link.hash = new URLSearchParams({ token: code }).toString();
    const status = await sendEmail(
      { apiKey, from, webUrl },
      {
        to: email,
        subject: 'Reset your QMS password',
        text: `Someone asked to reset the password for your QMS account.\n\nOpen this link to choose a new password:\n${link}\n\nThe link expires in 1 hour. If you didn’t ask for this, ignore this email.`,
        idempotencyKey: `password-reset/${digest(code)}`,
      },
    );
    if (status === 'failed') this.logger.error('Password reset email failed');
  }

  async claimReset(code: string, password: string) {
    const tokenHash = digest(code);
    const pending = await this.prisma.staffCredentialSetup.findUnique({
      where: { tokenHash, expiresAt: { gt: new Date() } },
      select: { userId: true, user: { select: { email: true } } },
    });
    if (!pending) throw invalidCode();
    requireStrongPassword(password, pending.user.email);

    const passwordHash = await hashPassword(password);
    await this.prisma.$transaction(async (tx) => {
      // Reset codes only apply to accounts that already finished setup.
      const updated = await tx.user.updateMany({
        where: {
          id: pending.userId,
          status: 'ACTIVE',
          passwordHash: { not: null },
        },
        data: { passwordHash },
      });
      if (!updated.count) throw invalidCode();
      await this.consume(tx, pending.userId, tokenHash);
      await tx.refreshSession.updateMany({
        where: { userId: pending.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: pending.userId,
          entityId: pending.userId,
          entityType: 'User',
          action: 'staff.password_reset',
        },
      });
    });
  }

  private async consume(
    tx: Prisma.TransactionClient,
    userId: string,
    tokenHash: string,
  ) {
    const consumed = await tx.staffCredentialSetup.deleteMany({
      where: { userId, tokenHash, expiresAt: { gt: new Date() } },
    });
    if (!consumed.count) throw invalidCode();
  }
}
