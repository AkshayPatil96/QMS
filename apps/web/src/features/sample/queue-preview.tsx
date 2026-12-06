'use client';

import {
  ArrowRightLeft,
  ArrowUp,
  CircleCheck,
  CircleX,
  Coffee,
  MapPin,
  Megaphone,
  Play,
  Repeat,
  SkipForward,
  Ticket,
} from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { ConfirmDialog, Dialog } from '@/components/dialog';
import { Est, Timeline } from '@/components/kit';
import { EmptyState } from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import {
  CheckInBadge,
  NotificationBadge,
  SourceLabel,
  TokenBadge,
} from '@/features/sample/badges';
import type { Token } from '@/features/sample/data';
import {
  clock,
  elapsed,
  eta,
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

// Interactive actions for the provider workspace preview.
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
