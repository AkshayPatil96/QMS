'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  OrganizationSubscription,
  Plan,
  SubscriptionPayment,
} from '@qms/types';
import { paiseToRupees, rupeesToPaise } from '@qms/validation';
import { Check, CircleAlert, CirclePause } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { ConfirmDialog, Dialog } from '@/components/dialog';
import {
  RecordForm,
  type Field,
  type FormValues,
} from '@/components/record-form';
import { RecordTable, type Column } from '@/components/record-table';
import {
  Card,
  ErrorNotice,
  ErrorState,
  LoadingState,
  PageHeading,
} from '@/components/ui';
import { api } from '@/lib/api';
import {
  calendarDateLabel,
  count,
  dateLabel,
  featureLabels,
  formatFee,
  paymentMethodLabels,
} from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import { PlanFields, planPayload, planValues } from './plan-form';

const stateBadges = {
  ACTIVE: ['badge-success', Check, 'Active'],
  GRACE: ['badge-warning', CircleAlert, 'Payment due'],
  PAUSED: ['badge-danger', CirclePause, 'Paused'],
} as const;

function PlanBadge({ state }: { state: Plan['state'] }) {
  const [tone, Icon, label] = stateBadges[state];
  return (
    <span className={`badge ${tone}`}>
      <Icon aria-hidden="true" />
      {label}
    </span>
  );
}

function PaidUntil({ plan }: { plan: OrganizationSubscription }) {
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

const columns: Column<OrganizationSubscription>[] = [
  {
    label: 'Organization',
    cell: ({ id, name }) => (
      <Link className="text-link" href={`/admin/organizations/${id}`}>
        <strong>{name}</strong>
      </Link>
    ),
  },
  {
    label: 'Features',
    cell: ({ plan }) =>
      plan.features.map((key) => featureLabels[key]).join(', ') || 'Base only',
  },
  {
    label: 'Monthly total',
    cell: ({ monthlyTotalPaise }) => formatFee(monthlyTotalPaise),
  },
  { label: 'State', cell: ({ plan }) => <PlanBadge state={plan.state} /> },
  { label: 'Paid until', cell: (plan) => <PaidUntil plan={plan} /> },
];

export function Subscriptions() {
  const [due, setDue] = useState(false);
  return (
    <>
      <PageHeading
        title="Subscriptions"
        description="What each organization pays for and until when. Earliest dates come first."
      />
      <RecordTable
        // Starts again from the first page when the filter changes.
        key={String(due)}
        path={`/admin/subscriptions${due ? '?due=true' : ''}`}
        label="Subscriptions"
        columns={columns}
        statusFilter={false}
        empty={{
          description: due
            ? 'Nobody is overdue or due in the next 7 days.'
            : undefined,
        }}
        controls={
          <select
            className="input"
            aria-label="Show"
            value={due ? 'due' : ''}
            onChange={(event) => setDue(event.target.value === 'due')}
          >
            <option value="">All organizations</option>
            <option value="due">Due or overdue</option>
          </select>
        }
      />
    </>
  );
}

const paymentFields: Field[] = [
  {
    name: 'amount',
    label: 'Amount received (₹)',
    required: true,
    validation: z
      .string()
      .trim()
      .refine(
        (value) => !!rupeesToPaise(value),
        'Enter an amount above 0, such as 1500 or 1499.50',
      ),
  },
  { name: 'paidOn', label: 'Paid on', type: 'date', required: true },
  {
    name: 'method',
    label: 'Method',
    required: true,
    options: Object.entries(paymentMethodLabels).map(([value, label]) => ({
      value,
      label,
    })),
  },
  {
    name: 'reference',
    label: 'Reference',
    validation: z.string().trim().max(120),
    hint: 'Such as the UPI or bank transfer number.',
  },
  { name: 'coversFrom', label: 'Covers from', type: 'date', required: true },
  {
    name: 'coversUntil',
    label: 'Covers until',
    type: 'date',
    required: true,
    hint: 'The plan is paid until this day.',
  },
];
const voidFields: Field[] = [
  {
    name: 'activeUntil',
    label: 'Paid until, without this payment',
    type: 'date',
    full: true,
    hint: 'Leave empty for no end date.',
  },
];

const dayBefore = (date: string) =>
  new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10);

const paymentColumns: Column<SubscriptionPayment>[] = [
  { label: 'Paid on', cell: ({ paidOn }) => calendarDateLabel(paidOn) },
  {
    label: 'Amount',
    cell: ({ amountPaise, voidedAt }) =>
      voidedAt ? (
        <s className="muted">{formatFee(amountPaise)}</s>
      ) : (
        <strong>{formatFee(amountPaise)}</strong>
      ),
  },
  {
    label: 'Method',
    cell: ({ method, reference }) => (
      <>
        {paymentMethodLabels[method]}
        {reference && <small className="muted"> {reference}</small>}
      </>
    ),
  },
  {
    label: 'Covers',
    cell: ({ coversFrom, coversUntil }) =>
      `${calendarDateLabel(coversFrom)} – ${calendarDateLabel(coversUntil)}`,
  },
  {
    label: 'Recorded by',
    cell: ({ recordedBy }) => `${recordedBy.firstName} ${recordedBy.lastName}`,
  },
];

// Each open form keeps the plan it started from, so a refresh behind it can't
// hide that someone else changed the plan.
type Open =
  | { form: 'edit' | 'payment' | 'pause'; plan: OrganizationSubscription }
  | {
      form: 'void';
      plan: OrganizationSubscription;
      payment: SubscriptionPayment;
    };

export function OrganizationSubscriptionPanel({
  organizationId,
}: {
  organizationId: string;
}) {
  const organizationPath = `/admin/organizations/${organizationId}`;
  const path = `${organizationPath}/subscription`;
  const query = useQuery({
    queryKey: ['data', path],
    queryFn: ({ signal }) => api<OrganizationSubscription>(path, { signal }),
  });
  const client = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState<Open>();
  const close = () => setOpen(undefined);

  async function send(
    target: string,
    message: string,
    body?: unknown,
    method: 'POST' | 'PUT' = 'POST',
  ) {
    await api(target, { method, body });
    await client.invalidateQueries({ queryKey: ['data'] });
    close();
    toast(message);
  }
  const pause = useMutation({
    mutationFn: (paused: boolean) =>
      paused
        ? send(`${path}/pause`, 'Plan paused')
        : send(`${path}/resume`, 'Plan resumed'),
  });

  if (query.isPending) return <LoadingState label="Loading subscription…" />;
  if (query.isError)
    return (
      <ErrorState error={query.error} retry={() => void query.refetch()} />
    );
  const plan = query.data;
  const extraBranches = Math.max(
    0,
    plan.activeBranches - plan.includedBranches,
  );

  return (
    <>
      <Card title="Subscription" action={<PlanBadge state={plan.plan.state} />}>
        <div className="stack">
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
                    {plan.features.map(({ feature, pricePaise, endsOn }) => (
                      <li key={feature}>
                        {featureLabels[feature]}: {formatFee(pricePaise)}
                        {endsOn &&
                          (plan.plan.features.includes(feature)
                            ? `, trial until ${calendarDateLabel(endsOn)}`
                            : `, ended ${calendarDateLabel(endsOn)}`)}
                      </li>
                    ))}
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
            <div>
              <dt>Grace period</dt>
              <dd>{count(plan.graceDays, 'day')}</dd>
            </div>
            {plan.pausedAt && (
              <div>
                <dt>Paused by hand</dt>
                <dd>
                  {dateLabel(plan.pausedAt)}. A payment does not resume it.
                </dd>
              </div>
            )}
            {plan.note && (
              <div>
                <dt>Note</dt>
                <dd>{plan.note}</dd>
              </div>
            )}
          </dl>
          {pause.isError && <ErrorNotice error={pause.error} />}
          <div className="form-actions">
            <button
              type="button"
              className="btn"
              disabled={pause.isPending}
              onClick={() =>
                plan.pausedAt
                  ? pause.mutate(false)
                  : setOpen({ form: 'pause', plan })
              }
            >
              {plan.pausedAt ? 'Resume plan' : 'Pause plan'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setOpen({ form: 'edit', plan })}
            >
              Edit plan
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setOpen({ form: 'payment', plan })}
            >
              Record payment
            </button>
          </div>
        </div>
      </Card>
      <div className="stack-small">
        <h2>Payments</h2>
        <RecordTable
          path={`${organizationPath}/payments`}
          label="Payments"
          columns={paymentColumns}
          statusFilter={false}
          action={(payment) =>
            payment.voidedAt ? (
              <span className="badge badge-neutral">Voided</span>
            ) : (
              <button
                type="button"
                className="btn btn-sm"
                aria-label={`Void payment of ${formatFee(payment.amountPaise)}`}
                onClick={() => setOpen({ form: 'void', plan, payment })}
              >
                Void
              </button>
            )
          }
        />
      </div>
      {open?.form === 'edit' && (
        <Dialog title="Edit plan" drawer onClose={close}>
          <PlanForm
            plan={open.plan}
            onCancel={close}
            onSave={(values) =>
              send(
                path,
                'Plan saved',
                { ...planPayload(values), updatedAt: open.plan.updatedAt },
                'PUT',
              )
            }
          />
        </Dialog>
      )}
      {open?.form === 'payment' && (
        <Dialog
          title="Record payment"
          description="For money already received by UPI, bank transfer or cash."
          onClose={close}
        >
          <RecordForm
            groups={[{ fields: paymentFields }]}
            initial={{
              amount: open.plan.monthlyTotalPaise
                ? paiseToRupees(open.plan.monthlyTotalPaise)
                : '',
              // en-CA formats as YYYY-MM-DD.
              paidOn: new Date().toLocaleDateString('en-CA'),
              method: 'UPI',
              coversFrom: open.plan.nextPeriod.from,
              coversUntil: open.plan.nextPeriod.until,
            }}
            submitLabel="Record payment"
            onSave={({ amount, reference, ...values }) =>
              send(`${organizationPath}/payments`, 'Payment recorded', {
                ...values,
                amountPaise: rupeesToPaise(amount ?? ''),
                reference: reference || null,
              })
            }
            onCancel={close}
          />
        </Dialog>
      )}
      {open?.form === 'void' && (
        <Dialog
          title="Void payment"
          description={`${formatFee(open.payment.amountPaise)} paid on ${calendarDateLabel(open.payment.paidOn)}. The entry stays in the history, marked as voided.`}
          onClose={close}
        >
          <RecordForm
            groups={[{ fields: voidFields }]}
            initial={{
              // Only the payment that set the current date moves it back.
              activeUntil:
                open.plan.activeUntil === open.payment.coversUntil
                  ? dayBefore(open.payment.coversFrom)
                  : (open.plan.activeUntil ?? ''),
            }}
            submitLabel="Void payment"
            onSave={({ activeUntil }) =>
              send(
                `${organizationPath}/payments/${open.payment.id}/void`,
                'Payment voided',
                { activeUntil: activeUntil || null },
              )
            }
            onCancel={close}
          />
        </Dialog>
      )}
      {open?.form === 'pause' && (
        <ConfirmDialog
          title="Pause this plan?"
          text="No new queues, sessions or tokens can be started. People already in line can still be served, and no data is deleted."
          confirm="Pause plan"
          danger
          onConfirm={() => pause.mutate(true)}
          onClose={close}
        />
      )}
    </>
  );
}

function PlanForm({
  plan,
  onSave,
  onCancel,
}: {
  plan: OrganizationSubscription;
  onSave: (values: FormValues) => Promise<void>;
  onCancel: () => void;
}) {
  const save = useMutation({ mutationFn: onSave });
  return (
    <form
      className="stack"
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        save.mutate(
          Object.fromEntries(new FormData(event.currentTarget)) as FormValues,
        );
      }}
    >
      <PlanFields values={planValues(plan)} />
      {save.isError && <ErrorNotice error={save.error} />}
      <div className="form-actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={save.isPending}
        >
          {save.isPending ? 'Saving…' : 'Save plan'}
        </button>
      </div>
    </form>
  );
}
