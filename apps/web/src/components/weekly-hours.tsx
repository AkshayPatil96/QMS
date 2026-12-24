'use client';

import type { OpeningSlot, WeeklyHours } from '@qms/types';
import { openingSlotsPerDay, weeklyHoursSchema } from '@qms/validation';
import { Copy, Plus, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { mondayFirst, weekdayNames } from '@/lib/presentation';

export const closedWeek: WeeklyHours = [[], [], [], [], [], [], []];

export const newSlot = (slots: OpeningSlot[]): OpeningSlot =>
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

export function SlotList({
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

export type HoursSource = { label: string; hours: WeeklyHours };

/** Weekly hours as a form value: JSON, or empty when no day has hours. */
export function HoursInput({
  value,
  onChange,
  labelledBy,
  describedBy,
  error,
  copyFrom = [],
}: {
  value: string;
  onChange: (value: string) => void;
  labelledBy: string;
  describedBy?: string;
  error?: string;
  copyFrom?: HoursSource[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The form can't focus this field itself, and Save may be a scroll away.
  useEffect(() => {
    if (error) ref.current?.focus();
  }, [error]);
  const change = (hours: WeeklyHours) =>
    onChange(hours.some((slots) => slots.length) ? JSON.stringify(hours) : '');
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className="stack-small"
      role="group"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
    >
      {copyFrom.length > 0 && (
        <select
          className="input"
          aria-label="Copy hours from"
          value=""
          onChange={(event) => {
            const source = copyFrom[Number(event.target.value)];
            if (source) change(source.hours);
          }}
        >
          <option value="">Copy hours from…</option>
          {copyFrom.map(({ label }, index) => (
            <option key={label} value={index}>
              {label}
            </option>
          ))}
        </select>
      )}
      <WeeklyHoursEditor
        value={value ? (JSON.parse(value) as WeeklyHours) : closedWeek}
        onChange={change}
      />
    </div>
  );
}
