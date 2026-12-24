import { BadRequestException, ConflictException } from '@nestjs/common';
import type { FeatureKey, Prisma } from '@qms/database';
import type { Plan } from '@qms/types';
import { addDays, localDate } from '../queues/opening-hours.js';

/** What a query selects from an organization so planAt can read its plan. */
export const planSource = {
  timezone: true,
  subscription: {
    select: {
      activeUntil: true,
      graceDays: true,
      pausedAt: true,
      features: {
        select: { feature: true, endsOn: true },
        orderBy: { feature: 'asc' },
      },
    },
  },
} satisfies Prisma.OrganizationSelect;

type PlanSource = Prisma.OrganizationGetPayload<{ select: typeof planSource }>;

const calendarDay = (date: Date) => date.toISOString().slice(0, 10);

// Worked out from the dates on every read, so a payment or a longer grace
// period applies at once and nothing has to run at midnight.
export function planAt(
  { timezone, subscription }: PlanSource,
  now = new Date(),
): Plan {
  // Base product only, so a missing row never gives a feature away.
  if (!subscription) return { state: 'ACTIVE', features: [], pausesOn: null };
  const { activeUntil, graceDays, pausedAt } = subscription;
  const today = localDate(now, timezone);
  const paidUntil = activeUntil && calendarDay(activeUntil);
  const pausesOn = paidUntil && addDays(paidUntil, graceDays + 1);
  const current = subscription.features
    .filter(({ endsOn }) => !endsOn || today <= calendarDay(endsOn))
    .map(({ feature }) => feature);
  return {
    state:
      pausedAt || (pausesOn && today >= pausesOn)
        ? 'PAUSED'
        : paidUntil && today > paidUntil
          ? 'GRACE'
          : 'ACTIVE',
    // A Tokens trial can end while WhatsApp is still on.
    features: hasQueue(current)
      ? current
      : current.filter((feature) => feature !== 'WHATSAPP'),
    pausesOn,
  };
}

const hasQueue = (features: FeatureKey[]) =>
  features.includes('TOKENS') || features.includes('APPOINTMENTS');

/** Whether new work that needs one of these features may start. */
export function canStart(plan: Plan, ...anyOf: FeatureKey[]) {
  return (
    plan.state !== 'PAUSED' &&
    anyOf.some((feature) => plan.features.includes(feature))
  );
}

// Guards starting new work only. Work already started can always be finished,
// so never call this when calling, completing or closing. A 403 would make the
// web app treat the workspace as lost, hence 409.
export async function requireFeature(
  tx: Prisma.TransactionClient,
  organizationId: string,
  anyOf: FeatureKey[],
  /** Shown to patients instead of the plan's state. */
  publicMessage?: string,
) {
  const plan = planAt(
    await tx.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: planSource,
    }),
  );
  if (canStart(plan, ...anyOf)) return;
  throw new ConflictException(
    publicMessage ??
      (plan.state === 'PAUSED'
        ? 'Your plan is paused, so nothing new can be started. Patients already in line can still be served.'
        : 'This feature is not part of your plan'),
  );
}

const featureNames: Record<FeatureKey, string> = {
  TOKENS: 'Tokens',
  APPOINTMENTS: 'Appointments',
  WHATSAPP: 'WhatsApp',
  WEBSITE: 'Website',
};

// Each later phase adds its feature here once it is built.
const availableFeatures: FeatureKey[] = ['TOKENS'];

export function checkFeatures(features: { feature: FeatureKey }[]) {
  const keys = features.map(({ feature }) => feature);
  if (new Set(keys).size !== keys.length)
    throw new BadRequestException('Add each feature only once');
  if (keys.includes('WHATSAPP') && !hasQueue(keys))
    throw new BadRequestException('WhatsApp needs Tokens or Appointments');
  const unbuilt = keys.find((key) => !availableFeatures.includes(key));
  if (unbuilt)
    throw new BadRequestException(
      `${featureNames[unbuilt]} is not available yet`,
    );
}
