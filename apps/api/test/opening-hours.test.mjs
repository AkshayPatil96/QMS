import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bookingClosesAt,
  closedToday,
  nextOpening,
  scheduleSteps,
  slotFor,
  slotsOn,
  upcomingSpecialDays,
  zonedTime,
} from '../dist/modules/queues/opening-hours.js';

const split = [
  { open: '09:00', close: '13:00' },
  { open: '17:00', close: '20:00' },
];
// Sunday closed, Saturday morning only.
const schedule = (specialDays = new Map()) => ({
  timeZone: 'Asia/Kolkata',
  weeklyHours: [[], split, split, split, split, split, [split[0]]],
  specialDays,
});
// 2026-12-21 is a Monday; India is UTC+05:30.
const ist = (date, time) => new Date(`${date}T${time}:00+05:30`);
const session = (overrides = {}) => ({
  serviceDate: new Date('2026-12-21T00:00:00Z'),
  openedAt: ist('2026-12-21', '09:00'),
  scheduledStart: ist('2026-12-21', '09:00'),
  scheduledEnd: ist('2026-12-21', '13:00'),
  unresolvedTokens: 0,
  ...overrides,
});

test('wall-clock times convert in the branch time zone, including DST', () => {
  assert.equal(
    zonedTime('2026-12-21', '09:00', 'Asia/Kolkata').toISOString(),
    '2026-12-21T03:30:00.000Z',
  );
  assert.equal(
    zonedTime('2026-07-01', '09:00', 'America/New_York').toISOString(),
    '2026-07-01T13:00:00.000Z',
  );
  assert.equal(
    zonedTime('2026-12-01', '09:00', 'America/New_York').toISOString(),
    '2026-12-01T14:00:00.000Z',
  );
});

test('weekly hours give split shifts, half days and closed days', () => {
  assert.equal(slotsOn('2026-12-21', schedule()).length, 2);
  assert.equal(slotsOn('2026-12-26', schedule()).length, 1);
  assert.equal(slotsOn('2026-12-27', schedule()).length, 0);
});

test('special days replace the weekly hours for that date', () => {
  const special = new Map([
    ['2026-12-25', []],
    ['2026-12-31', [{ open: '10:00', close: '12:00' }]],
  ]);
  assert.deepEqual(slotsOn('2026-12-25', schedule(special)), []);
  assert.deepEqual(slotsOn('2026-12-31', schedule(special)), [
    { start: ist('2026-12-31', '10:00'), end: ist('2026-12-31', '12:00') },
  ]);
});

test('a manual opening belongs to the running slot or the next one today', () => {
  assert.deepEqual(slotFor(ist('2026-12-21', '08:45'), schedule()), {
    start: ist('2026-12-21', '09:00'),
    end: ist('2026-12-21', '13:00'),
  });
  assert.equal(
    slotFor(ist('2026-12-21', '15:00'), schedule()).start.getTime(),
    ist('2026-12-21', '17:00').getTime(),
  );
  assert.equal(slotFor(ist('2026-12-21', '21:00'), schedule()), undefined);
});

test('the next opening skips closed days and special closures', () => {
  assert.deepEqual(
    nextOpening(ist('2026-12-26', '14:00'), schedule()),
    ist('2026-12-28', '09:00'),
  );
  const closed = new Map([['2026-12-28', []]]);
  assert.deepEqual(
    nextOpening(ist('2026-12-26', '14:00'), schedule(closed)),
    ist('2026-12-29', '09:00'),
  );
  assert.equal(
    nextOpening(new Date(), {
      ...schedule(),
      weeklyHours: [[], [], [], [], [], [], []],
    }),
    null,
  );
});

test('the scheduler opens a slot once and never on a closed day', () => {
  const opened = scheduleSteps(
    ist('2026-12-21', '09:00'),
    schedule(),
    null,
    new Set(),
  );
  assert.deepEqual(opened, [
    {
      type: 'OPEN',
      slot: {
        start: ist('2026-12-21', '09:00'),
        end: ist('2026-12-21', '13:00'),
      },
    },
  ]);
  const used = new Set([ist('2026-12-21', '09:00').getTime()]);
  assert.deepEqual(
    scheduleSteps(ist('2026-12-21', '10:00'), schedule(), null, used),
    [],
  );
  assert.deepEqual(
    scheduleSteps(ist('2026-12-27', '10:00'), schedule(), null, new Set()),
    [],
  );
  assert.deepEqual(
    scheduleSteps(ist('2026-12-21', '14:00'), schedule(), null, new Set()),
    [],
  );
});

test('after closing time the session stays open until the line is served', () => {
  const late = ist('2026-12-21', '13:20');
  assert.deepEqual(
    scheduleSteps(
      late,
      schedule(),
      session({ unresolvedTokens: 3 }),
      new Set(),
    ),
    [],
  );
  assert.deepEqual(scheduleSteps(late, schedule(), session(), new Set()), [
    { type: 'CLOSE' },
  ]);
  assert.deepEqual(
    scheduleSteps(ist('2026-12-21', '12:00'), schedule(), session(), new Set()),
    [],
  );
});

test('leftovers end when the next slot starts, then that slot opens', () => {
  const evening = ist('2026-12-21', '17:00');
  const steps = scheduleSteps(
    evening,
    schedule(),
    session({ unresolvedTokens: 2 }),
    new Set([ist('2026-12-21', '09:00').getTime()]),
  );
  assert.deepEqual(steps, [
    { type: 'END_DAY' },
    { type: 'OPEN', slot: { start: evening, end: ist('2026-12-21', '20:00') } },
  ]);
});

test('an early manual opening is kept when its slot starts', () => {
  const early = session({
    openedAt: ist('2026-12-21', '08:40'),
    unresolvedTokens: 4,
  });
  assert.deepEqual(
    scheduleSteps(ist('2026-12-21', '09:00'), schedule(), early, new Set()),
    [],
  );
});

test('a session from an earlier day is ended at midnight', () => {
  const lateNight = session({
    scheduledStart: null,
    scheduledEnd: null,
    openedAt: ist('2026-12-21', '21:00'),
    unresolvedTokens: 1,
  });
  assert.deepEqual(
    scheduleSteps(ist('2026-12-22', '00:01'), schedule(), lateNight, new Set()),
    [{ type: 'END_DAY' }],
  );
});

test('online booking closes the chosen minutes before the slot ends', () => {
  assert.deepEqual(
    bookingClosesAt(ist('2026-12-21', '13:00'), 30),
    ist('2026-12-21', '12:30'),
  );
  assert.equal(bookingClosesAt(null, 30), null);
});

test('upcoming special days cover today through two weeks', () => {
  const half = [{ open: '09:00', close: '13:00' }];
  const special = schedule(
    new Map([
      ['2026-12-20', []],
      ['2026-12-21', []],
      ['2026-12-23', half],
      ['2027-01-04', []],
    ]),
  );
  special.notes = new Map([['2026-12-21', 'Vacation']]);
  const now = ist('2026-12-21', '08:00');
  assert.deepEqual(upcomingSpecialDays(now, special), [
    { date: '2026-12-21', slots: [], note: 'Vacation' },
    { date: '2026-12-23', slots: half, note: null },
  ]);
  assert.equal(closedToday(now, special), true);
  assert.equal(closedToday(ist('2026-12-23', '08:00'), special), false);
  assert.equal(closedToday(ist('2026-12-22', '08:00'), special), false);
});
