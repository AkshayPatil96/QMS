'use client';

import { CirclePlay, ListOrdered, Users } from 'lucide-react';
import Link from 'next/link';
import { Kpi } from '@/components/kit';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeading,
} from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import { SessionBadge } from '@/features/sample/badges';
import { canManage, showPreviews } from '@/lib/presentation';
import { accessLost, canOperateQueue } from './queue-data';
import { useBranchQueues } from '@/features/auth/branch-scope';
import { QueueStale } from './queue-ui';

export function BusinessOverview() {
  const { membership, terms } = useWorkspace();
  const { id, name } = membership.organization;
  const base = `/dashboard/${id}`;
  const allowed = canOperateQueue(membership.role);
  const manager = canManage(membership.role);
  const queues = useBranchQueues(allowed ? id : undefined);
  if (!allowed)
    return (
      <>
        <PageHeading title={`Welcome to QMS, ${name}`} />
        <section className="card">
          <EmptyState
            title={`${terms.provider} workspace`}
            description={
              showPreviews
                ? `Explore the sample workspace for ${terms.providers.toLowerCase()}.`
                : `Reception calls your ${terms.customers.toLowerCase()} from the live queue. Your own queue screen is coming soon.`
            }
            action={
              showPreviews && (
                <Link className="btn" href={`${base}/workspace`}>
                  View workspace preview
                </Link>
              )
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
