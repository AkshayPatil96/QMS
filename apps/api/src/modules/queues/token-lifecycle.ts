import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@qms/database';
import { bookingClosesAt } from './opening-hours.js';
import { serviceDateAt } from './queue-session.js';
import type {
  QueueToken,
  QueueTokenAction,
  QueueTokenEvent,
  QueueTokenStatus,
} from '@qms/types';

export const tokenSelect = {
  id: true,
  sessionId: true,
  number: true,
  displayLabel: true,
  source: true,
  entryChannel: true,
  customerName: true,
  customerPhone: true,
  whatsappAgreedAt: true,
  whatsappOffAt: true,
  providerId: true,
  status: true,
  checkedInAt: true,
  waitingSince: true,
  calledAt: true,
  startedAt: true,
  resolvedAt: true,
  createdAt: true,
} satisfies Prisma.TokenSelect;

export function tokenView(
  token: Prisma.TokenGetPayload<{ select: typeof tokenSelect }>,
): QueueToken {
  return {
    id: token.id,
    sessionId: token.sessionId,
    number: token.number,
    displayLabel: token.displayLabel,
    source: token.source,
    entryChannel: token.entryChannel,
    customerName: token.customerName,
    providerId: token.providerId,
    status: token.status,
    maskedPhone: token.customerPhone
      ? `••••${token.customerPhone.slice(-4)}`
      : null,
    whatsapp: token.whatsappAgreedAt !== null && !token.whatsappOffAt,
    checkedInAt: token.checkedInAt?.toISOString() ?? null,
    waitingSince: token.waitingSince.toISOString(),
    calledAt: token.calledAt?.toISOString() ?? null,
    startedAt: token.startedAt?.toISOString() ?? null,
    resolvedAt: token.resolvedAt?.toISOString() ?? null,
    createdAt: token.createdAt.toISOString(),
  };
}

export const tokenTransitions: Record<
  QueueTokenAction,
  {
    from: QueueTokenStatus[];
    to?: QueueTokenStatus;
    event: QueueTokenEvent['action'];
  }
> = {
  CHECK_IN: { from: ['WAITING'], event: 'CHECKED_IN' },
  ASSIGN: { from: ['WAITING'], event: 'ASSIGNED' },
  RECALL: { from: ['CALLED'], event: 'RECALLED' },
  START: { from: ['CALLED'], to: 'IN_SERVICE', event: 'STARTED' },
  COMPLETE: { from: ['IN_SERVICE'], to: 'COMPLETED', event: 'COMPLETED' },
  SKIP: { from: ['CALLED'], to: 'SKIPPED', event: 'SKIPPED' },
  REQUEUE: { from: ['SKIPPED'], to: 'WAITING', event: 'REQUEUED' },
  CANCEL: {
    from: ['WAITING', 'CALLED', 'SKIPPED'],
    to: 'CANCELLED',
    event: 'CANCELLED',
  },
  NO_SHOW: { from: ['CALLED', 'SKIPPED'], to: 'NO_SHOW', event: 'NO_SHOW' },
};

export async function requireEligibleProvider(
  tx: Prisma.TransactionClient,
  {
    organizationId,
    branchId,
    serviceId,
  }: { organizationId: string; branchId: string; serviceId: string },
  providerId: string,
) {
  const [assignment] = await tx.$queryRaw<{ active: boolean }[]>`
    SELECT (pa.status = 'ACTIVE' AND sp.status = 'ACTIVE') AS active
    FROM provider_assignments pa
    JOIN service_providers sp ON sp.organization_id = pa.organization_id AND sp.id = pa.provider_id
    WHERE pa.organization_id = ${organizationId}::uuid AND pa.provider_id = ${providerId}::uuid
      AND pa.branch_id = ${branchId}::uuid AND pa.service_id = ${serviceId}::uuid
    FOR SHARE OF pa, sp
  `;
  if (!assignment)
    throw new NotFoundException(
      'Provider assignment not found for this offering',
    );
  if (!assignment.active)
    throw new ConflictException('Provider assignment is inactive');
}

export async function nextWaitingTime(
  tx: Prisma.TransactionClient,
  organizationId: string,
  sessionId: string,
) {
  const { _max } = await tx.token.aggregate({
    where: { organizationId, sessionId, status: 'WAITING' },
    _max: { waitingSince: true },
  });
  return new Date(
    Math.max(Date.now(), (_max.waitingSince?.getTime() ?? 0) + 1),
  );
}

// Online bookings need someone who can serve them, and one live token per phone.
export function isPastServiceDate(serviceDate: Date, timeZone: string) {
  return serviceDate < serviceDateAt(new Date(), timeZone);
}

export async function requireBookableSession(
  tx: Prisma.TransactionClient,
  {
    id: sessionId,
    organizationId,
    branchId,
    serviceId,
    serviceDate,
    timezone,
    scheduledEnd,
  }: {
    id: string;
    organizationId: string;
    branchId: string;
    serviceId: string;
    serviceDate: Date;
    timezone: string;
    scheduledEnd: Date | null;
  },
  customerPhone: string | null,
  cutoffMinutes: number,
) {
  // Sessions don't auto-close at midnight; an earlier day's session must not take new online bookings.
  if (isPastServiceDate(serviceDate, timezone))
    throw new ConflictException(
      'Today’s session hasn’t opened yet. Please try again later.',
    );
  const closesAt = bookingClosesAt(scheduledEnd, cutoffMinutes);
  if (closesAt && closesAt <= new Date())
    throw new ConflictException(
      'Online booking has closed for this session. Please check the opening hours.',
    );
  const providers = await tx.providerAssignment.count({
    where: {
      organizationId,
      branchId,
      serviceId,
      status: 'ACTIVE',
      provider: { status: 'ACTIVE' },
    },
  });
  if (!providers)
    throw new ConflictException(
      'No one is available to serve this queue right now',
    );
  if (!customerPhone) return;
  const existing = await tx.token.findFirst({
    where: {
      organizationId,
      sessionId,
      customerPhone,
      status: { in: ['WAITING', 'CALLED', 'IN_SERVICE'] },
    },
    select: { id: true },
  });
  // Generic on purpose: this runs for unauthenticated bookings, so it must not
  // reveal another person's token.
  if (existing)
    throw new ConflictException(
      'This phone number already has an active booking in this queue',
    );
}
