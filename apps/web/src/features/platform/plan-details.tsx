import type { ClinicSubscription, Plan } from '@qms/types';
import { Check, CircleAlert, CirclePause } from 'lucide-react';
import type { ReactNode } from 'react';
import { calendarDateLabel, featureName, formatFee } from '@/lib/presentation';

const stateBadges = {
  ACTIVE: ['badge-success', Check, 'Active'],
  GRACE: ['badge-warning', CircleAlert, 'Payment due'],
  PAUSED: ['badge-danger', CirclePause, 'Paused'],
} as const;

export function PlanBadge({ state }: { state: Plan['state'] }) {
  const [tone, Icon, label] = stateBadges[state];
  return (
    <span className={`badge ${tone}`}>
      <Icon aria-hidden="true" />
      {label}
    </span>
  );
}

export function PaidUntil({ plan }: { plan: ClinicSubscription }) {
  if (!plan.activeUntil) return <>No end date</>;
  return (
    <>
      {calendarDateLabel(plan.activeUntil)}
      {plan.plan.pausesOn && plan.plan.state !== 'ACTIVE' && !plan.pausedAt && (
        <small className="muted">
          {plan.plan.state === 'GRACE' ? ' Pauses on ' : ' Paused since '}
          {calendarDateLabel(plan.plan.pausesOn)}
        </small>
      )}
    </>
  );
}

export function PlanDetails({
  plan,
  children,
}: {
  plan: ClinicSubscription;
  children?: ReactNode;
}) {
  const extraBranches = Math.max(
    0,
    plan.activeBranches - plan.includedBranches,
  );
  return (
    <dl className="details detail-grid">
      <div>
        <dt>Monthly total</dt>
        <dd>{formatFee(plan.monthlyTotalPaise)}</dd>
      </div>
      <div>
        <dt>Paid until</dt>
        <dd>
          <PaidUntil plan={plan} />
        </dd>
      </div>
      <div>
        <dt>Features</dt>
        <dd>
          {plan.features.length ? (
            <ul>
              {plan.features.map(
                ({ feature, websiteTier, pricePaise, endsOn }) => (
                  <li key={feature}>
                    {featureName({ feature, websiteTier })}:{' '}
                    {formatFee(pricePaise)}
                    {endsOn &&
                      (plan.plan.features.includes(feature)
                        ? `, trial until ${calendarDateLabel(endsOn)}`
                        : `, ended ${calendarDateLabel(endsOn)}`)}
                  </li>
                ),
              )}
            </ul>
          ) : (
            'Base only'
          )}
        </dd>
      </div>
      <div>
        <dt>Base price</dt>
        <dd>{formatFee(plan.basePricePaise)}</dd>
      </div>
      <div>
        <dt>Branches</dt>
        <dd>
          {plan.activeBranches} active, {plan.includedBranches} included
          {extraBranches > 0 &&
            `, ${extraBranches} extra ${plan.extraBranchPricePaise ? `at ${formatFee(plan.extraBranchPricePaise)}` : '(free)'}`}
        </dd>
      </div>
      {children}
    </dl>
  );
}
