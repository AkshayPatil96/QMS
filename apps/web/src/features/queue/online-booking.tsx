'use client';

import type { QueueSession, QueueSummary } from '@qms/types';
import { onlineBookingMessageMax } from '@qms/validation';
import { CirclePlay } from 'lucide-react';
import { useId, useState } from 'react';
import { Dialog } from '@/components/dialog';
import { ErrorNotice } from '@/components/ui';
import { api } from '@/lib/api';
import { dayLabel } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import { sessionApi, useQueueMutation } from './queue-data';

/** Today's special day with no hours, if the queue has one. */
export function closedDayToday(queue: QueueSummary) {
  return queue.specialDays.find(
    (day) =>
      !day.slots.length &&
      dayLabel(day.date, queue.branch.timezone) === 'Today',
  );
}

/** Turns online booking on or off for the open session; walk-ins continue. */
export function OnlineBookingSwitch({
  queue,
  sessionId,
  enabled,
  paused = false,
}: {
  queue: QueueSummary;
  sessionId: string;
  enabled: boolean;
  /** A paused queue takes no bookings whatever the switch says. */
  paused?: boolean;
}) {
  const field = useId();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const change = useQueueMutation(
    queue.organizationId,
    (body: { enabled: boolean; message?: string }) =>
      api<QueueSession>(
        `${sessionApi(queue.organizationId, sessionId)}/online-booking`,
        { method: 'POST', body },
      ),
  );
  const set = (on: boolean, message?: string) =>
    change.mutate(
      { enabled: on, message },
      {
        onSuccess: () => {
          toast(on ? 'Online booking turned on' : 'Online booking turned off');
          setAsking(false);
        },
      },
    );
  return (
    <>
      <label className="switch">
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          disabled={change.isPending}
          onChange={(event) => {
            change.reset();
            if (event.target.checked) set(true);
            else setAsking(true);
          }}
        />{' '}
        Online booking {enabled ? 'on' : 'off'}
        {paused && enabled && (
          <span className="muted"> (paused with the queue)</span>
        )}
      </label>
      {change.error && !asking && <ErrorNotice error={change.error} />}
      {asking && (
        <Dialog
          title="Turn off online booking?"
          description="Walk-ins continue. The booking page shows that online booking is paused until you turn it back on."
          onClose={() => setAsking(false)}
        >
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              const value = new FormData(event.currentTarget).get('message');
              set(false, typeof value === 'string' ? value.trim() : undefined);
            }}
          >
            <div className="field">
              <label htmlFor={field}>Message for customers (optional)</label>
              <input
                className="input"
                id={field}
                name="message"
                maxLength={onlineBookingMessageMax}
                placeholder="Doctor running late, walk-ins only"
              />
            </div>
            {change.error && <ErrorNotice error={change.error} />}
            <div className="form-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setAsking(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={change.isPending}
              >
                {change.isPending ? 'Turning off…' : 'Turn off online booking'}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}

/** What staff see on the live queue while online booking isn't taking bookings. */
export function OnlineBookingNotice({
  queue,
  session,
}: {
  queue: QueueSummary;
  session: Pick<QueueSession, 'onlineBooking' | 'onlineBookingMessage'>;
}) {
  if (!queue.allowPublicBooking) return null;
  const closed = closedDayToday(queue);
  const quota = queue.onlineBookingQuota;
  const taken = queue.activeSession?.onlineTokens ?? 0;
  if (!session.onlineBooking)
    return (
      <div className="alert alert-info" role="status">
        <div>
          <strong>
            {closed
              ? `Today is marked closed${closed.note ? ` (${closed.note})` : ''}. Walk-ins only.`
              : 'Online booking is off. Walk-ins continue.'}
          </strong>
          <p>
            {session.onlineBookingMessage
              ? `Customers see: “${session.onlineBookingMessage}”.`
              : 'The booking page asks customers to check back later.'}{' '}
            Use the Online booking switch to turn it back on.
          </p>
        </div>
      </div>
    );
  if (quota !== null && taken >= quota)
    return (
      <div className="alert alert-info" role="status">
        <div>
          <strong>Online slots are full. Walk-ins continue.</strong>
          <p>
            {taken} of {quota} online bookings taken this session. Raise the
            limit in Queue settings to take more.
          </p>
        </div>
      </div>
    );
  return null;
}

/** Confirms opening on a day marked closed, and whether to take online bookings. */
export function OpenOnClosedDay({
  queue,
  pending,
  onOpen,
  onClose,
}: {
  queue: QueueSummary;
  pending: boolean;
  onOpen: (onlineBooking: boolean) => void;
  onClose: () => void;
}) {
  const field = useId();
  const [online, setOnline] = useState(false);
  const note = closedDayToday(queue)?.note;
  return (
    <Dialog
      title={`Today is marked closed${note ? `: ${note}` : ''}`}
      description="Opening the queue overrides the special day for today only."
      onClose={onClose}
    >
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          onOpen(online);
        }}
      >
        {queue.allowPublicBooking && (
          <fieldset className="stack-small">
            <legend className="sr-only">Who can join</legend>
            <label className="choice">
              <input
                type="radio"
                name={`${field}-mode`}
                checked={!online}
                onChange={() => setOnline(false)}
              />
              <span>
                <strong>Walk-ins only</strong>
                <small className="muted">
                  Staff add tokens at the reception. Online booking stays off.
                </small>
              </span>
            </label>
            <label className="choice">
              <input
                type="radio"
                name={`${field}-mode`}
                checked={online}
                onChange={() => setOnline(true)}
              />
              <span>
                <strong>Walk-ins and online booking</strong>
                <small className="muted">
                  The booking page opens as on a normal day.
                </small>
              </span>
            </label>
          </fieldset>
        )}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            <CirclePlay aria-hidden="true" />{' '}
            {pending ? 'Opening…' : 'Open queue'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
