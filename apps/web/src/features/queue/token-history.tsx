'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Page, QueueSummary, TokenSearchResult } from '@qms/types';
import { History, Search } from 'lucide-react';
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
import { api } from '@/lib/api';
import { serviceDateLabel, type Terms } from '@/lib/presentation';
import {
  accessLost,
  canOperateQueue,
  queueApi,
  useQueueHistory,
  useQueueSession,
} from './queue-data';
import { useBranchQueues } from '@/features/auth/branch-scope';
import {
  LiveTokenBadge,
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
  const [search, setSearch] = useState({ q: '', from: '', to: '' });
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
          <TokenSearchForm value={search} onChange={setSearch} />
          {search.q.trim().length >= 2 ? (
            <TokenSearchResults
              key={JSON.stringify(search)}
              organizationId={id}
              search={search}
              terms={terms}
            />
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
                  <QueueHistory
                    key={selected.id}
                    queue={selected}
                    terms={terms}
                  />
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
        <HistoryTokens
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

// The doctor filter lists only the doctors of this session's queue.
function HistoryTokens(props: Parameters<typeof SessionTokens>[0]) {
  const snapshot = useQueueSession(
    props.session.organizationId,
    props.session.id,
  );
  return (
    <SessionTokens
      {...props}
      providerOptions={snapshot.data?.eligibleProviders}
    />
  );
}

type Search = { q: string; from: string; to: string };

function TokenSearchForm({
  value,
  onChange,
}: {
  value: Search;
  onChange: (value: Search) => void;
}) {
  return (
    <form
      className="card card-body toolbar"
      role="search"
      onSubmit={(event) => event.preventDefault()}
    >
      <label className="field grow">
        <span>Find a token</span>
        <input
          className="input"
          type="search"
          placeholder="Name, phone or token number"
          value={value.q}
          onChange={(event) => onChange({ ...value, q: event.target.value })}
        />
      </label>
      <label className="field">
        <span>From</span>
        <input
          className="input"
          type="date"
          value={value.from}
          max={value.to || undefined}
          onChange={(event) => onChange({ ...value, from: event.target.value })}
        />
      </label>
      <label className="field">
        <span>To</span>
        <input
          className="input"
          type="date"
          value={value.to}
          min={value.from || undefined}
          onChange={(event) => onChange({ ...value, to: event.target.value })}
        />
      </label>
    </form>
  );
}

function TokenSearchResults({
  organizationId,
  search,
  terms,
}: {
  organizationId: string;
  search: Search;
  terms: Terms;
}) {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<TokenSearchResult>();
  const params = new URLSearchParams({
    q: search.q.trim(),
    page: String(page),
  });
  if (search.from) params.set('from', search.from);
  if (search.to) params.set('to', search.to);
  const results = useQuery({
    queryKey: ['data', 'queues', organizationId, 'search', params.toString()],
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      api<Page<TokenSearchResult>>(
        `${queueApi(organizationId)}/tokens/search?${params}`,
        { signal },
      ),
  });
  if (results.isPending) return <LoadingState label="Searching…" />;
  if (!results.data)
    return (
      <ErrorState error={results.error} retry={() => void results.refetch()} />
    );
  return (
    <section className="card" aria-label="Search results">
      <header className="card-header">
        <h2>
          {results.data.total} {results.data.total === 1 ? 'token' : 'tokens'}{' '}
          found
        </h2>
      </header>
      {results.data.items.length ? (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Token</th>
                <th scope="col">{terms.customer}</th>
                <th scope="col">Queue</th>
                <th scope="col">Day</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {results.data.items.map((token) => (
                <tr key={token.id}>
                  <td>
                    <button
                      type="button"
                      className="text-link strong"
                      onClick={() => setOpen(token)}
                    >
                      {token.displayLabel}
                    </button>
                  </td>
                  <td>
                    {token.customerName}
                    {token.maskedPhone && (
                      <span className="small muted">
                        {' '}
                        · {token.maskedPhone}
                      </span>
                    )}
                  </td>
                  <td>
                    {token.queueName}
                    <span className="small muted"> · {token.branchName}</span>
                  </td>
                  <td>{serviceDateLabel(token.session.serviceDate)}</td>
                  <td>
                    <LiveTokenBadge status={token.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Search}
          title="No tokens match"
          description="Check the spelling, try part of the phone number, or widen the dates."
        />
      )}
      <QueuePager
        page={page}
        total={results.data.total}
        limit={results.data.limit}
        onPage={setPage}
      />
      {open && (
        <TokenDrawer
          key={open.id}
          session={open.session}
          terms={terms}
          tokenId={open.id}
          onClose={() => setOpen(undefined)}
        />
      )}
    </section>
  );
}
