'use client';

import { useQuery } from '@tanstack/react-query';
import type { ClinicSubscription, SessionMembership } from '@qms/types';
import { CalendarClock, CircleAlert, CirclePause, Lock } from 'lucide-react';
import { Card, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { PlanBadge, PlanDetails } from '@/features/platform/plan-details';
import { api } from '@/lib/api';
import {
  calendarDateLabel,
  canManage,
  contactUs,
  endsSoon,
  featureLabels,
  planShows,
  type Terms,
} from '@/lib/presentation';

/** Prices and dates, for owners and admins only. */
export function useOwnPlan(organizationId?: string) {
  const path = `/organizations/${organizationId}/subscription`;
  return useQuery({
    queryKey: ['data', path],
    enabled: !!organizationId,
    queryFn: ({ signal }) => api<ClinicSubscription>(path, { signal }),
  });
}

// Owners and admins are reminded before anything stops. Everyone is told once
// it has, because the front desk is who notices.
export function PlanNotice({
  membership: { role, organization, plan },
  terms,
}: {
  membership: SessionMembership;
  terms: Terms;
}) {
  const manager = canManage(role);
  const own = useOwnPlan(manager ? organization.id : undefined).data;
  const queue = planShows(plan.features, 'queue');
  if (plan.state === 'PAUSED')
    return (
      <div className="alert alert-danger" role="status">
        <CirclePause aria-hidden="true" />
        <div>
          <strong>Your plan is paused</strong>
          <p>
            {queue &&
              `New tokens can’t be given. ${terms.customers} already in line can still be served. `}
            Your data is safe.
            {manager && ` ${contactUs('to resume')}`}
          </p>
        </div>
      </div>
    );
  if (!manager) return null;
  if (plan.state === 'GRACE' && plan.pausesOn)
    return (
      <div className="alert alert-warning" role="status">
        <CircleAlert aria-hidden="true" />
        <div>
          <strong>Payment is due</strong>
          <p>
            {queue ? 'New tokens stop' : 'Your plan pauses'} on{' '}
            {calendarDateLabel(plan.pausesOn)}. {contactUs('to pay')}
          </p>
        </div>
      </div>
    );
  const ending = [
    { name: 'plan', until: own?.activeUntil },
    ...(own?.features ?? [])
      .filter(({ feature }) => plan.features.includes(feature))
      .map(({ feature, endsOn }) => ({
        name: `${featureLabels[feature]} trial`,
        until: endsOn,
      })),
  ].flatMap(({ name, until }) =>
    until && endsSoon(until)
      ? [`Your ${name} runs until ${calendarDateLabel(until)}`]
      : [],
  );
  if (!ending.length) return null;
  return (
    <div className="alert alert-info" role="status">
      <CalendarClock aria-hidden="true" />
      <div>
        {ending.map((line) => (
          <strong key={line}>{line}</strong>
        ))}
        <p>{contactUs('to renew')}</p>
      </div>
    </div>
  );
}

export function NotInPlan({ manager }: { manager: boolean }) {
  return (
    <section className="card">
      <EmptyState
        icon={Lock}
        title="This feature is not in your plan"
        description={
          manager
            ? contactUs('to add it')
            : 'Ask your owner or administrator if you need it.'
        }
      />
    </section>
  );
}

export function PlanTab({ organizationId }: { organizationId: string }) {
  const plan = useOwnPlan(organizationId);
  if (plan.isPending) return <LoadingState label="Loading your plan…" />;
  if (plan.isError)
    return <ErrorState error={plan.error} retry={() => void plan.refetch()} />;
  return (
    <Card
      title="Your plan"
      description={`Prices are per month. ${contactUs('to change it')}`}
      action={<PlanBadge state={plan.data.plan.state} />}
    >
      <PlanDetails plan={plan.data} />
    </Card>
  );
}
