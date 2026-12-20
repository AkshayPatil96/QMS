import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@qms/database';
import type { PublicDisplayQueue, PublicDisplaySnapshot } from '@qms/types';
import {
  type BranchScope,
  branchWhere,
  canSeeBranch,
} from '../../common/branch-scope.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';

const hash = (key: string) => createHash('sha256').update(key).digest('hex');

// A queue display shows one queue; a branch display shows all of its queues.
export type DisplayTarget = { kind: 'queue' | 'branch'; id: string };

const activeBranch = {
  status: 'ACTIVE',
  organization: { status: 'ACTIVE' },
} satisfies Prisma.BranchWhereInput;
const activeQueue = {
  status: 'ACTIVE',
  branchService: {
    status: 'ACTIVE',
    service: { status: 'ACTIVE' },
    branch: activeBranch,
  },
} satisfies Prisma.QueueWhereInput;
const branchSelect = {
  name: true,
  slug: true,
  timezone: true,
  organization: {
    select: { name: true, slug: true, logoUrl: true, brandColor: true },
  },
} satisfies Prisma.BranchSelect;
const queueSelect = {
  id: true,
  name: true,
  organizationId: true,
  allowPublicBooking: true,
  branchService: {
    select: {
      branch: { select: branchSelect },
      assignments: {
        where: { status: 'ACTIVE', provider: { status: 'ACTIVE' } },
        select: { providerId: true },
      },
    },
  },
  sessions: {
    where: { status: { in: ['OPEN', 'PAUSED'] } },
    take: 1,
    select: { id: true, status: true, requiresCheckIn: true },
  },
} satisfies Prisma.QueueSelect;
type DisplayQueue = Prisma.QueueGetPayload<{ select: typeof queueSelect }>;

@Injectable()
export class QueueDisplaysService {
  constructor(@Inject(PRISMA) private readonly prisma: DatabaseClient) {}

  private async find(
    tx: Prisma.TransactionClient,
    scope: BranchScope,
    { kind, id }: DisplayTarget,
  ) {
    const { organizationId } = scope;
    const select = { display: { select: { keyHash: true } } };
    const found =
      kind === 'queue'
        ? await tx.queue.findUnique({
            where: { id, organizationId, ...branchWhere(scope) },
            select,
          })
        : canSeeBranch(scope, id)
          ? await tx.branch.findUnique({
              where: { id, organizationId },
              select,
            })
          : null;
    if (!found)
      throw new NotFoundException(
        `${kind === 'queue' ? 'Queue' : 'Branch'} not found in this organization`,
      );
    return found;
  }

  async status(scope: BranchScope, target: DisplayTarget) {
    const found = await this.prisma.$transaction((tx) =>
      this.find(tx, scope, target),
    );
    return { enabled: found.display !== null };
  }

  async issue(scope: BranchScope, target: DisplayTarget, userId: string) {
    const { organizationId } = scope;
    const credential = randomBytes(32).toString('base64url');
    const keyHash = hash(credential);
    await this.prisma.$transaction(async (tx) => {
      await this.find(tx, scope, target);
      if (target.kind === 'queue')
        await tx.queueDisplay.upsert({
          where: { queueId: target.id },
          create: { queueId: target.id, keyHash },
          update: { keyHash },
        });
      else
        await tx.branchDisplay.upsert({
          where: { branchId: target.id },
          create: { branchId: target.id, organizationId, keyHash },
          update: { keyHash },
        });
      await this.audit(tx, organizationId, userId, target, 'issued');
    });
    return { credential };
  }

  async revoke(scope: BranchScope, target: DisplayTarget, userId: string) {
    const { organizationId } = scope;
    await this.prisma.$transaction(async (tx) => {
      await this.find(tx, scope, target);
      const deleted =
        target.kind === 'queue'
          ? await tx.queueDisplay.deleteMany({ where: { queueId: target.id } })
          : await tx.branchDisplay.deleteMany({
              where: { branchId: target.id },
            });
      if (deleted.count)
        await this.audit(tx, organizationId, userId, target, 'revoked');
    });
  }

  private audit(
    tx: Prisma.TransactionClient,
    organizationId: string,
    actorUserId: string,
    { kind, id }: DisplayTarget,
    change: 'issued' | 'revoked',
  ) {
    return tx.auditLog.create({
      data: {
        organizationId,
        actorUserId,
        action: `${kind}.display.${change}`,
        entityType: kind === 'queue' ? 'Queue' : 'Branch',
        entityId: id,
      },
    });
  }

  async snapshot(authorization?: string): Promise<PublicDisplaySnapshot> {
    const credential = authorization?.match(
      /^Bearer ([A-Za-z0-9_-]{43})$/i,
    )?.[1];
    if (!credential) throw new NotFoundException('Display link not found');
    const keyHash = hash(credential);

    return this.prisma.$transaction(
      async (tx) => {
        const single = await tx.queueDisplay.findUnique({
          where: { keyHash, queue: activeQueue },
          select: { queue: { select: queueSelect } },
        });
        if (single) {
          const { queue } = single;
          const { branch } = queue.branchService;
          return {
            organizationName: branch.organization.name,
            logoUrl: branch.organization.logoUrl,
            brandColor: branch.organization.brandColor,
            branchName: branch.name,
            timezone: branch.timezone,
            booking: queue.allowPublicBooking
              ? { slug: branch.organization.slug, queueId: queue.id }
              : null,
            queues: [await this.board(tx, queue)],
          };
        }

        const display = await tx.branchDisplay.findUnique({
          where: { keyHash, branch: activeBranch },
          select: {
            organizationId: true,
            branchId: true,
            branch: { select: branchSelect },
          },
        });
        if (!display) throw new NotFoundException('Display link not found');
        const { branch } = display;
        const queues = await tx.queue.findMany({
          where: {
            ...activeQueue,
            organizationId: display.organizationId,
            branchId: display.branchId,
          },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          select: queueSelect,
        });
        const boards: PublicDisplayQueue[] = [];
        // ponytail: two small queries per queue; batch them if branches grow past a dozen queues.
        for (const queue of queues) boards.push(await this.board(tx, queue));
        return {
          organizationName: branch.organization.name,
          logoUrl: branch.organization.logoUrl,
          brandColor: branch.organization.brandColor,
          branchName: branch.name,
          timezone: branch.timezone,
          booking: queues.some(({ allowPublicBooking }) => allowPublicBooking)
            ? { slug: branch.organization.slug, branchSlug: branch.slug }
            : null,
          queues: boards,
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  private async board(
    tx: Prisma.TransactionClient,
    queue: DisplayQueue,
  ): Promise<PublicDisplayQueue> {
    const { assignments } = queue.branchService;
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
      id: queue.id,
      name: queue.name,
      status: session?.status ?? 'CLOSED',
      serving: active.map(({ displayLabel, status, providerAssignment }) => ({
        displayLabel,
        status: status === 'CALLED' ? 'CALLED' : 'IN_SERVICE',
        providerLabel: providerAssignment?.provider.displayName ?? null,
      })),
      upcoming: upcoming.map(({ displayLabel }) => displayLabel),
    };
  }
}
