import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@qms/database';
import type { OpeningSlot, QueueSession } from '@qms/types';
import type { z } from 'zod';
import { type BranchScope, requireBranch } from '../../common/branch-scope.js';
import type { Schedule } from './opening-hours.js';

export const activeTokenStatuses = ['CALLED', 'IN_SERVICE'] as const;
export const unresolvedTokenStatuses = [
  'WAITING',
  ...activeTokenStatuses,
  'SKIPPED',
] as const;

// End day resolves what reception would otherwise close one token at a time:
// people being served are done, people called but absent are no-shows, and
// people never called are cancelled because the business stopped serving.
// Each outcome is both the token status and its event action.
export const endDayOutcome = {
  WAITING: 'CANCELLED',
  CALLED: 'NO_SHOW',
  SKIPPED: 'NO_SHOW',
  IN_SERVICE: 'COMPLETED',
} as const satisfies Record<(typeof unresolvedTokenStatuses)[number], string>;

type Offering = { organizationId: string; branchId: string; serviceId: string };

export async function requireActiveOffering(
  tx: Prisma.TransactionClient,
  { organizationId, branchId, serviceId }: Offering,
) {
  const [offering] = await tx.$queryRaw<
    { timezone: string; active: boolean }[]
  >`
    SELECT b.timezone, (bs.status = 'ACTIVE' AND b.status = 'ACTIVE' AND s.status = 'ACTIVE') AS active
    FROM branch_services bs
    JOIN branches b ON b.organization_id = bs.organization_id AND b.id = bs.branch_id
    JOIN services s ON s.organization_id = bs.organization_id AND s.id = bs.service_id
    WHERE bs.organization_id = ${organizationId}::uuid AND bs.branch_id = ${branchId}::uuid
      AND bs.service_id = ${serviceId}::uuid
    FOR SHARE OF bs, b, s
  `;
  if (!offering)
    throw new NotFoundException('Branch service offering not found');
  if (!offering.active)
    throw new ConflictException('Branch service offering is inactive');
  return offering;
}

export async function lockSession(
  tx: Prisma.TransactionClient,
  scope: BranchScope,
  sessionId: string,
) {
  const { organizationId } = scope;
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM queue_sessions WHERE organization_id = ${organizationId}::uuid
      AND id = ${sessionId}::uuid FOR UPDATE
  `;
  if (!locked.length) throw new NotFoundException('Queue session not found');
  const session = await tx.queueSession.findUniqueOrThrow({
    where: { organizationId, id: sessionId },
  });
  requireBranch(scope, session.branchId, 'Queue session not found');
  return session;
}

export function serviceDateAt(time: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(time);
  const date = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );
  return new Date(`${date.year}-${date.month}-${date.day}T00:00:00Z`);
}

/** Queues the public booking page lists. */
export const publicQueues = {
  status: 'ACTIVE',
  allowPublicBooking: true,
  branchService: {
    status: 'ACTIVE',
    branch: { status: 'ACTIVE' },
    service: { status: 'ACTIVE' },
  },
} satisfies Prisma.QueueWhereInput;

/** Online bookings that count toward a session's quota. */
export const onlineQuotaTokens = {
  source: 'ONLINE_BOOKING',
  status: { not: 'CANCELLED' },
} satisfies Prisma.TokenWhereInput;

export function sessionView(
  session: Prisma.QueueSessionGetPayload<object>,
): QueueSession {
  return {
    id: session.id,
    organizationId: session.organizationId,
    queueId: session.queueId,
    branchId: session.branchId,
    serviceId: session.serviceId,
    serviceDate: session.serviceDate.toISOString().slice(0, 10),
    ordinal: session.ordinal,
    timezone: session.timezone,
    tokenPrefix: session.tokenPrefix,
    maxTokens: session.maxTokens,
    requiresCheckIn: session.requiresCheckIn,
    status: session.status,
    revision: session.revision,
    openedAt: session.openedAt.toISOString(),
    closedAt: session.closedAt?.toISOString() ?? null,
    scheduledStart: session.scheduledStart?.toISOString() ?? null,
    scheduledEnd: session.scheduledEnd?.toISOString() ?? null,
    onlineBooking: session.onlineBooking,
    onlineBookingMessage: session.onlineBookingMessage,
  };
}

export function validOrBadRequest<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new BadRequestException(
      result.error.issues[0]?.message ?? 'Check the opening hours',
    );
  return result.data;
}

const specialDayWindowMs = 16 * 86_400_000;

type ScheduleSource = {
  id: string;
  weeklyHours: Prisma.JsonValue;
  timezone: string;
};

// Special days from yesterday through about two weeks ahead, enough to find
// the current slot and the next opening in any time zone.
export async function schedulesFor(
  db: { queueSpecialDay: Pick<Prisma.QueueSpecialDayDelegate, 'findMany'> },
  organizationIds: string[],
  queues: ScheduleSource[],
  now = new Date(),
) {
  const days = queues.length
    ? await db.queueSpecialDay.findMany({
        where: {
          organizationId: { in: [...new Set(organizationIds)] },
          queueId: { in: queues.map(({ id }) => id) },
          date: {
            gte: new Date(now.getTime() - 2 * 86_400_000),
            lte: new Date(now.getTime() + specialDayWindowMs),
          },
        },
        select: { queueId: true, date: true, slots: true, note: true },
      })
    : [];
  return new Map(
    queues.map(({ id, weeklyHours, timezone }): [string, Schedule] => {
      const own = days.filter(({ queueId }) => queueId === id);
      const key = (date: Date) => date.toISOString().slice(0, 10);
      return [
        id,
        {
          timeZone: timezone,
          weeklyHours: weeklyHours as OpeningSlot[][],
          specialDays: new Map(
            own.map(({ date, slots }) => [key(date), slots as OpeningSlot[]]),
          ),
          notes: new Map(own.map(({ date, note }) => [key(date), note])),
        },
      ];
    }),
  );
}
