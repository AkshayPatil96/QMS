'use client';

import { useQuery } from '@tanstack/react-query';
import type {
  OpeningSlot,
  SpecialDayNotice,
  QueueSpecialDay,
  QueueSummary,
  WeeklyHours,
} from '@qms/types';
import {
  openingSlotsPerDay,
  specialDaySchema,
  weeklyHoursSchema,
} from '@qms/validation';
import { CalendarX, Copy, Plus, Trash2, X } from 'lucide-react';
import {
  useEffect,
  useId,
  useState,
  type FormEvent,
  type RefObject,
} from 'react';
import { ErrorNotice, LoadingState } from '@/components/ui';
import { api } from '@/lib/api';
import {
  dayLabel,
  mondayFirst,
  serviceDateLabel,
  slotsLabel,
  weekdayNames,
} from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import { queueApi, useQueueMutation } from './queue-data';

/** Upcoming special days, folded away so they don't lengthen the page. */
export function SpecialDayNotices({
  days,
  timeZone,
  label = 'Special days',
}: {
  days: SpecialDayNotice[];
  timeZone: string;
  label?: string;
}) {
  if (!days.length) return null;
  return (
    <details className="special-day-notices">
      <summary>
        {label} ({days.length})
      </summary>
      <ul className="special-days">
        {days.map((day) => (
          <li key={day.date}>
            <span className="strong">{dayLabel(day.date, timeZone)}</span>{' '}
            {slotsLabel(day.slots)}
            {day.note && <span className="muted"> · {day.note}</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

export const closedWeek: WeeklyHours = [[], [], [], [], [], [], []];

const newSlot = (slots: OpeningSlot[]): OpeningSlot =>
  slots.length
    ? { open: '17:00', close: '20:00' }
    : { open: '09:00', close: '13:00' };

/** The first problem with the hours, named by weekday, or undefined. */
export function weeklyHoursError(hours: WeeklyHours) {
  const result = weeklyHoursSchema.safeParse(hours);
  if (result.success)
    return hours.some((slots) => slots.length)
      ? undefined
      : 'Add hours to at least one day';
  const [issue] = result.error.issues;
  const day = weekdayNames[Number(issue?.path[0])];
  return `${day ? `${day}: ` : ''}${issue?.message ?? 'Check the hours'}`;
}

function SlotList({
  label,
  slots,
  onChange,
}: {
  label: string;
  slots: OpeningSlot[];
  onChange: (slots: OpeningSlot[]) => void;
}) {
  const update = (index: number, change: Partial<OpeningSlot>) =>
    onChange(
      slots.map((slot, at) => (at === index ? { ...slot, ...change } : slot)),
    );
  return (
    <div className="hours-slots">
      {!slots.length && <span className="small muted">Closed</span>}
      {slots.map((slot, index) => (
        <div className="hours-slot" key={index}>
          <input
            type="time"
            className="input"
            aria-label={`${label}, slot ${index + 1} opens`}
            value={slot.open}
            onChange={(event) => update(index, { open: event.target.value })}
          />
          <span aria-hidden="true">–</span>
          <input
            type="time"
            className="input"
            aria-label={`${label}, slot ${index + 1} closes`}
            value={slot.close}
            onChange={(event) => update(index, { close: event.target.value })}
          />
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            aria-label={`Remove ${label} slot ${index + 1}`}
            onClick={() => onChange(slots.filter((_, at) => at !== index))}
          >
            <X aria-hidden="true" />
          </button>
        </div>
      ))}
      {slots.length < openingSlotsPerDay && (
        <button
          type="button"
          className="btn btn-sm btn-ghost hours-add"
          onClick={() => onChange([...slots, newSlot(slots)])}
        >
          <Plus aria-hidden="true" /> Add hours
          <span className="sr-only"> on {label}</span>
        </button>
      )}
    </div>
  );
}

export function WeeklyHoursEditor({
  value,
  onChange,
}: {
  value: WeeklyHours;
  onChange: (hours: WeeklyHours) => void;
}) {
  const monday = value[1] ?? [];
  return (
    <div className="stack-small">
      <div className="hours-grid" role="group" aria-label="Weekly hours">
        {mondayFirst.map((day) => (
          <div className="hours-row" key={day}>
            <span className="strong small hours-day">{weekdayNames[day]}</span>
            <SlotList
              label={weekdayNames[day] ?? ''}
              slots={value[day] ?? []}
              onChange={(slots) =>
                onChange(value.map((day_, at) => (at === day ? slots : day_)))
              }
            />
          </div>
        ))}
      </div>
      <button
        type="button"
        className="btn btn-sm"
        onClick={() =>
          onChange(value.map((slots, day) => (day === 0 ? slots : monday)))
        }
      >
        <Copy aria-hidden="true" /> Use Monday’s hours Tuesday to Saturday
      </button>
    </div>
  );
}

const today = (timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());

/** Saves a special day the user started but has not added yet. */
export type SpecialDayDraft = () => Promise<boolean>;

export function SpecialDays({
  organizationId,
  queue,
  draftRef,
}: {
  organizationId: string;
  queue: QueueSummary;
  /** Lets Save queue also save an open special day form. */
  draftRef: RefObject<SpecialDayDraft | null>;
}) {
  const field = useId();
  const toast = useToast();
  const url = `${queueApi(organizationId)}/queues/${queue.id}/special-days`;
  const days = useQuery({
    queryKey: ['data', 'queues', organizationId, 'special-days', queue.id],
    queryFn: ({ signal }) => api<QueueSpecialDay[]>(url, { signal }),
  });
  const first = today(queue.branch.timezone);
  const [from, setFrom] = useState(first);
  const [to, setTo] = useState(first);
  const [closed, setClosed] = useState(true);
  const [slots, setSlots] = useState<OpeningSlot[]>([newSlot([])]);
  const [note, setNote] = useState('');
  const [applyToBranch, setApplyToBranch] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string>();
  const save = useQueueMutation(organizationId, (body: object) =>
    api<QueueSpecialDay[]>(url, { method: 'POST', body }),
  );
  const remove = useQueueMutation(organizationId, (id: string) =>
    api(`${url}/${id}`, { method: 'DELETE' }),
  );
  const saveDraft = async () => {
    const body = {
      from,
      to: to < from ? from : to,
      slots: closed ? [] : slots,
      note: note.trim() || undefined,
      applyToBranch,
    };
    const result = specialDaySchema.safeParse(body);
    setError(result.success ? undefined : result.error.issues[0]?.message);
    if (!result.success) return false;
    try {
      await save.mutateAsync(body);
    } catch {
      return false; // shown by the ErrorNotice below
    }
    toast(
      closed && from <= first && first <= body.to && queue.activeSession
        ? 'Closed day saved. The open session continues for walk-ins; online booking is now off.'
        : closed
          ? 'Closed days saved'
          : 'Special hours saved',
    );
    setNote('');
    setApplyToBranch(false);
    setAdding(false);
    return true;
  };
  useEffect(() => {
    draftRef.current = adding ? saveDraft : null;
    return () => {
      draftRef.current = null;
    };
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void saveDraft();
  };
  return (
    <section className="stack-small" aria-labelledby={`${field}-title`}>
      <h3 id={`${field}-title`}>Special days</h3>
      <p className="small muted">
        Holidays, leave or different hours on a date. They replace the weekly
        hours for those days.
      </p>
      {!adding ? (
        <div>
          <button
            className="btn"
            type="button"
            onClick={() => {
              setFrom(first);
              setTo(first);
              setAdding(true);
            }}
          >
            <Plus aria-hidden="true" /> Add special day
          </button>
        </div>
      ) : (
        <form
          className="stack-small special-day-form"
          noValidate
          onSubmit={submit}
        >
          <fieldset disabled={save.isPending} className="stack-small">
            <div className="row wrap special-day-dates">
              <label className="field">
                <span>From</span>
                <input
                  type="date"
                  className="input"
                  min={first}
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                />
              </label>
              <label className="field">
                <span>To</span>
                <input
                  type="date"
                  className="input"
                  min={from}
                  value={to < from ? from : to}
                  onChange={(event) => setTo(event.target.value)}
                />
              </label>
            </div>
            <div className="row wrap" role="radiogroup" aria-label="Hours">
              <label className="row">
                <input
                  type="radio"
                  name={`${field}-mode`}
                  checked={closed}
                  onChange={() => setClosed(true)}
                />
                Closed
              </label>
              <label className="row">
                <input
                  type="radio"
                  name={`${field}-mode`}
                  checked={!closed}
                  onChange={() => setClosed(false)}
                />
                Different hours
              </label>
            </div>
            {!closed && (
              <SlotList label="Special day" slots={slots} onChange={setSlots} />
            )}
            <label className="field">
              <span>Note for customers (optional)</span>
              <input
                className="input"
                maxLength={120}
                placeholder="Doctor on leave"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <label className="switch">
              <input
                type="checkbox"
                role="switch"
                checked={applyToBranch}
                onChange={(event) => setApplyToBranch(event.target.checked)}
              />{' '}
              Apply to every queue with opening hours at {queue.branch.name}
            </label>
          </fieldset>
          {error && <p className="small field-error">{error}</p>}
          {save.error && <ErrorNotice error={save.error} />}
          <div className="row wrap">
            <button className="btn" type="submit" disabled={save.isPending}>
              <CalendarX aria-hidden="true" />
              {save.isPending ? 'Saving…' : 'Save special day'}
            </button>
            <button
              className="btn btn-ghost"
              type="button"
              disabled={save.isPending}
              onClick={() => {
                setAdding(false);
                setError(undefined);
                save.reset();
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {remove.error && <ErrorNotice error={remove.error} />}
      {days.isPending ? (
        <LoadingState label="Loading special days…" />
      ) : days.error ? (
        <ErrorNotice error={days.error} />
      ) : days.data.length ? (
        <ul className="special-days">
          {days.data.map((day) => (
            <li key={day.id} className="row">
              <div className="grow">
                <span className="strong small">
                  {serviceDateLabel(day.date)}
                </span>{' '}
                <span className="small">{slotsLabel(day.slots)}</span>
                {day.note && <span className="small muted"> · {day.note}</span>}
              </div>
              <button
                type="button"
                className="btn btn-icon btn-ghost"
                aria-label={`Remove special day ${serviceDateLabel(day.date)}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(day.id)}
              >
                <Trash2 aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small muted">No special days coming up.</p>
      )}
    </section>
  );
}

export function CopySchedule({
  organizationId,
  queue,
  queues,
}: {
  organizationId: string;
  queue: QueueSummary;
  queues: QueueSummary[];
}) {
  const field = useId();
  const toast = useToast();
  const siblings = queues.filter(
    ({ id, branchId }) => branchId === queue.branchId && id !== queue.id,
  );
  const [chosen, setChosen] = useState<string[]>([]);
  const copy = useQueueMutation(organizationId, (queueIds: string[]) =>
    api<{ updated: number }>(
      `${queueApi(organizationId)}/queues/${queue.id}/copy-schedule`,
      { method: 'POST', body: { queueIds } },
    ),
  );
  if (!siblings.length) return null;
  return (
    <section className="stack-small" aria-labelledby={`${field}-title`}>
      <h3 id={`${field}-title`}>Copy schedule</h3>
      <p className="small muted">
        Give other queues at {queue.branch.name} the same saved hours. They will
        also open and close automatically.
      </p>
      <fieldset disabled={copy.isPending} className="stack-small">
        <legend className="sr-only">Queues to copy to</legend>
        {siblings.map((sibling) => (
          <label className="row" key={sibling.id}>
            <input
              type="checkbox"
              checked={chosen.includes(sibling.id)}
              onChange={(event) =>
                setChosen((ids) =>
                  event.target.checked
                    ? [...ids, sibling.id]
                    : ids.filter((id) => id !== sibling.id),
                )
              }
            />
            {sibling.name}
          </label>
        ))}
      </fieldset>
      {copy.error && <ErrorNotice error={copy.error} />}
      <div>
        <button
          type="button"
          className="btn"
          disabled={!chosen.length || copy.isPending}
          // mutateAsync still resolves if the sheet re-renders away, so the
          // confirmation always shows.
          onClick={async () => {
            const { updated } = await copy.mutateAsync(chosen).catch(() => ({
              updated: -1, // shown by the ErrorNotice above
            }));
            if (updated < 0) return;
            toast(
              `Schedule copied to ${updated} queue${updated === 1 ? '' : 's'}`,
            );
            setChosen([]);
          }}
        >
          <Copy aria-hidden="true" />
          {copy.isPending ? 'Copying…' : 'Copy schedule'}
        </button>
      </div>
    </section>
  );
}
