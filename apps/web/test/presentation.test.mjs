import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  clockLabel,
  hoursSummary,
  dayLabel,
  endsSoon,
  featureName,
  openingLabel,
  planShows,
  plural,
  termsFrom,
  tokenAnnouncement,
} from '../src/lib/presentation.ts';
import { brandStyle } from '../src/lib/utils.ts';

test('shows only the screens a plan includes', () => {
  for (const screen of ['my-queue', 'queue', 'analytics', 'booking', 'qr']) {
    assert.equal(planShows([], screen), false, screen);
    assert.equal(planShows(['WEBSITE'], screen), false, screen);
    assert.equal(planShows(['TOKENS'], screen), true, screen);
    assert.equal(planShows(['APPOINTMENTS'], screen), true, screen);
    assert.equal(planShows([], screen, true), true, `${screen} while serving`);
  }
  for (const screen of ['', 'services', 'branches', 'settings', 'plan'])
    assert.equal(planShows([], screen), true, screen);
  assert.equal(planShows(['TOKENS'], 'notifications', true), false);
  assert.equal(planShows(['TOKENS', 'WHATSAPP'], 'notifications'), true);
  assert.equal(planShows(['TOKENS'], 'website', true), false);
  assert.equal(planShows(['WEBSITE'], 'website'), true);
});

test('names a website by its size', () => {
  assert.equal(featureName({ feature: 'TOKENS', websiteTier: null }), 'Tokens');
  assert.equal(
    featureName({ feature: 'WEBSITE', websiteTier: 'FULL' }),
    'Website (full website)',
  );
});

test('reminds from 7 days before the last paid day', () => {
  const at = (time) => Date.parse(time);
  assert.equal(endsSoon('2027-01-31', at('2027-01-23T23:59:00Z')), false);
  assert.equal(endsSoon('2027-01-31', at('2027-01-24T00:00:00Z')), true);
  assert.equal(endsSoon('2027-01-31', at('2027-01-31T20:00:00Z')), true);
});

test('pluralizes organization terminology', () => {
  assert.equal(plural('Doctor'), 'Doctors');
  assert.equal(plural('Facility'), 'Facilities');
  assert.equal(plural('Day'), 'Days');
  assert.equal(plural('Bus'), 'Buses');
  assert.equal(plural('Branch'), 'Branches');
  assert.deepEqual(
    termsFrom({
      customerLabel: 'Patient',
      providerLabel: 'Doctor',
      serviceLabel: 'Consultation',
    }),
    {
      customer: 'Patient',
      customers: 'Patients',
      provider: 'Doctor',
      providers: 'Doctors',
      service: 'Consultation',
      services: 'Consultations',
    },
  );
});

test('brand colors pick readable text and ignore bad values', () => {
  assert.deepEqual(brandStyle('#0f766e'), {
    '--primary': '#0f766e',
    '--primary-foreground': '#ffffff',
  });
  assert.equal(brandStyle('#fde047')['--primary-foreground'], '#0f172a');
  assert.equal(brandStyle(null), undefined);
  assert.equal(brandStyle('red'), undefined);
});

test('reads token labels aloud letter by letter with a plain number', () => {
  assert.equal(
    tokenAnnouncement('GC1-012', 'Dr. Mehta'),
    'Token G C 1, 12. Please go to Dr. Mehta.',
  );
  assert.equal(
    tokenAnnouncement('A7', null),
    'Token A 7. Please go to reception.',
  );
});

test('opening hours read Monday first with matching days grouped', () => {
  const morning = [{ open: '09:00', close: '13:00' }];
  const split = [...morning, { open: '17:00', close: '20:30' }];
  assert.equal(clockLabel('00:05'), '12:05 AM');
  assert.equal(clockLabel('12:00'), '12:00 PM');
  assert.deepEqual(
    hoursSummary([[], split, split, split, split, split, morning]),
    [
      {
        days: 'Mon–Fri',
        hours: '9:00 AM–1:00 PM, 5:00 PM–8:30 PM',
        slots: split,
      },
      { days: 'Sat', hours: '9:00 AM–1:00 PM', slots: morning },
      { days: 'Sun', hours: 'Closed', slots: [] },
    ],
  );
  assert.deepEqual(hoursSummary([[], morning, morning, [], [], [], []], 'mr'), [
    { days: 'सोम–मंगळ', hours: '9:00 AM–1:00 PM', slots: morning },
    { days: 'बुध–रवि', hours: 'बंद', slots: [] },
  ]);
});

test('the next opening reads as today, tomorrow or a date', () => {
  const now = new Date('2026-12-21T06:00:00Z');
  const zone = 'Asia/Kolkata';
  assert.equal(
    openingLabel('2026-12-21T11:30:00Z', zone, now),
    'today at 5:00 PM',
  );
  assert.equal(
    openingLabel('2026-12-22T03:30:00Z', zone, now),
    'tomorrow at 9:00 AM',
  );
  assert.match(
    openingLabel('2026-12-24T03:30:00Z', zone, now),
    /^Thu, 24 Dec at 9:00 AM$/,
  );
});

test('special days read as today, tomorrow or a date in the branch zone', () => {
  // 20:00 UTC on 20 Dec is already 21 Dec in India.
  const now = new Date('2026-12-20T20:00:00Z');
  const zone = 'Asia/Kolkata';
  assert.equal(dayLabel('2026-12-21', zone, now), 'Today');
  assert.equal(dayLabel('2026-12-22', zone, now), 'Tomorrow');
  assert.match(dayLabel('2026-12-25', zone, now), /25/);
});
