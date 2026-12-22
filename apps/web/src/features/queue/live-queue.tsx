'use client';

import type {
  QueueCallNextResult,
  QueueSession,
  QueueSessionAction,
  QueueSessionSnapshot,
  QueueSummary,
  QueueToken,
  QueueTokenAction,
} from '@qms/types';
import {
  CircleCheck,
  CirclePause,
  CirclePlay,
  Coffee,
  ListOrdered,
  Megaphone,
  Play,
  Settings2,
  Square,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { Kpi } from '@/components/kit';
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
import {
  canManage,
  isPastServiceDay,
  openingLabel,
  serviceDateLabel,
  type Terms,
} from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import {
  accessLost,
  canOperateQueue,
  queueAcceptsIntake,
  queueApi,
  sessionApi,
  useQueueMutation,
  useQueueProviders,
  useQueueSession,
} from './queue-data';
import { useBranchQueues } from '@/features/auth/branch-scope';
import {
  LiveTokenBadge,
  QueueAccessDenied,
  QueuePicker,
  QueueStale,
  queueTime,
} from './queue-ui';
import { SessionTokens } from './session-tokens';
import { TokenDrawer } from './token-drawer';
import { WalkInDrawer } from './walk-in-drawer';
import {
  closedDayToday,
  OnlineBookingNotice,
  OnlineBookingSwitch,
  OpenOnClosedDay,
} from './online-booking';

export function LiveQueueScreen({ initialQueue }: { initialQueue?: string }) {
  const { membership, terms } = useWorkspace();
  const { id: organizationId } = membership.organization;
  const [picked, setPicked] = useState(initialQueue);
  const allowed = canOperateQueue(membership.role);
  const queues = useBranchQueues(allowed ? organizationId : undefined);
  const base = `/dashboard/${organizationId}`;
  const manager = canManage(membership.role);
  if (!allowed) return <QueueAccessDenied base={base} />;
  const items = queues.data ?? [];
  const selected =
    items.find(({ id }) => id === picked) ??
    items.find(({ activeSession }) => activeSession) ??
    items.find(queueAcceptsIntake) ??
    items[0];

  return (
    <>
      <PageHeading
        title="Live Queue"
        action={
          manager && (
            <Link
              className="btn"
              href={`${base}/queue-settings${selected ? `?queue=${selected.id}` : ''}`}
            >
              <Settings2 aria-hidden="true" /> Queue settings
            </Link>
          )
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
                <div className="small muted">
                  {terms.service} · {selected.service.name}
                </div>
                <Link
                  className="btn"
                  href={`${base}/tokens?queue=${selected.id}`}
                >
                  Token history
                </Link>
              </div>
              {selected.activeSession ? (
                <ActiveDesk
                  key={selected.activeSession.id}
                  queue={selected}
                  sessionId={selected.activeSession.id}
                  terms={terms}
                  staleQueue={queues.isError}
                />
              ) : (
                <ClosedDesk
                  key={selected.id}
                  queue={selected}
                  staleQueue={queues.isError}
                />
              )}
            </>
          ) : (
            <section className="card">
              <EmptyState
                icon={ListOrdered}
                title="No queues yet"
                description={
                  manager
                    ? 'Create a queue for an active branch offering.'
                    : 'Ask an owner or administrator to set up a queue for this organization.'
                }
                action={
                  manager && (
                    <Link
                      className="btn btn-primary"
                      href={`${base}/queue-settings`}
                    >
                      Create a queue
                    </Link>
                  )
                }
              />
            </section>
          )}
        </>
      )}
    </>
  );
}

function ClosedDesk({
  queue,
  staleQueue,
}: {
  queue: QueueSummary;
  staleQueue: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const opening = useQueueMutation(
    queue.organizationId,
    (onlineBooking?: boolean) =>
      api<QueueSession>(
        `${queueApi(queue.organizationId)}/queues/${queue.id}/sessions`,
        {
          method: 'POST',
          body: onlineBooking === undefined ? {} : { onlineBooking },
        },
      ),
  );
  const accepts = queueAcceptsIntake(queue);
  const closedDay = closedDayToday(queue);
  return (
    <section className="card">
      {opening.isError && (
        <div className="card-body">
          <ErrorNotice error={opening.error} />
        </div>
      )}
      <EmptyState
        icon={CirclePlay}
        title={accepts ? 'No open session' : 'Queue unavailable'}
        description={
          !accepts
            ? 'The queue and its branch offering must be active to open a session.'
            : closedDay
              ? `Today is marked closed${closedDay.note ? ` (${closedDay.note})` : ''}. You can still open the queue for today.`
              : queue.autoSchedule
                ? queue.opensAt
                  ? `Opens automatically ${openingLabel(queue.opensAt, queue.branch.timezone)}. You can also open it now.`
                  : 'No opening hours in the next two weeks. Open it now, or add hours in Queue settings.'
                : `Open the next session at ${queue.branch.name} to start issuing walk-in tokens.`
        }
        action={
          accepts && (
            <button
              type="button"
              className="btn btn-primary btn-large"
              disabled={opening.isPending || staleQueue}
              onClick={() =>
                closedDay ? setConfirming(true) : opening.mutate(undefined)
              }
            >
              <CirclePlay aria-hidden="true" />{' '}
              {opening.isPending ? 'Opening…' : 'Open queue'}
            </button>
          )
        }
      />
      {confirming && (
        <OpenOnClosedDay
          queue={queue}
          pending={opening.isPending}
          onOpen={(onlineBooking) =>
            opening.mutate(onlineBooking, {
              onSettled: () => setConfirming(false),
            })
          }
          onClose={() => setConfirming(false)}
        />
      )}
    </section>
  );
}

type DeskAction =
  | { type: 'session'; action: QueueSessionAction }
  | { type: 'call'; providerId: string; revision: number }
  | { type: 'token'; tokenId: string; action: QueueTokenAction };

function ActiveDesk({
  queue,
  sessionId,
  terms,
  staleQueue,
}: {
  queue: QueueSummary;
  sessionId: string;
  terms: Terms;
  staleQueue: boolean;
}) {
  const [selectedProvider, setSelectedProvider] = useState('');
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [tokenId, setTokenId] = useState<string>();
  const [closing, setClosing] = useState(false);
  const toast = useToast();
  const query = useQueueSession(queue.organizationId, sessionId);
  const providerList = useQueueProviders(queue.organizationId);
  const base = sessionApi(queue.organizationId, sessionId);
  const mutation = useQueueMutation(
    queue.organizationId,
    async (input: DeskAction) => {
      if (input.type === 'session') {
        await api(`${base}/actions`, {
          method: 'POST',
          body: { action: input.action },
        });
      } else if (input.type === 'token') {
        const token = await api<QueueToken>(
          `${base}/tokens/${input.tokenId}/actions`,
          { method: 'POST', body: { action: input.action } },
        );
        if (input.action === 'RECALL')
          toast(`${token.displayLabel} called again`);
      } else {
        const { token } = await api<QueueCallNextResult>(`${base}/call-next`, {
          method: 'POST',
          body: { providerId: input.providerId, revision: input.revision },
        });
        toast(
          token
            ? `${token.displayLabel} called`
            : `No eligible ${terms.customers.toLowerCase()} waiting`,
        );
      }
    },
  );
  if (query.isPending) return <LoadingState label="Loading queue session…" />;
  if (accessLost(query.error) || !query.data)
    return (
      <ErrorState error={query.error} retry={() => void query.refetch()} />
    );
  const session = query.data;
  const busy = mutation.isPending || query.isError;
  const intake = session.status === 'OPEN' && queueAcceptsIntake(queue);
  const issued = Object.values(session.counts).reduce(
    (total, count) => total + count,
    0,
  );
  const full = session.maxTokens !== null && issued >= session.maxTokens;
  const unresolved =
    session.counts.WAITING +
    session.counts.CALLED +
    session.counts.IN_SERVICE +
    session.counts.SKIPPED;
  const eligible = new Set(session.eligibleProviders.map(({ id }) => id));
  const providers = [...session.eligibleProviders];
  for (const { providerId } of session.currentTokens) {
    if (providerId && !eligible.has(providerId))
      providers.push({
        id: providerId,
        displayName:
          providerList.data?.find(({ id }) => id === providerId)?.displayName ??
          `Assigned ${terms.provider.toLowerCase()}`,
      });
  }
  const selection = providers.some(({ id }) => id === selectedProvider)
    ? selectedProvider
    : '';

  return (
    <div className="stack">
      <QueueStale error={query.error} retry={() => void query.refetch()} />
      {mutation.error && <ErrorNotice error={mutation.error} />}
      <section className="card card-body queue-session-summary">
        <div className="grow stack-small">
          <div className="row wrap">
            <h2>Session {session.ordinal}</h2>
            <SessionBadge
              status={
                session.status === 'OPEN'
                  ? 'open'
                  : session.status === 'PAUSED'
                    ? 'paused'
                    : 'closed'
              }
            />
          </div>
          <p className="small muted">
            {queue.branch.name} · {serviceDateLabel(session.serviceDate)} ·
            Opened at {queueTime(session.openedAt, session.timezone)}
            {session.scheduledEnd && (
              <>
                {' '}
                · Scheduled to close at{' '}
                {queueTime(session.scheduledEnd, session.timezone)}
              </>
            )}
          </p>
          {queue.allowPublicBooking && session.status !== 'CLOSED' && (
            <div className="row wrap small">
              <OnlineBookingSwitch
                queue={queue}
                sessionId={session.id}
                enabled={session.onlineBooking}
                paused={session.status === 'PAUSED'}
              />
              {queue.onlineBookingQuota !== null && (
                <span className="muted">
                  {queue.activeSession?.onlineTokens ?? 0} of{' '}
                  {queue.onlineBookingQuota} online slots taken
                </span>
              )}
            </div>
          )}
        </div>
        {session.status !== 'CLOSED' && (
          <div className="row wrap queue-action-row">
            <button
              type="button"
              className="btn"
              disabled={busy}
              title={
                session.status === 'PAUSED'
                  ? undefined
                  : 'Stops walk-ins, calling and online booking until you resume. To stop only online booking, use the Online booking switch.'
              }
              onClick={() =>
                mutation.mutate({
                  type: 'session',
                  action: session.status === 'PAUSED' ? 'RESUME' : 'PAUSE',
                })
              }
            >
              {session.status === 'PAUSED' ? (
                <Play aria-hidden="true" />
              ) : (
                <CirclePause aria-hidden="true" />
              )}
              {session.status === 'PAUSED' ? 'Resume queue' : 'Pause queue'}
            </button>
            <button
              type="button"
              className="btn btn-danger-outline"
              disabled={busy}
              onClick={() => setClosing(true)}
            >
              <Square aria-hidden="true" />{' '}
              {unresolved ? 'End day' : 'Close session'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || staleQueue || !intake || full}
              onClick={() => setWalkInOpen(true)}
            >
              <UserPlus aria-hidden="true" /> Add walk-in
            </button>
          </div>
        )}
        {session.status !== 'CLOSED' &&
          isPastServiceDay(session.serviceDate, session.timezone) && (
            <div className="alert alert-warning" role="status">
              This session is from {serviceDateLabel(session.serviceDate)}.
              Online booking stays closed until you close it and open today’s
              session.
            </div>
          )}
      </section>
      {session.status !== 'CLOSED' && (
        <OnlineBookingNotice queue={queue} session={session} />
      )}
      {session.status === 'PAUSED' && (
        <div className="alert alert-warning" role="status">
          <CirclePause aria-hidden="true" />
          <div>
            <strong>Queue paused</strong>
            <p>
              Walk-ins, calling and online booking are stopped. Resume the queue
              to carry on. You can finish visits already called.
            </p>
          </div>
        </div>
      )}
      {full && session.status !== 'CLOSED' && (
        <div className="alert alert-warning" role="status">
          <strong>Session capacity reached</strong>
          <p>
            {issued} of {session.maxTokens} tokens issued.
          </p>
        </div>
      )}
      {!queueAcceptsIntake(queue) && (
        <div className="alert alert-warning" role="status">
          <strong>New intake is unavailable</strong>
          <p>Resolve outstanding tokens and close the session.</p>
        </div>
      )}
      <div className="grid-3 queue-stats" aria-label="Session totals">
        <Kpi label="Waiting" value={session.counts.WAITING} />
        <Kpi
          label="Serving"
          value={session.counts.CALLED + session.counts.IN_SERVICE}
        />
        <Kpi label="Completed" value={session.counts.COMPLETED} />
      </div>
      {providers.length > 1 && (
        <label className="field queue-provider-filter">
          <span>Serving view</span>
          <select
            className="input"
            value={selection}
            onChange={(event) => setSelectedProvider(event.target.value)}
          >
            <option value="">All {terms.providers.toLowerCase()}</option>
            {providers.map(({ id, displayName }) => (
              <option value={id} key={id}>
                {displayName}
              </option>
            ))}
          </select>
        </label>
      )}
      {providers.length === 0 && session.status !== 'CLOSED' && (
        <section className="card">
          <EmptyState
            icon={Coffee}
            title={`No eligible ${terms.providers.toLowerCase()}`}
            description={`Assign an active ${terms.provider.toLowerCase()} to this branch and ${terms.service.toLowerCase()} before calling a token.`}
          />
        </section>
      )}
      <div className="queue-serving-grid">
        {providers
          .filter(({ id }) => !selection || id === selection)
          .map(({ id, displayName }) => (
            <ServingCard
              key={id}
              name={displayName}
              session={session}
              current={session.currentTokens.find(
                ({ providerId }) => providerId === id,
              )}
              elsewhere={session.busyElsewhere.find(
                ({ providerId }) => providerId === id,
              )}
              callDisabled={
                busy ||
                staleQueue ||
                !eligible.has(id) ||
                !intake ||
                !session.counts.WAITING
              }
              actionDisabled={busy}
              onCall={() =>
                mutation.mutate({
                  type: 'call',
                  providerId: id,
                  revision: session.revision,
                })
              }
              onAction={(tokenId, action) =>
                mutation.mutate({ type: 'token', tokenId, action })
              }
              onOpen={setTokenId}
            />
          ))}
      </div>
      <SessionTokens
        session={session}
        terms={terms}
        onToken={setTokenId}
        onAction={(tokenId, action) =>
          mutation.mutate({ type: 'token', tokenId, action })
        }
        actionDisabled={busy}
        providerOptions={providers}
      />
      {walkInOpen && (
        <WalkInDrawer
          session={session}
          service={queue.service.name}
          terms={terms}
          intakeAvailable={intake && !full && !staleQueue && !query.isError}
          onClose={() => setWalkInOpen(false)}
        />
      )}
      {tokenId && (
        <TokenDrawer
          session={session}
          tokenId={tokenId}
          terms={terms}
          eligibleProviders={session.eligibleProviders}
          onClose={() => setTokenId(undefined)}
        />
      )}
      {closing && (
        <ConfirmDialog
          title={unresolved ? 'End the day?' : 'Close this session?'}
          text={
            unresolved
              ? `${endDaySummary(session.counts, terms)} The session then closes, and staff can review it in history.`
              : 'Staff can review its tokens in history after it closes.'
          }
          confirm={unresolved ? 'End day' : 'Close session'}
          danger
          onClose={() => setClosing(false)}
          onConfirm={() =>
            mutation.mutate({
              type: 'session',
              action: unresolved ? 'END_DAY' : 'CLOSE',
            })
          }
        />
      )}
    </div>
  );
}

// Mirrors the API's end-of-day rules so staff know what will happen first.
function endDaySummary(counts: QueueSessionSnapshot['counts'], terms: Terms) {
  const customers = (
    counts.WAITING === 1 ? terms.customer : terms.customers
  ).toLowerCase();
  const parts = [
    [counts.WAITING, `waiting ${customers} will be cancelled`],
    [
      counts.CALLED + counts.SKIPPED,
      'called or skipped will be marked no-show',
    ],
    [counts.IN_SERVICE, 'in service will be marked completed'],
  ] as const;
  const text = parts
    .filter(([count]) => count > 0)
    .map(([count, outcome]) => `${count} ${outcome}`);
  const list =
    text.length > 1
      ? `${text.slice(0, -1).join(', ')} and ${text.at(-1)}`
      : (text[0] ?? '');
  return `${list.charAt(0).toUpperCase()}${list.slice(1)}.`;
}

function ServingCard({
  name,
  session,
  current,
  elsewhere,
  callDisabled,
  actionDisabled,
  onCall,
  onAction,
  onOpen,
}: {
  name: string;
  session: QueueSessionSnapshot;
  current?: QueueSessionSnapshot['currentTokens'][number];
  elsewhere?: QueueSessionSnapshot['busyElsewhere'][number];
  callDisabled: boolean;
  actionDisabled: boolean;
  onCall: () => void;
  onAction: (id: string, action: QueueTokenAction) => void;
  onOpen: (id: string) => void;
}) {
  return (
    <section className="card" aria-label={`Serving at ${name}`}>
      <header className="card-header">
        <div>
          <h2>Now serving</h2>
          <p>{name}</p>
        </div>
        {current && <LiveTokenBadge status={current.status} />}
      </header>
      <div className="card-body stack-small queue-serving-body">
        {current ? (
          <>
            <button
              type="button"
              className="queue-token-link"
              onClick={() => onOpen(current.id)}
            >
              <span className="token-no md">{current.displayLabel}</span>
              <span className="sr-only"> details</span>
            </button>
            <strong>{current.customerName}</strong>
            <div className="row wrap">
              <CheckInBadge checkedIn={!!current.checkedInAt} />
              {current.startedAt && (
                <span className="small muted">
                  Started at {queueTime(current.startedAt, session.timezone)}
                </span>
              )}
            </div>
          </>
        ) : elsewhere ? (
          <p className="muted">
            {elsewhere.queueName
              ? `With ${elsewhere.displayLabel} in ${elsewhere.queueName} at ${elsewhere.branchName}.`
              : 'Serving at another branch.'}{' '}
            Call next is available once that visit ends.
          </p>
        ) : (
          <p className="muted">No one is being served.</p>
        )}
      </div>
      <footer className="card-footer queue-action-row">
        <button
          type="button"
          className={current ? 'btn btn-large' : 'btn btn-primary btn-large'}
          disabled={callDisabled || !!current || !!elsewhere}
          onClick={onCall}
        >
          <Megaphone aria-hidden="true" /> Call next
        </button>
        {current?.status === 'CALLED' && (
          <button
            type="button"
            className="btn btn-primary btn-large"
            disabled={actionDisabled}
            onClick={() => onAction(current.id, 'START')}
          >
            <Play aria-hidden="true" /> Start service
          </button>
        )}
        {current?.status === 'IN_SERVICE' && (
          <button
            type="button"
            className="btn btn-primary btn-large"
            disabled={actionDisabled}
            onClick={() => onAction(current.id, 'COMPLETE')}
          >
            <CircleCheck aria-hidden="true" /> Complete
          </button>
        )}
      </footer>
    </section>
  );
}
