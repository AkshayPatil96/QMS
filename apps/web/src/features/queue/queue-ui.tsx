'use client';

import {
  CircleAlert,
  CircleCheck,
  MapPinCheck,
  Megaphone,
  Play,
  SkipForward,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type {
  QueueToken,
  QueueSummary,
  QueueTokenAction,
  QueueTokenStatus,
} from '@qms/types';
import { EmptyState } from '@/components/ui';
import { TokenBadge } from '@/features/sample/badges';
import { errorMessage } from '@/lib/api';

// Actions that need no reason or provider choice, shared by the token drawer
// and the quick buttons on each token row.
export function tokenQuickActions(
  token?: Pick<QueueToken, 'status' | 'checkedInAt'>,
): [QueueTokenAction, string, LucideIcon][] {
  switch (token?.status) {
    case 'WAITING':
      return token.checkedInAt ? [] : [['CHECK_IN', 'Check in', MapPinCheck]];
    case 'CALLED':
      return [
        ['START', 'Start service', Play],
        ['RECALL', 'Recall', Megaphone],
        ['SKIP', 'Skip', SkipForward],
      ];
    case 'IN_SERVICE':
      return [['COMPLETE', 'Complete', CircleCheck]];
    case 'SKIPPED':
      return [['REQUEUE', 'Return to queue', Undo2]];
    default:
      return [];
  }
}

export function QueuePicker({
  queues,
  selected,
  onChange,
}: {
  queues: QueueSummary[];
  selected: QueueSummary;
  onChange: (id: string) => void;
}) {
  return (
    <label className="field queue-picker">
      <span>Queue</span>
      <select
        className="input"
        value={selected.id}
        onChange={(event) => onChange(event.target.value)}
      >
        {queues.map((queue) => (
          <option value={queue.id} key={queue.id}>
            {queue.name} · {queue.branch.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function QueueAccessDenied({ base }: { base: string }) {
  return (
    <section className="card">
      <EmptyState
        title="Queue access is restricted"
        description="An owner, administrator, or receptionist can use this workspace."
        action={
          <Link className="btn" href={base}>
            Back to overview
          </Link>
        }
      />
    </section>
  );
}

export function QueueStale({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  if (!error) return null;
  return (
    <div className="alert alert-warning queue-alert" role="status">
      <CircleAlert aria-hidden="true" />
      <div className="grow">
        <strong>Showing the last available data</strong>
        <p>{errorMessage(error)}</p>
      </div>
      <button className="btn" type="button" onClick={retry}>
        Refresh queue data
      </button>
    </div>
  );
}

export function LiveTokenBadge({ status }: { status: QueueTokenStatus }) {
  return (
    <TokenBadge status={status.toLowerCase() as Lowercase<QueueTokenStatus>} />
  );
}

export function queueTime(instant: string, timeZone: string) {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(new Date(instant));
}

export function QueuePager({
  page,
  total,
  limit,
  onPage,
}: {
  page: number;
  total: number;
  limit: number;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages === 1 && page === 1) return null;
  return (
    <footer className="card-footer queue-pager">
      <span className="small muted grow">
        Page {page} of {pages}
      </span>
      <button
        type="button"
        className="btn"
        disabled={page === 1}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </button>
      <button
        type="button"
        className="btn"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </footer>
  );
}
