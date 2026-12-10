import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { PlatformRole } from '@qms/database';
import type { StaffUser } from '@qms/types';
import { z } from 'zod';
import { requireStrongPassword } from '../../common/password-policy.js';
import type { Environment } from '../../config/environment.js';
import {
  PRISMA,
  type DatabaseClient,
} from '../../infrastructure/infrastructure.module.js';
import { hashPassword, verifyPassword } from './password.js';

export type AuthenticatedUser = { id: string; platformRole: PlatformRole };
type Session = { id: string; userId: string; expiresAt: Date };

const accessClaims = z.object({
  sub: z.uuid(),
  sid: z.uuid(),
  exp: z.number().int(),
});
const currentSession = () => ({
  revokedAt: null,
  expiresAt: { gt: new Date() },
  user: { status: 'ACTIVE' as const },
});
const sessionSelect = { id: true, userId: true, expiresAt: true } as const;

function hashRefreshToken(token: unknown): string | undefined {
  if (typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    return createHash('sha256').update(token).digest('hex');
  }
}

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash!: string;

  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async onModuleInit() {
    this.dummyHash = await hashPassword(randomBytes(32).toString('hex'));
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, status: true, passwordHash: true },
    });
    const valid = await verifyPassword(
      password,
      user?.passwordHash ?? this.dummyHash,
    );
    if (!valid || !user?.passwordHash || user.status !== 'ACTIVE')
      throw new UnauthorizedException('Invalid credentials');

    const refreshToken = randomBytes(32).toString('base64url');
    const session = await this.prisma.refreshSession.create({
      data: {
        userId: user.id,
        tokenHash: createHash('sha256').update(refreshToken).digest('hex'),
        expiresAt: new Date(
          Date.now() +
            this.config.get('REFRESH_SESSION_TTL_SECONDS', { infer: true }) *
              1000,
        ),
      },
      select: sessionSelect,
    });
    return this.tokens(session, refreshToken);
  }

  async refresh(token: unknown) {
    const oldHash = hashRefreshToken(token);
    if (!oldHash) throw new UnauthorizedException();

    const refreshToken = randomBytes(32).toString('base64url');
    const [session] = await this.prisma.refreshSession.updateManyAndReturn({
      where: { ...currentSession(), tokenHash: oldHash },
      data: {
        tokenHash: createHash('sha256').update(refreshToken).digest('hex'),
      },
      select: sessionSelect,
    });
    if (!session) throw new UnauthorizedException();
    return this.tokens(session, refreshToken);
  }

  async logout(refreshToken: unknown, accessToken: unknown) {
    const tokenHash = hashRefreshToken(refreshToken);
    const claims = await this.verifiedClaims(accessToken);
    const matches = [
      ...(tokenHash ? [{ tokenHash }] : []),
      ...(claims ? [{ id: claims.sid, userId: claims.sub }] : []),
    ];
    if (matches.length) {
      await this.prisma.refreshSession.updateMany({
        where: { revokedAt: null, OR: matches },
        data: { revokedAt: new Date() },
      });
    }
  }

  async authenticateAccessToken(
    token: unknown,
  ): Promise<AuthenticatedUser | null> {
    const claims = await this.verifiedClaims(token);
    if (!claims) return null;

    const session = await this.prisma.refreshSession.findFirst({
      where: { ...currentSession(), id: claims.sid, userId: claims.sub },
      select: { user: { select: { id: true, platformRole: true } } },
    });
    return session?.user ?? null;
  }

  async me(userId: string): Promise<StaffUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId, status: 'ACTIVE' },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        platformRole: true,
      },
    });
    if (!user) throw new UnauthorizedException();
    return user;
  }

  async changePassword(
    userId: string,
    accessToken: unknown,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId, status: 'ACTIVE' },
      select: { email: true, passwordHash: true },
    });
    if (!user?.passwordHash) throw new UnauthorizedException();
    if (!(await verifyPassword(currentPassword, user.passwordHash)))
      throw new BadRequestException('Current password is incorrect');
    if (currentPassword === newPassword)
      throw new BadRequestException(
        'Choose a password different from your current one',
      );
    requireStrongPassword(newPassword, user.email);
    const passwordHash = await hashPassword(newPassword);
    const claims = await this.verifiedClaims(accessToken);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
      }),
      // Keep this browser signed in; every other session must sign in again.
      this.prisma.refreshSession.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(claims ? { id: { not: claims.sid } } : {}),
        },
        data: { revokedAt: new Date() },
      }),
      this.prisma.auditLog.create({
        data: {
          actorUserId: userId,
          entityId: userId,
          entityType: 'User',
          action: 'staff.password_changed',
        },
      }),
    ]);
  }

  async listSessions(userId: string, accessToken: unknown) {
    const claims = await this.verifiedClaims(accessToken);
    const sessions = await this.prisma.refreshSession.findMany({
      where: { ...currentSession(), userId },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, createdAt: true, updatedAt: true },
    });
    return sessions.map(({ id, createdAt, updatedAt }) => ({
      id,
      signedInAt: createdAt.toISOString(),
      lastActiveAt: updatedAt.toISOString(),
      current: id === claims?.sid,
    }));
  }

  async revokeSession(userId: string, sessionId: string) {
    const { count } = await this.prisma.refreshSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!count) throw new NotFoundException('Session not found');
  }

  async revokeOtherSessions(userId: string, accessToken: unknown) {
    const claims = await this.verifiedClaims(accessToken);
    if (!claims) throw new UnauthorizedException();
    await this.prisma.refreshSession.updateMany({
      where: { userId, revokedAt: null, id: { not: claims.sid } },
      data: { revokedAt: new Date() },
    });
  }

  private async verifiedClaims(token: unknown) {
    if (typeof token !== 'string' || !token) return null;
    try {
      return accessClaims.parse(await this.jwt.verifyAsync(token));
    } catch {
      return null;
    }
  }

  private tokens(session: Session, refreshToken: string) {
    const refreshMaxAge = session.expiresAt.getTime() - Date.now();
    if (refreshMaxAge <= 0) throw new UnauthorizedException();
    const expiresIn = Math.min(
      this.config.get('JWT_ACCESS_TTL_SECONDS', { infer: true }),
      Math.ceil(refreshMaxAge / 1000),
    );
    return {
      accessToken: this.jwt.sign(
        { sub: session.userId, sid: session.id },
        { expiresIn },
      ),
      refreshToken,
      accessMaxAge: expiresIn * 1000,
      refreshMaxAge,
    };
  }
}
