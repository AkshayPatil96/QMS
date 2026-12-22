'use client';

import { useQuery } from '@tanstack/react-query';
import type {
  MyQueue,
  MyQueueSession,
  QueueCallNextResult,
  QueueToken,
} from '@qms/types';
import {
  CircleCheck,
  CircleSlash,
  ListOrdered,
  Megaphone,
  Play,
  SkipForward,
  UserRound,
} from 'lucide-react';
import {
  EmptyState,
  ErrorNotice,
  ErrorState,
  LoadingState,
  PageHeading,
} from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import { CheckInBadge, SessionBadge } from '@/features/sample/badges';
import { api } from '@/lib/api';
import type { Terms } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import { accessLost, queueApi, useQueueMutation } from './queue-data';
import { LiveTokenBadge, QueueStale } from './queue-ui';

const myQueueKey = (organizationId: string) =>
  ['data', 'queues', organizationId, 'mine'] as const;

type MyAction =
  | { type: 'call'; sessionId: string; revision: number }
  | {
      type: 'token';
      sessionId: string;
      token: QueueToken;
      action: 'RECALL' | 'START' | 'COMPLETE' | 'SKIP' | 'NO_SHOW';
    };

export function MyQueueScreen() {
  const { membership, terms } = useWorkspace();
  const organizationId = membership.organization.id;
  const toast = useToast();
  const query = useQuery({
    queryKey: myQueueKey(organizationId),
    staleTime: 0,
    refetchInterval: 5_000,
    refetchOnWindowFocus: 'always',
    queryFn: ({ signal }) =>
      api<MyQueue>(`${queueApi(organizationId)}/my-queue`, { signal }),
  });
  const base = `${queueApi(organizationId)}/my-queue/sessions`;
  const mutation = useQueueMutation(organizationId, async (input: MyAction) => {
    if (input.type === 'call') {
      const { token } = await api<QueueCallNextResult>(
        `${base}/${input.sessionId}/call-next`,
        { method: 'POST', body: { revision: input.revision } },
      );
      toast(
        token
          ? `${token.displayLabel} called`
          : `No ${terms.customers.toLowerCase()} waiting for you`,
      );
      return;
    }
    const { token, action } = input;
    await api(`${base}/${input.sessionId}/tokens/${token.id}/actions`, {
      method: 'POST',
      body:
        action === 'NO_SHOW' ? { action, reason: 'NO_RESPONSE' } : { action },
    });
    toast(
      {
        RECALL: `${token.displayLabel} called again`,
        START: `${token.displayLabel} started`,
        COMPLETE: `${token.displayLabel} completed`,
        SKIP: `${token.displayLabel} skipped`,
        NO_SHOW: `${token.displayLabel} marked no-show`,
      }[action],
    );
  });

  if (query.isPending) return <LoadingState label="Loading your queue…" />;
  if (accessLost(query.error) || !query.data)
    return (
      <ErrorState error={query.error} retry={() => void query.refetch()} />
    );
  const { provider, sessions, busyElsewhere } = query.data;
  if (!provider)
    return (
      <>
        <PageHeading title="My queue" />
        <section className="card">
          <EmptyState
            icon={UserRound}
            title={`Your account isn’t linked to a ${terms.provider.toLowerCase()} profile`}
            description={`Ask an owner or administrator to open ${terms.providers} and set “Linked staff account” to you.`}
          />
        </section>
      </>
    );
  const busy = mutation.isPending || query.isError;
  return (
    <>
      <PageHeading
        title="My queue"
        description={`${provider.displayName} · updates every few seconds`}
      />
      <QueueStale error={query.error} retry={() => void query.refetch()} />
      {mutation.error && <ErrorNotice error={mutation.error} />}
      {busyElsewhere && (
        <div className="alert alert-warning" role="status">
          You are serving {busyElsewhere.displayLabel} in{' '}
          {busyElsewhere.queueName}, a queue not shown here. Ask reception to
          complete it before you call the next {terms.customer.toLowerCase()}.
        </div>
      )}
      {sessions.length === 0 ? (
        <section className="card">
          <EmptyState
            icon={ListOrdered}
            title="No open queues for you right now"
            description={`Your queues appear here when reception opens a session for a ${terms.service.toLowerCase()} you are assigned to.`}
          />
        </section>
      ) : (
        <div className="stack">
          {sessions.map((session) => (
            <SessionCard
              key={session.id}
              session={session}
              terms={terms}
              busy={busy}
              blocked={!!busyElsewhere}
              act={(input) => mutation.mutate(input)}
            />
          ))}
        </div>
      )}
    </>
  );
}

function SessionCard({
  session,
  terms,
  busy,
  blocked,
  act,
}: {
  session: MyQueueSession;
  terms: Terms;
  busy: boolean;
  blocked: boolean;
  act: (input: MyAction) => void;
}) {
  const current = session.current;
  const tokenAct = (action: Extract<MyAction, { type: 'token' }>['action']) =>
    current &&
    act({ type: 'token', sessionId: session.id, token: current, action });
  return (
    <section className="card card-body stack">
      <div className="row wrap">
        <div className="grow">
          <h2>{session.queueName}</h2>
          <p className="small muted">
            {session.branchName} · {session.serviceName}
          </p>
        </div>
        <SessionBadge status={session.status === 'OPEN' ? 'open' : 'paused'} />
      </div>
      {current ? (
        <div className="card card-body stack-small" aria-live="polite">
          <div className="row wrap">
            <strong className="grow">
              {current.displayLabel} · {current.customerName}
            </strong>
            <LiveTokenBadge status={current.status} />
          </div>
          <div className="row wrap">
            {current.status === 'CALLED' ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-large"
                  disabled={busy}
                  onClick={() => tokenAct('START')}
                >
                  <Play aria-hidden="true" /> Start
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => tokenAct('RECALL')}
                >
                  <Megaphone aria-hidden="true" /> Call again
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => tokenAct('SKIP')}
                >
                  <SkipForward aria-hidden="true" /> Skip
                </button>
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  disabled={busy}
                  onClick={() => tokenAct('NO_SHOW')}
                >
                  <CircleSlash aria-hidden="true" /> No-show
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-large"
                disabled={busy}
                onClick={() => tokenAct('COMPLETE')}
              >
                <CircleCheck aria-hidden="true" /> Complete
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="row wrap">
          <button
            type="button"
            className="btn btn-primary btn-large"
            disabled={busy || blocked || session.status !== 'OPEN'}
            onClick={() =>
              act({
                type: 'call',
                sessionId: session.id,
                revision: session.revision,
              })
            }
          >
            <Megaphone aria-hidden="true" /> Call next
          </button>
          <span className="small muted">
            {session.status === 'PAUSED'
              ? 'Reception has paused this queue.'
              : `${session.waiting} waiting for you`}
          </span>
        </div>
      )}
      <div className="stack-small">
        <h3 className="small muted">Up next</h3>
        {session.upNext.length ? (
          <ol className="stack-small">
            {session.upNext.map((token) => (
              <li key={token.id} className="row wrap small">
                <strong>{token.displayLabel}</strong>
                <span className="grow">{token.customerName}</span>
                {session.requiresCheckIn && (
                  <CheckInBadge checkedIn={!!token.checkedInAt} />
                )}
                {token.providerId && (
                  <span className="badge badge-neutral">For you</span>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="small muted">
            No {terms.customers.toLowerCase()} waiting.
          </p>
        )}
        {session.waiting > session.upNext.length && (
          <p className="small muted">
            and {session.waiting - session.upNext.length} more
          </p>
        )}
      </div>
    </section>
  );
}
