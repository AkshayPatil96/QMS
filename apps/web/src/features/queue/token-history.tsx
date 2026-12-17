'use client';

import type { QueueSummary } from '@qms/types';
import { History } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeading,
} from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import { SessionBadge } from '@/features/sample/badges';
import { serviceDateLabel, type Terms } from '@/lib/presentation';
import { accessLost, canOperateQueue, useQueueHistory } from './queue-data';
import { useBranchQueues } from '@/features/auth/branch-scope';
import {
  QueueAccessDenied,
  QueuePager,
  QueuePicker,
  QueueStale,
} from './queue-ui';
import { SessionTokens } from './session-tokens';
import { TokenDrawer } from './token-drawer';

export function TokenHistoryScreen({
  initialQueue,
}: {
  initialQueue?: string;
}) {
  const { membership, terms } = useWorkspace();
  const { id } = membership.organization;
  const allowed = canOperateQueue(membership.role);
  const queues = useBranchQueues(allowed ? id : undefined);
  const [picked, setPicked] = useState(initialQueue);
  const base = `/dashboard/${id}`;
  if (!allowed) return <QueueAccessDenied base={base} />;
  const items = queues.data ?? [];
  const selected =
    items.find((queue) => queue.id === picked) ??
    items.find((queue) => queue.activeSession) ??
    items[0];
  return (
    <>
      <PageHeading
        title="Token history"
        action={
          <Link
            className="btn"
            href={`${base}/queue${selected ? `?queue=${selected.id}` : ''}`}
          >
            Live Queue
          </Link>
        }
      />
      {queues.isPending ? (
        <LoadingState label="Loading queues…" />
      ) : accessLost(queues.error) || !queues.data ? (
        <ErrorState error={queues.error} retry={() => void queues.refetch()} />
      ) : (
        <>
          <QueueStale
            error={queues.error}
            retry={() => void queues.refetch()}
          />
          {selected ? (
            <>
              <div className="card card-body queue-picker-row">
                <QueuePicker
                  queues={items}
                  selected={selected}
                  onChange={setPicked}
                />
              </div>
              <QueueHistory key={selected.id} queue={selected} terms={terms} />
            </>
          ) : (
            <section className="card">
              <EmptyState
                icon={History}
                title="No token history yet"
                description="Sessions and tokens appear here after a queue opens."
              />
            </section>
          )}
        </>
      )}
    </>
  );
}

function QueueHistory({ queue, terms }: { queue: QueueSummary; terms: Terms }) {
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<string>();
  const [tokenId, setTokenId] = useState<string>();
  const sessions = useQueueHistory(queue.organizationId, queue.id, page);
  if (sessions.isPending) return <LoadingState label="Loading sessions…" />;
  if (accessLost(sessions.error) || !sessions.data)
    return (
      <ErrorState
        error={sessions.error}
        retry={() => void sessions.refetch()}
      />
    );
  const session =
    sessions.data.items.find(({ id }) => id === chosen) ??
    sessions.data.items[0];
  return (
    <>
      <QueueStale
        error={sessions.error}
        retry={() => void sessions.refetch()}
      />
      <section className="card">
        <header className="card-header">
          <h2>Sessions</h2>
          {session && (
            <SessionBadge
              status={
                session.status === 'OPEN'
                  ? 'open'
                  : session.status === 'PAUSED'
                    ? 'paused'
                    : 'closed'
              }
            />
          )}
        </header>
        {session ? (
          <div className="card-body">
            <label className="field queue-picker">
              <span>Session</span>
              <select
                className="input"
                value={session.id}
                onChange={(event) => {
                  setChosen(event.target.value);
                  setTokenId(undefined);
                }}
              >
                {sessions.data.items.map(
                  ({ id, serviceDate, ordinal, status }) => (
                    <option key={id} value={id}>
                      {serviceDateLabel(serviceDate)} · Session {ordinal} ·{' '}
                      {status.toLowerCase()}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
        ) : (
          <EmptyState icon={History} title="No sessions yet" />
        )}
        <QueuePager
          page={page}
          total={sessions.data.total}
          limit={sessions.data.limit}
          onPage={(value) => {
            setPage(value);
            setChosen(undefined);
            setTokenId(undefined);
          }}
        />
      </section>
      {session && (
        <SessionTokens
          key={session.id}
          session={session}
          terms={terms}
          onToken={setTokenId}
        />
      )}
      {session && tokenId && (
        <TokenDrawer
          key={tokenId}
          session={session}
          terms={terms}
          tokenId={tokenId}
          onClose={() => setTokenId(undefined)}
        />
      )}
    </>
  );
}
