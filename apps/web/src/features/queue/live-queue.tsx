'use client';

import {
  ArrowRightLeft,
  ArrowUp,
  Check,
  CircleCheck,
  CirclePause,
  CirclePlay,
  CircleSlash,
  CircleX,
  Coffee,
  Columns3,
  Copy,
  Ellipsis,
  MapPin,
  MapPinCheck,
  Megaphone,
  MessageCircle,
  MessageCircleOff,
  PanelRightOpen,
  Pause,
  Play,
  Printer,
  Repeat,
  Search,
  SearchX,
  Settings2,
  SkipForward,
  Square,
  Ticket,
  Undo2,
  UserPlus,
  UserX,
} from 'lucide-react';
import Link from 'next/link';
import {
  useEffect,
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { ConfirmDialog, Dialog } from '@/components/dialog';
import { Est, Kpi, SampleBadge, Timeline } from '@/components/kit';
import { Avatar, EmptyState } from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import {
  CheckInBadge,
  NotificationBadge,
  SessionBadge,
  SourceLabel,
  TokenBadge,
} from '@/features/sample/badges';
import type { Token, TokenStatus } from '@/features/sample/data';
import {
  clock,
  elapsed,
  eta,
  ordered,
  useNow,
  useSampleQueue,
  type SampleQueue,
} from '@/features/sample/queue-store';
import { useToast } from '@/providers/query-provider';

export function useTenantQueue() {
  const { membership, terms } = useWorkspace();
  const queue = useSampleQueue(
    membership.organization.id,
    membership.organization.businessCategory,
  );
  return { queue, terms, base: `/dashboard/${membership.organization.id}` };
}

type Confirm = {
  title: string;
  text: string;
  confirm: string;
  danger?: boolean;
  reason?: string;
  onConfirm: (reason: string) => void;
};

// Shared queue actions used by the live queue, overview and provider workspace.
export function useQueueActions(queue: SampleQueue) {
  const toast = useToast();
  const [confirm, setConfirm] = useState<Confirm>();
  const set = (no: string, change: Partial<Token>) =>
    queue.update((s) => ({
      ...s,
      tokens: s.tokens.map((t) => (t.no === no ? { ...t, ...change } : t)),
    }));
  const finishCurrent = (providerId: string) => {
    const current = queue.serving(providerId);
    if (!current) return;
    set(
      current.no,
      current.status === 'in_service'
        ? { status: 'completed', doneAt: clock() }
        : { status: 'skipped' },
    );
  };
  const roomOf = (token: Token) => queue.providerOf(token)?.room ?? 'the desk';
  const actions = {
    next(providerId = 'all') {
      if (queue.session !== 'open')
        return toast('Open or resume the queue first.');
      const next = queue.waitingFor(providerId)[0];
      const current = queue.serving(providerId);
      if (current) finishCurrent(current.providerId);
      if (!next) return toast('No one is waiting.');
      set(next.no, { status: 'called', calledAt: clock() });
      toast(
        `${next.no} called to ${roomOf(next)}. Shown on TV and sent on WhatsApp.`,
      );
    },
    call(token: Token) {
      finishCurrent(token.providerId);
      set(token.no, { status: 'called', calledAt: clock() });
      toast(`${token.no} called.`);
    },
    start(token: Token) {
      set(token.no, {
        status: 'in_service',
        startAt: clock(),
        startedMs: Date.now(),
        checkedIn: true,
      });
      toast(`Service started for ${token.no}.`);
    },
    complete(token: Token) {
      set(token.no, { status: 'completed', doneAt: clock() });
      toast(`${token.no} completed.`);
    },
    skip(token: Token) {
      set(token.no, { status: 'skipped' });
      toast(`${token.no} skipped. Move it back from the Skipped tab.`);
    },
    recall(token: Token) {
      toast(`${token.no} called again on the TV and WhatsApp.`);
    },
    checkIn(token: Token) {
      set(token.no, { checkedIn: true });
      toast(`${token.no} checked in.`);
    },
    requeue(token: Token) {
      set(token.no, { status: 'waiting' });
      toast(`${token.no} is back in the queue.`);
    },
    priority(token: Token) {
      setConfirm({
        title: `Give ${token.no} priority?`,
        text: `${token.name} moves to the front of the waiting list. Others’ estimates update.`,
        confirm: 'Set priority',
        reason: 'Reason',
        onConfirm: (reason) => {
          set(token.no, { priority: reason || 'Priority' });
          toast(`${token.no} moved to the front.`);
        },
      });
    },
    noShow(token: Token) {
      setConfirm({
        title: `Mark ${token.no} as no-show?`,
        text: `${token.name} leaves the queue. They can book again.`,
        confirm: 'Mark no-show',
        danger: true,
        onConfirm: () => {
          set(token.no, { status: 'no_show' });
          toast(`${token.no} marked no-show.`);
        },
      });
    },
    cancel(token: Token) {
      setConfirm({
        title: `Cancel token ${token.no}?`,
        text: `${token.name} gets a WhatsApp message that their token was cancelled. This can’t be undone.`,
        confirm: 'Cancel token',
        danger: true,
        reason: 'Reason',
        onConfirm: (reason) => {
          set(token.no, { status: 'cancelled', reason });
          toast(`${token.no} cancelled.`);
        },
      });
    },
    transfer(token: Token, providerId: string) {
      set(token.no, { providerId });
      const provider = queue.providers.find((p) => p.id === providerId);
      toast(`${token.no} transferred to ${provider?.name}.`);
    },
    session(next: 'open' | 'paused' | 'closed', waitingLabel: string) {
      if (next !== 'closed') {
        queue.update((s) => ({ ...s, session: next }));
        return toast(
          next === 'paused'
            ? 'Queue paused. Waiting people were notified.'
            : 'Queue open. People can join now.',
        );
      }
      setConfirm({
        title: 'Close the session?',
        text: `${queue.waitingFor().length} ${waitingLabel} are still waiting. They’ll be told the queue has closed and their tokens will expire.`,
        confirm: 'Close queue',
        danger: true,
        onConfirm: () => {
          queue.update((s) => ({ ...s, session: 'closed' }));
          toast('Queue closed.');
        },
      });
    },
  };
  const dialog = confirm && (
    <ConfirmDialog {...confirm} onClose={() => setConfirm(undefined)} />
  );
  return { actions, dialog };
}

export type QueueActions = ReturnType<typeof useQueueActions>['actions'];

export function ServingPanel({
  queue,
  actions,
  providerId = 'all',
  onOpen,
}: {
  queue: SampleQueue;
  actions: QueueActions;
  providerId?: string;
  onOpen: (token: Token) => void;
}) {
  const { terms } = useWorkspace();
  const now = useNow();
  const current = queue.serving(providerId);
  const next = queue.waitingFor(providerId)[0];
  if (!current)
    return (
      <section className="card">
        <header className="card-header">
          <h2>Now serving</h2>
        </header>
        <EmptyState
          icon={Coffee}
          title="No one is being served"
          description={
            next
              ? `Next up is ${next.no}, ${next.name}.`
              : 'The queue is empty.'
          }
          action={
            next && (
              <button
                type="button"
                className="btn btn-primary btn-xl"
                onClick={() => actions.next(providerId)}
              >
                <Megaphone />
                Call next
              </button>
            )
          }
        />
      </section>
    );
  const provider = queue.providerOf(current);
  return (
    <section className="card" aria-labelledby="now-serving">
      <header className="card-header">
        <h2 id="now-serving">Now serving</h2>
        <TokenBadge status={current.status} />
      </header>
      <div className="card-body grid-2" style={{ alignItems: 'center' }}>
        <button
          type="button"
          className="stack-small"
          style={{
            textAlign: 'left',
            background: 'none',
            border: 0,
            padding: 0,
            cursor: 'pointer',
            color: 'inherit',
          }}
          onClick={() => onOpen(current)}
        >
          <span className="token-no xl">{current.no}</span>
          <span>
            <span className="strong" style={{ fontSize: 16, display: 'block' }}>
              {current.name}
            </span>
            <span className="small muted">{current.phone}</span>
          </span>
        </button>
        <dl className="details detail-grid small">
          <div>
            <dt>{terms.service}</dt>
            <dd>{current.service}</dd>
          </div>
          <div>
            <dt>{terms.provider}</dt>
            <dd>{provider?.name}</dd>
          </div>
          <div>
            <dt>Started</dt>
            <dd className="num">{current.startAt ?? 'Not started'}</dd>
          </div>
          <div>
            <dt>Elapsed</dt>
            <dd className="elapsed" aria-live="off">
              {current.status === 'in_service' ? elapsed(current, now) : '—'}
            </dd>
          </div>
          <div className="field-full">
            <CheckInBadge checkedIn={current.checkedIn} />
          </div>
        </dl>
      </div>
      <footer className="card-footer">
        <button
          type="button"
          className="btn btn-primary btn-xl"
          onClick={() => actions.next(providerId)}
        >
          <Megaphone />
          Call next
          {next && (
            <span className="num" style={{ opacity: 0.8, fontWeight: 500 }}>
              {next.no}
            </span>
          )}
        </button>
        {current.status === 'called' ? (
          <button
            type="button"
            className="btn btn-xl"
            onClick={() => actions.start(current)}
          >
            <Play />
            Start service
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-xl"
            onClick={() => actions.complete(current)}
          >
            <CircleCheck />
            Complete
          </button>
        )}
        <button
          type="button"
          className="btn btn-large"
          onClick={() => actions.skip(current)}
        >
          <SkipForward />
          Skip
        </button>
        <button
          type="button"
          className="btn btn-large"
          onClick={() => actions.recall(current)}
        >
          <Repeat />
          Recall
        </button>
      </footer>
    </section>
  );
}

function MultiBoard({
  queue,
  actions,
  onOpen,
}: {
  queue: SampleQueue;
  actions: QueueActions;
  onOpen: (token: Token) => void;
}) {
  const now = useNow();
  return (
    <div className="grid-3">
      {queue.providers.map((p) => {
        const current = queue.serving(p.id);
        const up = queue.waitingFor(p.id);
        return (
          <section className="card" key={p.id}>
            <header className="card-header">
              <div className="cell-person">
                <Avatar name={p.name} />
                <span>
                  <h2 style={{ fontSize: 14 }}>{p.name}</h2>
                  <p>
                    {p.room} · {p.spec}
                  </p>
                </span>
              </div>
              {p.onBreak ? (
                <span className="badge badge-warning">
                  <Coffee />
                  Break
                </span>
              ) : (
                <span className="badge badge-success">
                  <CircleCheck />
                  Available
                </span>
              )}
            </header>
            <div className="card-body stack-small">
              <div className="row between">
                <span className="token-no md">{current?.no ?? '—'}</span>
                {current && <TokenBadge status={current.status} />}
              </div>
              <div className="small muted">
                {current
                  ? `${current.name}${current.status === 'in_service' ? ` · ${elapsed(current, now)}` : ''}`
                  : 'Not serving'}
              </div>
              <div className="xsmall muted">Next ({up.length} waiting)</div>
              {up.slice(0, 3).map((t) => (
                <button
                  key={t.no}
                  type="button"
                  className="btn btn-ghost btn-sm btn-block"
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => onOpen(t)}
                >
                  <strong className="num">{t.no}</strong>
                  <span
                    className="grow muted"
                    style={{
                      textAlign: 'left',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {t.name}
                  </span>
                  {t.checkedIn && <MapPinCheck aria-label="Checked in" />}
                </button>
              ))}
              {!up.length && (
                <span className="small muted">No one waiting</span>
              )}
            </div>
            <footer className="card-footer">
              <button
                type="button"
                className="btn btn-primary btn-large grow"
                disabled={p.onBreak || !up.length}
                onClick={() => actions.next(p.id)}
              >
                <Megaphone />
                Call next
              </button>
              {current && (
                <button
                  type="button"
                  className="btn btn-large btn-icon"
                  aria-label={
                    current.status === 'called'
                      ? 'Start service'
                      : 'Complete service'
                  }
                  onClick={() =>
                    current.status === 'called'
                      ? actions.start(current)
                      : actions.complete(current)
                  }
                >
                  {current.status === 'called' ? <Play /> : <Check />}
                </button>
              )}
            </footer>
          </section>
        );
      })}
    </div>
  );
}

const filters: [TokenStatus | 'all', string][] = [
  ['all', 'All'],
  ['waiting', 'Waiting'],
  ['called', 'Called'],
  ['in_service', 'In service'],
  ['skipped', 'Skipped'],
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled'],
  ['no_show', 'No-show'],
];

function RowActions({
  token,
  actions,
  onOpen,
  providerLabel,
}: {
  token: Token;
  actions: QueueActions;
  onOpen: (t: Token) => void;
  providerLabel: string;
}) {
  const more = ['waiting', 'called', 'skipped'].includes(token.status);
  return (
    <div
      className="row"
      style={{ justifyContent: 'flex-end', flexWrap: 'nowrap', gap: 4 }}
    >
      {token.status === 'waiting' && !token.checkedIn ? (
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => actions.checkIn(token)}
        >
          <MapPinCheck />
          Check in
        </button>
      ) : token.status === 'waiting' ? (
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => actions.call(token)}
        >
          <Megaphone />
          Call
        </button>
      ) : token.status === 'skipped' ? (
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => actions.requeue(token)}
        >
          <Undo2 />
          Back to queue
        </button>
      ) : null}
      {more && (
        <details className="menu">
          <summary
            className="btn btn-sm btn-ghost btn-icon"
            aria-label={`More actions for ${token.no}`}
          >
            <Ellipsis />
          </summary>
          <div
            className="menu-pop"
            onClick={(event) =>
              event.currentTarget.closest('details')?.removeAttribute('open')
            }
          >
            <button type="button" onClick={() => onOpen(token)}>
              <PanelRightOpen />
              View details
            </button>
            {token.status === 'waiting' && (
              <>
                <button type="button" onClick={() => actions.priority(token)}>
                  <ArrowUp />
                  Set priority…
                </button>
                <button type="button" onClick={() => onOpen(token)}>
                  <ArrowRightLeft />
                  Transfer to another {providerLabel.toLowerCase()}…
                </button>
              </>
            )}
            <hr />
            <button type="button" onClick={() => actions.noShow(token)}>
              <UserX />
              Mark no-show…
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => actions.cancel(token)}
            >
              <CircleX />
              Cancel token…
            </button>
          </div>
        </details>
      )}
    </div>
  );
}

function QueueTable({
  queue,
  actions,
  providerId,
  onOpen,
  onWalkIn,
}: {
  queue: SampleQueue;
  actions: QueueActions;
  providerId: string;
  onOpen: (token: Token) => void;
  onWalkIn: () => void;
}) {
  const { terms } = useWorkspace();
  const [filter, setFilter] = useState<TokenStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const scoped = queue.tokens.filter(
    (t) => providerId === 'all' || t.providerId === providerId,
  );
  const term = search.trim().toLowerCase();
  const digits = term.replace(/\D/g, '');
  const matching = scoped.filter(
    (t) =>
      (filter === 'all' || t.status === filter) &&
      (!term ||
        t.no.toLowerCase().includes(term) ||
        t.name.toLowerCase().includes(term) ||
        (!!digits && t.phone.replace(/\D/g, '').includes(digits))),
  );
  const active = matching.filter((t) =>
    ['waiting', 'called', 'in_service'].includes(t.status),
  );
  const done = matching
    .filter((t) => !active.includes(t))
    .sort((a, b) => b.n - a.n);
  const rows = [...ordered(active), ...done];
  return (
    <section className="card" aria-labelledby="queue-table">
      <header className="card-header" style={{ flexWrap: 'wrap' }}>
        <h2 id="queue-table">Queue</h2>
        <div className="toolbar">
          <div className="search">
            <Search aria-hidden="true" />
            <input
              className="input"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Token, name or phone"
              aria-label="Search tokens"
            />
          </div>
          <button type="button" className="btn btn-primary" onClick={onWalkIn}>
            <UserPlus />
            Add walk-in
            <kbd className="hide-sm" style={{ opacity: 0.7, fontSize: 11 }}>
              N
            </kbd>
          </button>
        </div>
      </header>
      <div
        className="tabs"
        role="tablist"
        aria-label="Filter by status"
        style={{ padding: '0 8px' }}
      >
        {filters.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            onClick={() => setFilter(key)}
          >
            {label}
            <span className="tab-count">
              {scoped.filter((t) => key === 'all' || t.status === key).length}
            </span>
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No tokens here"
          description="Try another filter or search."
        />
      ) : (
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Queue table"
        >
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col" className="hide-sm">
                  #
                </th>
                <th scope="col">Token</th>
                <th scope="col">{terms.customer}</th>
                <th scope="col" className="hide-sm">
                  {terms.service}
                </th>
                <th scope="col" className="hide-lg">
                  Source
                </th>
                <th scope="col" className="hide-sm">
                  Check-in
                </th>
                <th scope="col" className="hide-lg">
                  Est. wait
                </th>
                <th scope="col">Status</th>
                <th scope="col" className="table-action">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const position =
                  t.status === 'waiting' ? queue.position(t) : null;
                return (
                  <tr
                    key={t.no}
                    className="clickable"
                    onClick={(event) => {
                      if (
                        !(event.target as HTMLElement).closest(
                          'button,a,details',
                        )
                      )
                        onOpen(t);
                    }}
                  >
                    <td className="num muted hide-sm">{position ?? '—'}</td>
                    <td>
                      <span className="row" style={{ flexWrap: 'nowrap' }}>
                        <strong
                          className="num"
                          style={{ fontSize: 15, display: 'inline' }}
                        >
                          {t.no}
                        </strong>
                        {t.priority && (
                          <span
                            className="badge badge-warning"
                            title={`Priority: ${t.priority}`}
                          >
                            <ArrowUp />
                            Priority
                          </span>
                        )}
                      </span>
                    </td>
                    <td>
                      {t.name}
                      <small>{t.phone}</small>
                    </td>
                    <td className="hide-sm">
                      {t.service}
                      <small>{queue.providerOf(t)?.name}</small>
                    </td>
                    <td className="hide-lg">
                      <SourceLabel source={t.source} />
                    </td>
                    <td className="hide-sm">
                      <CheckInBadge checkedIn={t.checkedIn} />
                    </td>
                    <td className="num muted hide-lg">
                      {position ? eta(position) : '—'}
                    </td>
                    <td>
                      <TokenBadge status={t.status} />
                    </td>
                    <td className="table-action">
                      <RowActions
                        token={t}
                        actions={actions}
                        onOpen={onOpen}
                        providerLabel={terms.provider}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function WalkInDrawer({
  queue,
  actions,
  onClose,
}: {
  queue: SampleQueue;
  actions: QueueActions;
  onClose: () => void;
}) {
  const { terms } = useWorkspace();
  const id = useId();
  const [error, setError] = useState('');
  const [created, setCreated] = useState<{
    token: Token;
    called: boolean;
    whatsapp: boolean;
    phone: boolean;
  }>();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') ?? '').trim();
    const mobile = String(form.get('mobile') ?? '').replace(/\D/g, '');
    if (!name)
      return setError(`Enter the ${terms.customer.toLowerCase()}’s name.`);
    if (mobile && mobile.length !== 10)
      return setError('Enter a 10-digit mobile number, or leave it empty.');
    const provider =
      queue.providers.find((p) => p.id === form.get('provider')) ??
      queue.providers.find((p) => !p.onBreak) ??
      queue.providers[0];
    const n = Math.max(...queue.tokens.map((t) => t.n)) + 1;
    const token: Token = {
      no: `${queue.org.prefix}-${String(n).padStart(3, '0')}`,
      n,
      name,
      phone: mobile
        ? `+91 ${mobile.slice(0, 2)}•••••${mobile.slice(-3)}`
        : 'Not given',
      service: String(form.get('service')),
      providerId: provider.id,
      source: 'reception',
      checkedIn: form.get('here') === 'on',
      status: 'waiting',
      created: clock(),
      calledAt: null,
      startAt: null,
      doneAt: null,
      startedMs: null,
      priority: null,
      reason: null,
    };
    queue.update((s) => ({ ...s, tokens: [...s.tokens, token] }));
    const called =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute('name') ===
      'andcall';
    if (called) actions.call(token);
    setCreated({
      token,
      called,
      whatsapp: form.get('wa') === 'on',
      phone: !!mobile,
    });
  }
  if (created) {
    const position = queue.position(created.token);
    return (
      <Dialog drawer title="Token created" onClose={onClose}>
        <div className="stack">
          <div
            className="token-card"
            style={{ justifyItems: 'center', textAlign: 'center', padding: 24 }}
          >
            <span className="badge badge-success">
              <CircleCheck />
              {created.called ? 'Created and called' : 'Created'}
            </span>
            <span className="token-no xl">{created.token.no}</span>
            <strong>{created.token.name}</strong>
          </div>
          <div className="grid-2">
            <Kpi label="Position" value={created.called ? 'Now' : position} />
            <Kpi
              label="Estimated wait"
              value={created.called ? '—' : eta(position)}
              estimated
            />
          </div>
          {created.whatsapp && created.phone ? (
            <div className="alert alert-success">
              <MessageCircle />
              <div>
                <strong>WhatsApp confirmation queued</strong>
                <p>
                  Sending to {created.token.phone}. Delivery status appears in
                  Notifications.
                </p>
              </div>
            </div>
          ) : (
            <div className="alert">
              <MessageCircleOff />
              <div>
                <strong>No WhatsApp updates</strong>
                <p>
                  {created.phone ? 'Opted out.' : 'No mobile number given.'}{' '}
                  Share the tracking link or print the token.
                </p>
              </div>
            </div>
          )}
          <div className="grid-2">
            <CopyButton
              text={`${location.origin}/t/${created.token.no}`}
              label="Copy tracking link"
            />
            <button
              type="button"
              className="btn btn-large"
              onClick={() => window.print()}
            >
              <Printer />
              Print token
            </button>
          </div>
          <div className="form-actions">
            <button type="button" className="btn" onClick={onClose}>
              Done
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setCreated(undefined)}
            >
              <UserPlus />
              Add another
            </button>
          </div>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog
      drawer
      title="Add walk-in"
      description="Creates a token in the current session"
      onClose={onClose}
    >
      <form className="stack" noValidate onSubmit={submit}>
        <div className="field">
          <label htmlFor={`${id}-name`}>{terms.customer} name</label>
          <input
            className="input"
            id={`${id}-name`}
            name="name"
            autoComplete="off"
            placeholder="Full name"
            aria-invalid={error.includes('name') || undefined}
            autoFocus
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-mobile`}>Mobile number</label>
          <div className="input-group">
            <span className="addon">+91</span>
            <input
              className="input"
              id={`${id}-mobile`}
              name="mobile"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="98765 43210"
            />
          </div>
          <p className="field-hint">Used for WhatsApp updates only.</p>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor={`${id}-service`}>{terms.service}</label>
            <select className="input" id={`${id}-service`} name="service">
              {queue.org.services
                .filter((s) => s.active)
                .map((s) => (
                  <option key={s.name}>{s.name}</option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${id}-provider`}>{terms.provider}</label>
            <select className="input" id={`${id}-provider`} name="provider">
              <option value="">First available</option>
              {queue.providers
                .filter((p) => !p.onBreak)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor={`${id}-notes`}>Notes (optional)</label>
          <textarea
            className="input"
            id={`${id}-notes`}
            name="notes"
            rows={2}
            placeholder="Visible to staff only"
          />
        </div>
        <div className="stack-small">
          <label className="switch">
            <input type="checkbox" role="switch" name="wa" defaultChecked />
            Send WhatsApp updates
          </label>
          <label className="switch">
            <input type="checkbox" role="switch" name="here" defaultChecked />
            {terms.customer} is here now (check in)
          </label>
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn" name="andcall">
            <Megaphone />
            Generate and call
          </button>
          <button type="submit" className="btn btn-primary">
            <Ticket />
            Generate token
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className="btn btn-large"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast('Link copied.');
        } catch {
          toast(`Copy isn’t available here. Link: ${text}`);
        }
      }}
    >
      <Copy />
      {label}
    </button>
  );
}

export function TokenDrawer({
  queue,
  actions,
  token,
  onClose,
}: {
  queue: SampleQueue;
  actions: QueueActions;
  token: Token;
  onClose: () => void;
}) {
  const { terms } = useWorkspace();
  const transferId = useId();
  const live = queue.tokens.find((t) => t.no === token.no) ?? token;
  const position = live.status === 'waiting' ? queue.position(live) : null;
  const run = (fn: () => void) => () => fn();
  const buttons: [string, () => void, string][] =
    live.status === 'waiting'
      ? [
          ['Call now', run(() => actions.call(live)), 'btn-primary'],
          ...(!live.checkedIn
            ? [
                ['Check in', run(() => actions.checkIn(live)), ''] as [
                  string,
                  () => void,
                  string,
                ],
              ]
            : []),
          ['Set priority', run(() => actions.priority(live)), ''],
          [
            'Cancel token',
            run(() => actions.cancel(live)),
            'btn-danger-outline',
          ],
        ]
      : live.status === 'called'
        ? [
            ['Start service', run(() => actions.start(live)), 'btn-primary'],
            ['Recall', run(() => actions.recall(live)), ''],
            ['Skip', run(() => actions.skip(live)), ''],
            ['No-show', run(() => actions.noShow(live)), 'btn-danger-outline'],
          ]
        : live.status === 'in_service'
          ? [
              [
                'Complete service',
                run(() => actions.complete(live)),
                'btn-primary',
              ],
            ]
          : live.status === 'skipped'
            ? [
                [
                  'Back to queue',
                  run(() => actions.requeue(live)),
                  'btn-primary',
                ],
                ['Mark no-show', run(() => actions.noShow(live)), ''],
              ]
            : [];
  const rows: [string, ReactNode][] = [
    ['Branch', queue.org.branch],
    [terms.service, live.service],
    [terms.provider, queue.providerOf(live)?.name],
    ['Queue position', position ?? '—'],
    ['Created', live.created],
    ['Called', live.calledAt ?? '—'],
    ['Service started', live.startAt ?? '—'],
    ['Completed', live.doneAt ?? '—'],
    [
      'Estimated wait',
      position ? (
        <>
          {eta(position)} <Est />
        </>
      ) : (
        '—'
      ),
    ],
  ];
  return (
    <Dialog
      drawer
      title={`Token ${live.no}`}
      description={`${live.name} · ${live.phone}`}
      onClose={onClose}
    >
      <div className="stack">
        <div className="row">
          <TokenBadge status={live.status} />
          <CheckInBadge checkedIn={live.checkedIn} />
          <SourceLabel source={live.source} />
        </div>
        {live.priority && (
          <div className="alert alert-warning">
            <ArrowUp />
            <div>
              <strong>Priority</strong>
              <p>Reason: {live.priority}.</p>
            </div>
          </div>
        )}
        {live.reason && (
          <div className="alert alert-danger">
            <CircleX />
            <div>
              <strong>Cancelled</strong>
              <p>{live.reason}</p>
            </div>
          </div>
        )}
        <dl className="details detail-grid small">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {buttons.length > 0 && (
          <div className="row">
            {buttons.map(([label, fn, cls]) => (
              <button
                key={label}
                type="button"
                className={`btn ${cls}`}
                onClick={fn}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {live.status === 'waiting' && (
          <div className="field">
            <label htmlFor={transferId}>Transfer to</label>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <select className="input" id={transferId} defaultValue="">
                <option value="" disabled>
                  Choose a {terms.provider.toLowerCase()}
                </option>
                {queue.providers
                  .filter((p) => p.id !== live.providerId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {queue.waitingFor(p.id).length} waiting
                    </option>
                  ))}
              </select>
              <button
                type="button"
                className="btn"
                onClick={(event) => {
                  const select = event.currentTarget
                    .previousElementSibling as HTMLSelectElement;
                  if (select.value) actions.transfer(live, select.value);
                }}
              >
                <ArrowRightLeft />
                Transfer
              </button>
            </div>
          </div>
        )}
        <section className="stack-small">
          <h3>Activity</h3>
          <Timeline
            items={[
              {
                icon: Ticket,
                label: `Token created from ${live.source === 'reception' ? 'reception' : 'online booking'}`,
                time: live.created,
              },
              ...(live.checkedIn
                ? [{ icon: MapPin, label: 'Checked in' }]
                : []),
              ...(live.calledAt
                ? [{ icon: Megaphone, label: 'Called', time: live.calledAt }]
                : []),
              ...(live.startAt
                ? [{ icon: Play, label: 'Service started', time: live.startAt }]
                : []),
              ...(live.doneAt
                ? [{ icon: CircleCheck, label: 'Completed', time: live.doneAt }]
                : []),
            ]}
          />
        </section>
        <section className="stack-small">
          <h3>WhatsApp messages</h3>
          <div className="card table-scroll">
            <table className="data-table">
              <tbody>
                <tr>
                  <td>Token confirmation</td>
                  <td>
                    <NotificationBadge status="delivered" />
                  </td>
                  <td className="num muted">{live.created}</td>
                </tr>
                <tr>
                  <td>5 ahead</td>
                  <td>
                    <NotificationBadge status="read" />
                  </td>
                  <td className="num muted">09:51</td>
                </tr>
                {live.calledAt && (
                  <tr>
                    <td>Token called</td>
                    <td>
                      <NotificationBadge status="delivered" />
                    </td>
                    <td className="num muted">{live.calledAt}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </Dialog>
  );
}

export function LiveQueueScreen() {
  const { queue, terms, base } = useTenantQueue();
  const { actions, dialog } = useQueueActions(queue);
  const [providerId, setProviderId] = useState('all');
  const [view, setView] = useState<'single' | 'multi'>('single');
  const [walkIn, setWalkIn] = useState(false);
  const [open, setOpen] = useState<Token>();
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (
        event.key.toLowerCase() === 'n' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !target.closest('input,textarea,select,dialog')
      ) {
        event.preventDefault();
        setWalkIn(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const session = queue.session;
  const waiting = queue.waitingFor(providerId).length;
  return (
    <>
      <section className="card">
        <div className="card-body row" style={{ gap: 16 }}>
          <div className="grow" style={{ minWidth: 220 }}>
            <div className="row">
              <h1 style={{ fontSize: 20 }}>Morning session</h1>
              <SessionBadge status={session} />
              <SampleBadge />
            </div>
            <div className="small muted row" style={{ marginTop: 4 }}>
              <MapPin aria-hidden="true" />
              {queue.org.branch} · 09:00–13:00 · {waiting} waiting
            </div>
          </div>
          <select
            className="input"
            style={{ width: 'auto' }}
            value={providerId}
            onChange={(e) => setProviderId(e.target.value)}
            aria-label={`Filter by ${terms.provider.toLowerCase()}`}
          >
            <option value="all">All {terms.providers.toLowerCase()}</option>
            {queue.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="seg" role="group" aria-label="Layout">
            <button
              type="button"
              aria-pressed={view === 'single'}
              onClick={() => setView('single')}
            >
              <Square />
              Single
            </button>
            <button
              type="button"
              aria-pressed={view === 'multi'}
              onClick={() => setView('multi')}
            >
              <Columns3 />
              All {terms.providers.toLowerCase()}
            </button>
          </div>
          <div className="row">
            {session === 'closed' ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  actions.session('open', terms.customers.toLowerCase())
                }
              >
                <CirclePlay />
                Open queue
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    actions.session(
                      session === 'paused' ? 'open' : 'paused',
                      terms.customers.toLowerCase(),
                    )
                  }
                >
                  {session === 'paused' ? <Play /> : <Pause />}
                  {session === 'paused' ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  onClick={() =>
                    actions.session('closed', terms.customers.toLowerCase())
                  }
                >
                  <Square />
                  Close
                </button>
              </>
            )}
            <Link
              className="btn btn-icon"
              href={`${base}/queue-settings`}
              aria-label="Queue settings"
              title="Queue settings"
            >
              <Settings2 />
            </Link>
          </div>
        </div>
      </section>
      {session === 'closed' ? (
        <section className="card">
          <EmptyState
            icon={CircleSlash}
            title="The queue is closed"
            description="People can’t join and the TV shows “Closed”. Open the queue to start the session."
            action={
              <button
                type="button"
                className="btn btn-primary btn-large"
                onClick={() =>
                  actions.session('open', terms.customers.toLowerCase())
                }
              >
                <CirclePlay />
                Open queue
              </button>
            }
          />
        </section>
      ) : (
        <>
          {session === 'paused' && (
            <div className="alert alert-warning" role="status">
              <CirclePause />
              <div>
                <strong>Queue paused</strong>
                <p>
                  New online bookings are on hold. Waiting{' '}
                  {terms.customers.toLowerCase()} were sent a WhatsApp update.
                </p>
              </div>
            </div>
          )}
          {view === 'multi' ? (
            <MultiBoard queue={queue} actions={actions} onOpen={setOpen} />
          ) : (
            <ServingPanel
              queue={queue}
              actions={actions}
              providerId={providerId}
              onOpen={setOpen}
            />
          )}
          <QueueTable
            queue={queue}
            actions={actions}
            providerId={providerId}
            onOpen={setOpen}
            onWalkIn={() => setWalkIn(true)}
          />
        </>
      )}
      <div className="sticky-actions">
        <button
          type="button"
          className="btn btn-primary btn-large"
          onClick={() => actions.next(providerId)}
        >
          <Megaphone />
          Call next
        </button>
        <button
          type="button"
          className="btn btn-large"
          onClick={() => setWalkIn(true)}
        >
          <UserPlus />
          Walk-in
        </button>
      </div>
      {walkIn && (
        <WalkInDrawer
          queue={queue}
          actions={actions}
          onClose={() => setWalkIn(false)}
        />
      )}
      {open && (
        <TokenDrawer
          queue={queue}
          actions={actions}
          token={open}
          onClose={() => setOpen(undefined)}
        />
      )}
      {dialog}
    </>
  );
}
