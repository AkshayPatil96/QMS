import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { PublicDisplaySnapshot } from '@qms/types';
import { type BranchScope, branchWhere } from '../../common/branch-scope.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';

const hash = (key: string) => createHash('sha256').update(key).digest('hex');

@Injectable()
export class QueueDisplaysService {
  constructor(@Inject(PRISMA) private readonly prisma: DatabaseClient) {}

  async status(scope: BranchScope, queueId: string) {
    const { organizationId } = scope;
    const queue = await this.prisma.queue.findUnique({
      where: { id: queueId, organizationId, ...branchWhere(scope) },
      select: { display: { select: { queueId: true } } },
    });
    if (!queue)
      throw new NotFoundException('Queue not found in this organization');
    return { enabled: queue.display !== null };
  }

  async issue(scope: BranchScope, queueId: string, userId: string) {
    const { organizationId } = scope;
    const credential = randomBytes(32).toString('base64url');
    const keyHash = hash(credential);
    await this.prisma.$transaction(async (tx) => {
      const queue = await tx.queue.findUnique({
        where: { id: queueId, organizationId, ...branchWhere(scope) },
        select: { id: true },
      });
      if (!queue)
        throw new NotFoundException('Queue not found in this organization');
      await tx.queueDisplay.upsert({
        where: { queueId },
        create: { queueId, keyHash },
        update: { keyHash },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'queue.display.issued',
          entityType: 'Queue',
          entityId: queueId,
        },
      });
    });
    return { credential };
  }

  async revoke(scope: BranchScope, queueId: string, userId: string) {
    const { organizationId } = scope;
    await this.prisma.$transaction(async (tx) => {
      const queue = await tx.queue.findUnique({
        where: { id: queueId, organizationId, ...branchWhere(scope) },
        select: { id: true },
      });
      if (!queue)
        throw new NotFoundException('Queue not found in this organization');
      const deleted = await tx.queueDisplay.deleteMany({ where: { queueId } });
      if (deleted.count)
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: userId,
            action: 'queue.display.revoked',
            entityType: 'Queue',
            entityId: queueId,
          },
        });
    });
  }

  async snapshot(authorization?: string): Promise<PublicDisplaySnapshot> {
    const credential = authorization?.match(
      /^Bearer ([A-Za-z0-9_-]{43})$/i,
    )?.[1];
    if (!credential) throw new NotFoundException('Display link not found');

    return this.prisma.$transaction(
      async (tx) => {
        const display = await tx.queueDisplay.findUnique({
          where: {
            keyHash: hash(credential),
            queue: {
              status: 'ACTIVE',
              branchService: {
                status: 'ACTIVE',
                service: { status: 'ACTIVE' },
                branch: {
                  status: 'ACTIVE',
                  organization: { status: 'ACTIVE' },
                },
              },
            },
          },
          select: {
            queue: {
              select: {
                id: true,
                name: true,
                organizationId: true,
                allowPublicBooking: true,
                branchService: {
                  select: {
                    branch: {
                      select: {
                        name: true,
                        timezone: true,
                        organization: { select: { name: true, slug: true } },
                      },
                    },
                    assignments: {
                      where: {
                        status: 'ACTIVE',
                        provider: { status: 'ACTIVE' },
                      },
                      select: { providerId: true },
                    },
                  },
                },
                sessions: {
                  where: { status: { in: ['OPEN', 'PAUSED'] } },
                  take: 1,
                  select: { id: true, status: true, requiresCheckIn: true },
                },
              },
            },
          },
        });
        if (!display) throw new NotFoundException('Display link not found');
        const { queue } = display;
        const { branch, assignments } = queue.branchService;
        const [session] = queue.sessions;
        const scope = {
          organizationId: queue.organizationId,
          sessionId: session?.id,
        };
        const active = session
          ? await tx.token.findMany({
              where: { ...scope, status: { in: ['CALLED', 'IN_SERVICE'] } },
              orderBy: [{ calledAt: 'desc' }, { number: 'desc' }],
              select: {
                displayLabel: true,
                status: true,
                providerAssignment: {
                  select: { provider: { select: { displayName: true } } },
                },
              },
            })
          : [];
        const upcoming =
          session && assignments.length
            ? await tx.token.findMany({
                where: {
                  ...scope,
                  status: 'WAITING',
                  ...(session.requiresCheckIn && {
                    checkedInAt: { not: null },
                  }),
                  OR: [
                    { providerId: null },
                    {
                      providerId: {
                        in: assignments.map(({ providerId }) => providerId),
                      },
                    },
                  ],
                },
                orderBy: [{ waitingSince: 'asc' }, { number: 'asc' }],
                take: 5,
                select: { displayLabel: true },
              })
            : [];
        return {
          organizationName: branch.organization.name,
          branchName: branch.name,
          queueName: queue.name,
          timezone: branch.timezone,
          status: session?.status ?? 'CLOSED',
          booking: queue.allowPublicBooking
            ? { slug: branch.organization.slug, queueId: queue.id }
            : null,
          serving: active.map(
            ({ displayLabel, status, providerAssignment }) => ({
              displayLabel,
              status: status === 'CALLED' ? 'CALLED' : 'IN_SERVICE',
              providerLabel: providerAssignment?.provider.displayName ?? null,
            }),
          ),
          upcoming: upcoming.map(({ displayLabel }) => displayLabel),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
