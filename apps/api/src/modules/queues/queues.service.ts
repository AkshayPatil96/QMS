import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@qms/database';
import type {
  OpeningSlot,
  QueueSessionAction,
  QueueSessionSnapshot,
  QueueSpecialDay,
} from '@qms/types';
import { specialDaySchema, weeklyHoursSchema } from '@qms/validation';
import type { TenantContext } from '../../common/access.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import {
  addDays,
  closedToday,
  localDate,
  nextOpening,
  upcomingSpecialDays,
  slotFor,
  type Schedule,
  type Slot,
} from './opening-hours.js';
import type {
  CreateQueueDto,
  ListQueuesDto,
  ListQueueSessionsDto,
  QueueSpecialDaysDto,
  UpdateQueueDto,
} from './queue.dto.js';
import {
  activeTokenStatuses,
  endDayOutcome,
  lockSession,
  onlineQuotaTokens,
  requireActiveOffering,
  schedulesFor,
  serviceDateAt,
  sessionView,
  unresolvedTokenStatuses,
  validOrBadRequest,
} from './queue-session.js';

type Tenant = Pick<TenantContext, 'organizationId'>;

function scheduleInput({ weeklyHours }: { weeklyHours?: unknown }) {
  return weeklyHours === undefined
    ? {}
    : {
        weeklyHours: validOrBadRequest(
          weeklyHoursSchema,
          weeklyHours,
        ) as Prisma.InputJsonValue,
      };
}

function specialDayView(day: {
  id: string;
  queueId: string;
  date: Date;
  slots: Prisma.JsonValue;
  note: string | null;
}): QueueSpecialDay {
  return {
    id: day.id,
    queueId: day.queueId,
    date: day.date.toISOString().slice(0, 10),
    slots: day.slots as OpeningSlot[],
    note: day.note,
  };
}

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
                scheduledEnd: true,
                onlineBooking: true,
                onlineBookingMessage: true,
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
    const scheduled = items.filter(({ autoSchedule }) => autoSchedule);
    const schedules = await schedulesFor(
      this.prisma,
      [organizationId],
      scheduled.map(({ id, weeklyHours, branchService }) => ({
        id,
        weeklyHours,
        timezone: branchService.branch.timezone,
      })),
    );
    const sessionIds = items.flatMap(({ sessions }) =>
      sessions.map(({ id }) => id),
    );
    const online = new Map(
      sessionIds.length
        ? (
            await this.prisma.token.groupBy({
              by: ['sessionId'],
              where: {
                organizationId,
                sessionId: { in: sessionIds },
                ...onlineQuotaTokens,
              },
              _count: { _all: true },
            })
          ).map(({ sessionId, _count }) => [sessionId, _count._all])
        : [],
    );
    const now = new Date();
    return {
      items: items.map(({ branchService, sessions: [session], ...queue }) => {
        const schedule = schedules.get(queue.id);
        return {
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
                  scheduledEnd: session.scheduledEnd?.toISOString() ?? null,
                  onlineBooking: session.onlineBooking,
                  onlineBookingMessage: session.onlineBookingMessage,
                  onlineTokens: online.get(session.id) ?? 0,
                }
              : null,
          opensAt: schedule
            ? (nextOpening(now, schedule)?.toISOString() ?? null)
            : null,
          specialDays: schedule ? upcomingSpecialDays(now, schedule) : [],
        };
      }),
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
    const data = { ...input, ...scheduleInput(input), organizationId };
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
          data: { ...input, ...scheduleInput(input) },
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

  // The scheduler passes the slot it is opening; a manual opening joins the
  // running or next slot today, unless that slot already had its session.
  async openSession(
    actorUserId: string | null,
    { organizationId }: Tenant,
    queueId: string,
    slot?: Slot,
    onlineBooking?: boolean,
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
        const schedule = queue.autoSchedule
          ? (
              await schedulesFor(
                tx,
                [organizationId],
                [{ ...queue, timezone }],
                openedAt,
              )
            ).get(queue.id)
          : undefined;
        const scheduledSlot =
          slot ??
          (schedule
            ? await this.unopenedSlot(tx, queue, schedule, openedAt)
            : undefined);
        // Opening on a day marked closed keeps online booking off unless
        // staff chose otherwise.
        const dayClosed = !!schedule && closedToday(openedAt, schedule);
        const takesOnline = onlineBooking ?? !dayClosed;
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
            scheduledStart: scheduledSlot?.start,
            scheduledEnd: scheduledSlot?.end,
            onlineBooking: takesOnline,
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: 'queue_session.opened',
            entityType: 'QueueSession',
            entityId: session.id,
            metadata: {
              onlineBooking: takesOnline,
              ...(scheduledSlot
                ? { scheduledEnd: scheduledSlot.end.toISOString() }
                : {}),
              ...(dayClosed ? { openedOnClosedDay: true } : {}),
            },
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
    actorUserId: string | null,
    { organizationId }: Tenant,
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
              actorType: actorUserId ? 'STAFF' : 'SYSTEM',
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

  // Walk-ins carry on either way; this only stops or restarts the booking page.
  setOnlineBooking(
    actorUserId: string,
    { organizationId }: Tenant,
    id: string,
    enabled: boolean,
    message?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const session = await lockSession(tx, organizationId, id);
      if (session.status === 'CLOSED')
        throw new ConflictException('Queue session is closed');
      const updated = await tx.queueSession.update({
        where: { organizationId, id },
        data: {
          onlineBooking: enabled,
          onlineBookingMessage: enabled ? null : message || null,
          revision: { increment: 1 },
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: enabled
            ? 'queue_session.online_booking_on'
            : 'queue_session.online_booking_off',
          entityType: 'QueueSession',
          entityId: id,
          metadata: !enabled && message ? { message } : undefined,
        },
      });
      return sessionView(updated);
    });
  }

  private async unopenedSlot(
    tx: Prisma.TransactionClient,
    queue: { id: string; organizationId: string },
    schedule: Schedule,
    now: Date,
  ) {
    const slot = slotFor(now, schedule);
    if (!slot) return undefined;
    const used = await tx.queueSession.findFirst({
      where: {
        organizationId: queue.organizationId,
        queueId: queue.id,
        scheduledStart: slot.start,
      },
      select: { id: true },
    });
    return used ? undefined : slot;
  }

  private async queueWithTimezone(organizationId: string, id: string) {
    const queue = await this.prisma.queue.findUnique({
      where: { organizationId, id },
      select: {
        id: true,
        branchId: true,
        autoSchedule: true,
        weeklyHours: true,
        onlineBookingCutoffMinutes: true,
        branchService: { select: { branch: { select: { timezone: true } } } },
      },
    });
    if (!queue) throw new NotFoundException('Queue not found');
    return { ...queue, timezone: queue.branchService.branch.timezone };
  }

  async listSpecialDays({ organizationId }: TenantContext, queueId: string) {
    const { timezone } = await this.queueWithTimezone(organizationId, queueId);
    const days = await this.prisma.queueSpecialDay.findMany({
      where: {
        organizationId,
        queueId,
        date: { gte: serviceDateAt(new Date(), timezone) },
      },
      orderBy: { date: 'asc' },
      take: 200,
    });
    return days.map(specialDayView);
  }

  async setSpecialDays(
    actorUserId: string,
    context: TenantContext,
    queueId: string,
    input: QueueSpecialDaysDto,
  ) {
    const { organizationId } = context;
    const { from, to, slots, note, applyToBranch } = validOrBadRequest(
      specialDaySchema,
      input,
    );
    const queue = await this.queueWithTimezone(organizationId, queueId);
    const today = localDate(new Date(), queue.timezone);
    if (to < today)
      throw new BadRequestException('Choose today or a later date');
    const targets = applyToBranch
      ? await this.prisma.queue.findMany({
          where: { organizationId, branchId: queue.branchId },
          select: { id: true },
        })
      : [{ id: queueId }];
    const dates: string[] = [];
    for (let date = from; date <= to; date = addDays(date, 1)) dates.push(date);
    await this.prisma.$transaction(async (tx) => {
      for (const target of targets)
        for (const date of dates) {
          const day = new Date(`${date}T00:00:00Z`);
          const values = {
            slots: slots as Prisma.InputJsonValue,
            note: note || null,
          };
          await tx.queueSpecialDay.upsert({
            where: {
              organizationId_queueId_date: {
                organizationId,
                queueId: target.id,
                date: day,
              },
            },
            create: {
              organizationId,
              queueId: target.id,
              date: day,
              ...values,
            },
            update: values,
          });
        }
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'queue.special_days_set',
          entityType: 'Queue',
          entityId: queueId,
          metadata: {
            from,
            to,
            closed: slots.length === 0,
            queues: targets.length,
          },
        },
      });
      // A session already running on a day just marked closed keeps serving
      // walk-ins but stops taking online bookings.
      if (!slots.length && from <= today && today <= to)
        await tx.queueSession.updateMany({
          where: {
            organizationId,
            queueId: { in: targets.map(({ id }) => id) },
            status: { in: ['OPEN', 'PAUSED'] },
            onlineBooking: true,
          },
          data: { onlineBooking: false, revision: { increment: 1 } },
        });
    });
    return this.listSpecialDays(context, queueId);
  }

  async removeSpecialDay(
    actorUserId: string,
    { organizationId }: TenantContext,
    queueId: string,
    id: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.queueSpecialDay.deleteMany({
        where: { organizationId, queueId, id },
      });
      if (!count) throw new NotFoundException('Special day not found');
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'queue.special_day_removed',
          entityType: 'Queue',
          entityId: queueId,
        },
      });
    });
  }

  // Copies the whole schedule, including automatic open and close, to other
  // queues in the same branch, since they share the branch time zone.
  async copySchedule(
    actorUserId: string,
    { organizationId }: TenantContext,
    queueId: string,
    queueIds: string[],
  ) {
    const source = await this.queueWithTimezone(organizationId, queueId);
    const ids = [...new Set(queueIds.map((id) => id.toLowerCase()))].filter(
      (id) => id !== source.id,
    );
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.queue.updateMany({
        where: { organizationId, branchId: source.branchId, id: { in: ids } },
        data: {
          autoSchedule: source.autoSchedule,
          weeklyHours: source.weeklyHours as Prisma.InputJsonValue,
          onlineBookingCutoffMinutes: source.onlineBookingCutoffMinutes,
        },
      });
      if (count !== ids.length)
        throw new NotFoundException('Choose queues from the same branch');
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'queue.schedule_copied',
          entityType: 'Queue',
          entityId: queueId,
          metadata: { queueIds: ids },
        },
      });
      return { updated: count };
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
