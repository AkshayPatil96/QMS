import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@qms/database';
import type { QueueSessionAction, QueueSessionSnapshot } from '@qms/types';
import type { TenantContext } from '../../common/access.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import type {
  CreateQueueDto,
  ListQueuesDto,
  ListQueueSessionsDto,
  UpdateQueueDto,
} from './queue.dto.js';
import {
  activeTokenStatuses,
  endDayOutcome,
  lockSession,
  requireActiveOffering,
  serviceDateAt,
  sessionView,
  unresolvedTokenStatuses,
} from './queue-session.js';

@Injectable()
export class QueuesService {
  constructor(@Inject(PRISMA) private readonly prisma: DatabaseClient) {}

  async list({ organizationId }: TenantContext, query: ListQueuesDto) {
    const { page, limit, status, branchId, serviceId, sortBy, sortOrder } =
      query;
    const where = { organizationId, status, branchId, serviceId };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.queue.findMany({
          where,
          orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
          skip: (page - 1) * limit,
          take: limit,
          include: {
            branchService: {
              select: {
                status: true,
                branch: {
                  select: {
                    id: true,
                    name: true,
                    timezone: true,
                    status: true,
                  },
                },
                service: { select: { id: true, name: true, status: true } },
              },
            },
            sessions: {
              where: { status: { in: ['OPEN', 'PAUSED'] } },
              take: 1,
              select: {
                id: true,
                status: true,
                _count: {
                  select: { tokens: { where: { status: 'WAITING' } } },
                },
              },
            },
          },
        }),
        this.prisma.queue.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      items: items.map(({ branchService, sessions: [session], ...queue }) => ({
        ...queue,
        branch: branchService.branch,
        service: branchService.service,
        offeringStatus: branchService.status,
        activeSession:
          session && session.status !== 'CLOSED'
            ? {
                id: session.id,
                status: session.status,
                waiting: session._count.tokens,
              }
            : null,
      })),
      total,
      page,
      limit,
    };
  }

  async get({ organizationId }: TenantContext, id: string) {
    const queue = await this.prisma.queue.findUnique({
      where: { id, organizationId },
    });
    if (!queue) throw new NotFoundException('Queue not found');
    return queue;
  }

  async create(
    actorUserId: string,
    { organizationId }: TenantContext,
    input: CreateQueueDto,
  ) {
    const data = { ...input, organizationId };
    try {
      return await this.prisma.$transaction(async (tx) => {
        await requireActiveOffering(tx, data);
        const queue = await tx.queue.create({ data });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: 'queue.created',
            entityType: 'Queue',
            entityId: queue.id,
          },
        });
        return queue;
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException('A queue already exists for this offering');
      throw error;
    }
  }

  async update(
    actorUserId: string,
    { organizationId }: TenantContext,
    id: string,
    input: UpdateQueueDto,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const queue = await tx.queue.update({
          where: { id, organizationId },
          data: input,
        });
        if (input.status === 'ACTIVE') await requireActiveOffering(tx, queue);
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: 'queue.updated',
            entityType: 'Queue',
            entityId: id,
          },
        });
        return queue;
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2025'))
        throw new NotFoundException('Queue not found');
      throw error;
    }
  }

  async listSessions(
    { organizationId }: TenantContext,
    queueId: string,
    query: ListQueueSessionsDto,
  ) {
    const { page, limit, status, serviceDate, sortOrder } = query;
    const where = {
      organizationId,
      queueId,
      status,
      serviceDate: serviceDate ? new Date(serviceDate) : undefined,
    };
    const [queue, sessions, total] = await this.prisma.$transaction(
      [
        this.prisma.queue.findUnique({
          where: { organizationId, id: queueId },
          select: { id: true },
        }),
        this.prisma.queueSession.findMany({
          where,
          orderBy: [{ serviceDate: sortOrder }, { ordinal: sortOrder }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.queueSession.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    if (!queue) throw new NotFoundException('Queue not found');
    return { items: sessions.map(sessionView), total, page, limit };
  }

  async openSession(
    actorUserId: string,
    { organizationId }: TenantContext,
    queueId: string,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM queues WHERE organization_id = ${organizationId}::uuid AND id = ${queueId}::uuid FOR UPDATE
        `;
        if (!locked.length) throw new NotFoundException('Queue not found');
        const queue = await tx.queue.findUniqueOrThrow({
          where: { organizationId, id: queueId },
        });
        if (queue.status !== 'ACTIVE')
          throw new ConflictException('Queue is inactive');
        const { timezone } = await requireActiveOffering(tx, queue);
        const openedAt = new Date();
        const serviceDate = serviceDateAt(openedAt, timezone);
        const { _max } = await tx.queueSession.aggregate({
          where: { organizationId, queueId, serviceDate },
          _max: { ordinal: true },
        });
        const { branchId, serviceId, tokenPrefix, maxTokens, requiresCheckIn } =
          queue;
        const session = await tx.queueSession.create({
          data: {
            organizationId,
            queueId,
            branchId,
            serviceId,
            serviceDate,
            ordinal: (_max.ordinal ?? 0) + 1,
            timezone,
            tokenPrefix,
            maxTokens,
            requiresCheckIn,
            openedAt,
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: 'queue_session.opened',
            entityType: 'QueueSession',
            entityId: session.id,
          },
        });
        return sessionView(session);
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException('Queue already has an active session');
      throw error;
    }
  }

  changeSession(
    actorUserId: string,
    { organizationId }: TenantContext,
    id: string,
    action: QueueSessionAction,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const session = await lockSession(tx, organizationId, id);
      if (
        session.status === 'CLOSED' ||
        (action === 'PAUSE' && session.status !== 'OPEN') ||
        (action === 'RESUME' && session.status !== 'PAUSED')
      ) {
        throw new ConflictException(
          'Action is unavailable in the current session state',
        );
      }
      let resolved = 0;
      if (action === 'END_DAY') {
        const leftovers = await tx.token.findMany({
          where: {
            organizationId,
            sessionId: id,
            status: { in: [...unresolvedTokenStatuses] },
          },
          select: { id: true, status: true },
          orderBy: [{ waitingSince: 'asc' }, { number: 'asc' }],
        });
        const now = new Date();
        for (const [index, token] of leftovers.entries()) {
          const nextStatus =
            endDayOutcome[token.status as keyof typeof endDayOutcome];
          await tx.token.update({
            where: { organizationId, sessionId: id, id: token.id },
            data: { status: nextStatus, resolvedAt: now },
          });
          await tx.tokenEvent.create({
            data: {
              organizationId,
              actorUserId,
              tokenId: token.id,
              action: nextStatus,
              previousStatus: token.status,
              nextStatus,
              reason: 'DAY_ENDED',
              revision: session.revision + index + 1,
              createdAt: now,
            },
          });
        }
        resolved = leftovers.length;
      }
      if (action === 'CLOSE') {
        const pending = await tx.token.findFirst({
          where: {
            organizationId,
            sessionId: id,
            status: { in: [...unresolvedTokenStatuses] },
          },
          select: { id: true },
        });
        if (pending)
          throw new ConflictException(
            'Resolve outstanding tokens before closing the session',
          );
      }
      const status = {
        PAUSE: 'PAUSED',
        RESUME: 'OPEN',
        CLOSE: 'CLOSED',
        END_DAY: 'CLOSED',
      } as const;
      const closing = status[action] === 'CLOSED';
      const updated = await tx.queueSession.update({
        where: { organizationId, id },
        data: {
          status: status[action],
          closedAt: closing ? new Date() : null,
          revision: { increment: resolved + 1 },
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: `queue_session.${action.toLowerCase()}`,
          entityType: 'QueueSession',
          entityId: id,
          metadata:
            action === 'END_DAY' ? { resolvedTokens: resolved } : undefined,
        },
      });
      return sessionView(updated);
    });
  }

  snapshot(
    { organizationId }: TenantContext,
    id: string,
  ): Promise<QueueSessionSnapshot> {
    return this.prisma.$transaction(
      async (tx) => {
        const session = await tx.queueSession.findUnique({
          where: { organizationId, id },
        });
        if (!session) throw new NotFoundException('Queue session not found');
        const where = { organizationId, sessionId: id };
        const providers = await tx.providerAssignment.findMany({
          where: {
            organizationId,
            branchId: session.branchId,
            serviceId: session.serviceId,
            status: 'ACTIVE',
            provider: { status: 'ACTIVE' },
            branchService: {
              status: 'ACTIVE',
              branch: { status: 'ACTIVE' },
              service: { status: 'ACTIVE' },
            },
          },
          select: { provider: { select: { id: true, displayName: true } } },
          orderBy: [
            { provider: { displayName: 'asc' } },
            { providerId: 'asc' },
          ],
        });
        const totals = await tx.token.groupBy({
          by: ['status'],
          where,
          _count: { _all: true },
        });
        const counts: QueueSessionSnapshot['counts'] = {
          WAITING: 0,
          CALLED: 0,
          IN_SERVICE: 0,
          SKIPPED: 0,
          COMPLETED: 0,
          CANCELLED: 0,
          NO_SHOW: 0,
        };
        for (const total of totals) counts[total.status] = total._count._all;
        const current = await tx.token.findMany({
          where: { ...where, status: { in: [...activeTokenStatuses] } },
          select: {
            id: true,
            number: true,
            displayLabel: true,
            customerName: true,
            providerId: true,
            status: true,
            checkedInAt: true,
            calledAt: true,
            startedAt: true,
          } satisfies Prisma.TokenSelect,
          orderBy: { number: 'asc' },
        });
        return {
          ...sessionView(session),
          counts,
          eligibleProviders: providers.map(({ provider }) => provider),
          currentTokens: current.map(
            ({ checkedInAt, calledAt, startedAt, ...token }) => ({
              ...token,
              checkedInAt: checkedInAt?.toISOString() ?? null,
              calledAt: calledAt?.toISOString() ?? null,
              startedAt: startedAt?.toISOString() ?? null,
            }),
          ),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
