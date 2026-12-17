import type { OpeningSlot } from '@qms/types';

export type Schedule = {
  timeZone: string;
  weeklyHours: OpeningSlot[][];
  /** Date (YYYY-MM-DD) to the slots that replace that day's weekly hours. */
  specialDays: Map<string, OpeningSlot[]>;
  /** Date (YYYY-MM-DD) to the special day's note for customers. */
  notes?: Map<string, string | null>;
};
export type SpecialDayNotice = {
  date: string;
  slots: OpeningSlot[];
  note: string | null;
};
export type Slot = { start: Date; end: Date };

const dayMs = 86_400_000;
const lookaheadDays = 14;

function wallClock(at: number, timeZone: string) {
  const parts: Record<string, number> = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(at)
      .map(({ type, value }) => [type, Number(value)]),
  );
  const part = (type: string) => parts[type] ?? 0;
  return Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
}

export function localDate(time: Date, timeZone: string) {
  return new Date(wallClock(time.getTime(), timeZone))
    .toISOString()
    .slice(0, 10);
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
}

// A wall-clock time in the zone as an instant; the second pass settles
// daylight-saving offsets.
export function zonedTime(date: string, time: string, timeZone: string) {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const seconds = (at: number) => Math.floor(at / 1000) * 1000;
  let instant = wall - (wallClock(wall, timeZone) - seconds(wall));
  instant = wall - (wallClock(instant, timeZone) - seconds(instant));
  return new Date(instant);
}

/** Special days from today through the next two weeks, earliest first. */
export function upcomingSpecialDays(
  now: Date,
  schedule: Schedule,
): SpecialDayNotice[] {
  const today = localDate(now, schedule.timeZone);
  const last = addDays(today, lookaheadDays - 1);
  return [...schedule.specialDays]
    .filter(([date]) => date >= today && date <= last)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, slots]) => ({
      date,
      slots,
      note: schedule.notes?.get(date) ?? null,
    }));
}

/** True when today is a special day with no hours. */
export function closedToday(now: Date, schedule: Schedule) {
  return (
    schedule.specialDays.get(localDate(now, schedule.timeZone))?.length === 0
  );
}

export function slotsOn(date: string, schedule: Schedule): Slot[] {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const slots =
    schedule.specialDays.get(date) ?? schedule.weeklyHours[weekday] ?? [];
  return [...slots]
    .sort((a, b) => a.open.localeCompare(b.open))
    .map(({ open, close }) => ({
      start: zonedTime(date, open, schedule.timeZone),
      end: zonedTime(date, close, schedule.timeZone),
    }));
}

/** The slot running now, or else the next one today. */
export function slotFor(now: Date, schedule: Schedule) {
  return slotsOn(localDate(now, schedule.timeZone), schedule).find(
    ({ end }) => end > now,
  );
}

export function nextOpening(now: Date, schedule: Schedule) {
  const today = localDate(now, schedule.timeZone);
  for (let day = 0; day < lookaheadDays; day++) {
    const slot = slotsOn(addDays(today, day), schedule).find(
      ({ start }) => start > now,
    );
    if (slot) return slot.start;
  }
  return null;
}

export type ScheduledSession = {
  serviceDate: Date;
  openedAt: Date;
  scheduledStart: Date | null;
  scheduledEnd: Date | null;
  unresolvedTokens: number;
};
export type ScheduleStep =
  { type: 'END_DAY' } | { type: 'CLOSE' } | { type: 'OPEN'; slot: Slot };

// What the scheduler does for one queue at `now`. Online booking stops at the
// slot's end; the session stays open until reception has resolved every token,
// and leftovers are ended when the next slot starts or the day changes.
export function scheduleSteps(
  now: Date,
  schedule: Schedule,
  session: ScheduledSession | null,
  openedSlotStarts: Set<number>,
): ScheduleStep[] {
  const today = localDate(now, schedule.timeZone);
  const current = slotsOn(today, schedule).find(
    ({ start, end }) => start <= now && now < end,
  );
  const steps: ScheduleStep[] = [];
  if (session) {
    const pastDay = session.serviceDate.toISOString().slice(0, 10) < today;
    const nextSlotStarted =
      !!current &&
      current.start > session.openedAt &&
      session.scheduledStart?.getTime() !== current.start.getTime();
    if (pastDay || nextSlotStarted) steps.push({ type: 'END_DAY' });
    else if (
      session.scheduledEnd &&
      now >= session.scheduledEnd &&
      session.unresolvedTokens === 0
    )
      steps.push({ type: 'CLOSE' });
    else return steps;
  }
  if (current && !openedSlotStarts.has(current.start.getTime()))
    steps.push({ type: 'OPEN', slot: current });
  return steps;
}

export function bookingClosesAt(
  scheduledEnd: Date | null,
  cutoffMinutes: number,
) {
  return scheduledEnd
    ? new Date(scheduledEnd.getTime() - cutoffMinutes * 60_000)
    : null;
}
