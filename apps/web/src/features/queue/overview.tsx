'use client';

import { useQuery } from '@tanstack/react-query';
import type { Page } from '@qms/types';
import {
  Building2,
  Circle,
  CircleCheck,
  CirclePlay,
  ExternalLink,
  IndianRupee,
  Layers,
  ListOrdered,
  Users,
  UsersRound,
} from 'lucide-react';
import Link from 'next/link';
import { Kpi } from '@/components/kit';
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Metric,
  PageHeading,
} from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import { SessionBadge } from '@/features/sample/badges';
import { api } from '@/lib/api';
import { canManage, rateCardHref, type Terms } from '@/lib/presentation';
import { accessLost, canOperateQueue } from './queue-data';
import { useBranchQueues } from '@/features/auth/branch-scope';
import { QueueStale } from './queue-ui';

export function BusinessOverview() {
  const { membership, terms, shows } = useWorkspace();
  const { id, name } = membership.organization;
  const base = `/dashboard/${id}`;
  const allowed = canOperateQueue(membership.role);
  const manager = canManage(membership.role);
  const queues = useBranchQueues(allowed ? id : undefined);
  if (!shows('queue')) return <SetupSummary />;
  if (!allowed)
    return (
      <>
        <PageHeading title={`Welcome to QMS, ${name}`} />
        <section className="card">
          <EmptyState
            title={`${terms.provider} workspace`}
            description={`See the ${terms.customers.toLowerCase()} waiting for you, call the next one, and start and complete their visits.`}
            action={
              <Link className="btn btn-primary" href={`${base}/my-queue`}>
                Open my queue
              </Link>
            }
          />
        </section>
      </>
    );
  if (queues.isPending) return <LoadingState label="Loading your business…" />;
  if (accessLost(queues.error) || !queues.data)
    return (
      <ErrorState error={queues.error} retry={() => void queues.refetch()} />
    );
  const active = queues.data.filter(({ activeSession }) => activeSession);
  const waiting = active.reduce(
    (total, queue) => total + (queue.activeSession?.waiting ?? 0),
    0,
  );
  return (
    <>
      <PageHeading
        title={
          queues.data.length ? 'Queue overview' : `Welcome to QMS, ${name}`
        }
        action={
          queues.data.length > 0 && (
            <Link href={`${base}/queue`} className="btn btn-primary">
              <ListOrdered aria-hidden="true" /> Live Queue
            </Link>
          )
        }
      />
      <QueueStale error={queues.error} retry={() => void queues.refetch()} />
      {queues.data.length ? (
        <>
          <div className="grid-3 queue-stats">
            <Kpi
              label={`Waiting ${terms.customers.toLowerCase()}`}
              value={waiting}
              icon={Users}
            />
            <Kpi
              label="Open sessions"
              value={
                active.filter(
                  ({ activeSession }) => activeSession?.status === 'OPEN',
                ).length
              }
              icon={CirclePlay}
            />
            <Kpi
              label="Paused sessions"
              value={
                active.filter(
                  ({ activeSession }) => activeSession?.status === 'PAUSED',
                ).length
              }
            />
          </div>
          <section className="card" aria-label="Queues by branch">
            <header className="card-header">
              <div>
                <h2>Queues by branch</h2>
                <p>
                  Open a queue to begin a shift or check its current session.
                </p>
              </div>
            </header>
            <div
              className="table-scroll"
              role="region"
              aria-label="Queue overview list"
              tabIndex={0}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Queue</th>
                    <th scope="col">Branch</th>
                    <th scope="col" className="hide-sm">
                      {terms.service}
                    </th>
                    <th scope="col">Session</th>
                    <th scope="col" className="hide-sm">
                      Waiting
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {queues.data.map((queue) => (
                    <tr key={queue.id}>
                      <td>
                        <Link
                          className="strong"
                          href={`${base}/queue?queue=${queue.id}`}
                        >
                          {queue.name}
                        </Link>
                      </td>
                      <td>{queue.branch.name}</td>
                      <td className="hide-sm">{queue.service.name}</td>
                      <td>
                        <SessionBadge
                          status={
                            queue.activeSession?.status === 'OPEN'
                              ? 'open'
                              : queue.activeSession?.status === 'PAUSED'
                                ? 'paused'
                                : 'closed'
                          }
                        />
                      </td>
                      <td className="num hide-sm">
                        {queue.activeSession?.waiting ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : manager ? (
        <SetupChecklist organizationId={id} terms={terms} />
      ) : (
        <section className="card">
          <EmptyState
            icon={ListOrdered}
            title="No queue activity yet"
            description={
              manager
                ? `Set up an active branch offering and assign a ${terms.provider.toLowerCase()} before opening a queue.`
                : 'Ask an owner or administrator to configure a queue for this organization.'
            }
            action={
              manager && (
                <Link
                  className="btn btn-primary"
                  href={`${base}/queue-settings`}
                >
                  Create your first queue
                </Link>
              )
            }
          />
        </section>
      )}
    </>
  );
}

const activeTotal = (
  organizationId: string,
  resource: string,
  filter = '',
) => ({
  queryKey: ['data', organizationId, resource, 'setup', filter],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api<Page<unknown>>(
      `/organizations/${organizationId}/${resource}?status=ACTIVE&limit=1${filter}`,
      { signal },
    ).then(({ total }) => total),
});

// The overview of a clinic without queues: what its public pages are built from.
function SetupSummary() {
  const { membership, terms } = useWorkspace();
  const { id, name, slug } = membership.organization;
  const branches = useQuery(activeTotal(id, 'branches'));
  const providers = useQuery(activeTotal(id, 'providers'));
  const services = useQuery(activeTotal(id, 'services'));
  const unpriced = useQuery(activeTotal(id, 'services', '&feeMissing=true'));
  const queries = [branches, providers, services, unpriced];
  const failed = queries.find(({ isError }) => isError);
  // Only owners and administrators have these pages in their menu.
  const href = (page: string) =>
    canManage(membership.role) ? `/dashboard/${id}/${page}` : undefined;
  return (
    <>
      <PageHeading title={`Welcome to QMS, ${name}`} />
      {failed ? (
        <ErrorState
          error={failed.error}
          retry={() => queries.forEach((query) => void query.refetch())}
        />
      ) : (
        <div className="metric-grid">
          <Metric
            label="Branches"
            icon={Building2}
            value={branches.data}
            href={href('branches')}
          />
          <Metric
            label={terms.providers}
            icon={UsersRound}
            value={providers.data}
            href={href('providers')}
          />
          <Metric
            label={terms.services}
            icon={Layers}
            value={services.data}
            href={href('services')}
          />
          {/* Fees are set per branch, from the Branches page. */}
          <Metric
            label={`${terms.services} without a fee`}
            icon={IndianRupee}
            value={unpriced.data}
            href={href('branches')}
          />
        </div>
      )}
      <Card
        title="Your rate card"
        description={`The public page with your ${terms.services.toLowerCase()}, fees and ${terms.providers.toLowerCase()}. Share it with ${terms.customers.toLowerCase()}.`}
        action={
          <Link className="btn" href={rateCardHref(slug, {})} target="_blank">
            <ExternalLink aria-hidden="true" />
            Open<span className="sr-only"> rate card</span>
          </Link>
        }
      >
        <p className="small muted">
          {unpriced.data
            ? `A ${terms.service.toLowerCase()} without a fee shows “Ask at reception”. Set fees from Branches.`
            : 'It updates as soon as you save a change.'}
        </p>
      </Card>
    </>
  );
}

// A new organization needs these in order before a queue can open.
function SetupChecklist({
  organizationId,
  terms,
}: {
  organizationId: string;
  terms: Terms;
}) {
  const base = `/dashboard/${organizationId}`;
  const services = useQuery(activeTotal(organizationId, 'services'));
  const providers = useQuery(activeTotal(organizationId, 'providers'));
  const steps = [
    {
      done: !!services.data,
      title: `Add your ${terms.services.toLowerCase()}`,
      detail: `What ${terms.customers.toLowerCase()} come for. Then offer each one at a branch from Branches.`,
      href: `${base}/services`,
      action: `Open ${terms.services}`,
    },
    {
      done: !!providers.data,
      title: `Add your ${terms.providers.toLowerCase()}`,
      detail: `Assign each one to the ${terms.services.toLowerCase()} they handle at a branch.`,
      href: `${base}/providers`,
      action: `Open ${terms.providers}`,
    },
    {
      done: false,
      title: 'Create your first queue',
      detail:
        'Set its token prefix and opening hours, then open it from Live Queue.',
      href: `${base}/queue-settings`,
      action: 'Create a queue',
    },
  ];
  const next = steps.findIndex(({ done }) => !done);
  return (
    <section className="card" aria-labelledby="setup-title">
      <header className="card-header">
        <div>
          <h2 id="setup-title">Get ready to open your first queue</h2>
          <p>Three steps, in this order.</p>
        </div>
      </header>
      <ol className="card-body stack">
        {steps.map((step, index) => (
          <li key={step.title} className="row wrap">
            {step.done ? (
              <CircleCheck
                aria-hidden="true"
                style={{ color: 'var(--success)' }}
              />
            ) : (
              <Circle aria-hidden="true" />
            )}
            <div className="grow">
              <strong>
                {step.title}
                {step.done && <span className="sr-only"> (done)</span>}
              </strong>
              <p className="small muted">{step.detail}</p>
            </div>
            <Link
              className={index === next ? 'btn btn-primary' : 'btn'}
              href={step.href}
            >
              {step.action}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
