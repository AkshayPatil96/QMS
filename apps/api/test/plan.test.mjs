import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canStart,
  checkFeatures,
  monthlyTotal,
  nextPeriod,
  planAt,
} from '../dist/modules/subscriptions/plan.js';

const date = (value) => new Date(`${value}T00:00:00Z`);
// Midday in India on the given day.
const on = (value) => new Date(`${value}T12:00:00+05:30`);
const feature = (key, endsOn = null) => ({ feature: key, endsOn });
const clinic = (overrides = {}, timezone = 'Asia/Kolkata') => ({
  timezone,
  subscription: {
    activeUntil: date('2027-01-31'),
    graceDays: 7,
    pausedAt: null,
    features: [feature('TOKENS')],
    ...overrides,
  },
});
const state = (organization, day) => planAt(organization, on(day)).state;

test('a plan runs through its last paid day, then grace, then pauses', () => {
  assert.equal(state(clinic(), '2027-01-31'), 'ACTIVE');
  assert.equal(state(clinic(), '2027-02-01'), 'GRACE');
  assert.equal(state(clinic(), '2027-02-07'), 'GRACE');
  assert.equal(state(clinic(), '2027-02-08'), 'PAUSED');
  assert.equal(planAt(clinic(), on('2027-01-31')).pausesOn, '2027-02-08');
});

test('changing the grace period applies at once', () => {
  assert.equal(state(clinic({ graceDays: 0 }), '2027-02-01'), 'PAUSED');
  assert.equal(state(clinic({ graceDays: 30 }), '2027-02-20'), 'GRACE');
});

test('without an end date only an operator can pause', () => {
  const open = clinic({ activeUntil: null });
  assert.deepEqual(planAt(open, on('2040-01-01')), {
    state: 'ACTIVE',
    features: ['TOKENS'],
    pausesOn: null,
  });
  const paused = clinic({ activeUntil: null, pausedAt: new Date() });
  assert.equal(state(paused, '2027-01-01'), 'PAUSED');
});

test('days change at midnight in the organization timezone', () => {
  // 20:00 UTC on 31 January is already 1 February in India.
  const now = new Date('2027-01-31T20:00:00Z');
  assert.equal(planAt(clinic(), now).state, 'GRACE');
  assert.equal(planAt(clinic({}, 'Etc/UTC'), now).state, 'ACTIVE');
});

test('a trial feature works through its last day', () => {
  const trial = clinic({ features: [feature('TOKENS', date('2027-01-10'))] });
  assert.deepEqual(planAt(trial, on('2027-01-10')).features, ['TOKENS']);
  assert.deepEqual(planAt(trial, on('2027-01-11')).features, []);
});

test('WhatsApp counts as off without tokens or appointments', () => {
  const plan = (...features) =>
    planAt(clinic({ features }), on('2027-01-15')).features;
  const ended = date('2027-01-10');
  assert.deepEqual(plan(feature('TOKENS'), feature('WHATSAPP')), [
    'TOKENS',
    'WHATSAPP',
  ]);
  assert.deepEqual(plan(feature('APPOINTMENTS'), feature('WHATSAPP')), [
    'APPOINTMENTS',
    'WHATSAPP',
  ]);
  assert.deepEqual(plan(feature('TOKENS', ended), feature('WHATSAPP')), []);
  assert.deepEqual(plan(feature('WHATSAPP'), feature('WEBSITE')), ['WEBSITE']);
});

test('no subscription means the base product only', () => {
  const plan = planAt({ timezone: 'Asia/Kolkata', subscription: null });
  assert.deepEqual(plan, { state: 'ACTIVE', features: [], pausesOn: null });
  assert.equal(canStart(plan, 'TOKENS', 'APPOINTMENTS'), false);
});

test('new work needs one of the features and a plan that is not paused', () => {
  const at = (day) => planAt(clinic(), on(day));
  assert.equal(canStart(at('2027-01-31'), 'TOKENS'), true);
  assert.equal(canStart(at('2027-02-07'), 'APPOINTMENTS', 'TOKENS'), true);
  assert.equal(canStart(at('2027-01-31'), 'APPOINTMENTS'), false);
  assert.equal(canStart(at('2027-02-08'), 'TOKENS'), false);
});

test('the monthly total charges what is on, plus extra branches', () => {
  const prices = {
    features: [
      { feature: 'TOKENS', pricePaise: 99900 },
      { feature: 'WHATSAPP', pricePaise: 30000 },
    ],
    basePricePaise: 50000,
    includedBranches: 2,
    extraBranchPricePaise: 20000,
    activeBranches: 2,
  };
  const total = (features, changes) =>
    monthlyTotal({ ...prices, ...changes }, { features });
  assert.equal(total(['TOKENS', 'WHATSAPP']), 179900);
  assert.equal(total(['TOKENS', 'WHATSAPP'], { activeBranches: 5 }), 239900);
  assert.equal(total(['TOKENS', 'WHATSAPP'], { activeBranches: 0 }), 179900);
  assert.equal(total([]), 50000, 'an ended trial is not charged');
});

test('the next period is one month after the last paid day', () => {
  const next = (activeUntil) => {
    const { from, until } = nextPeriod(activeUntil, '2027-05-10');
    return [from, until];
  };
  assert.deepEqual(next(null), ['2027-05-10', '2027-06-09']);
  assert.deepEqual(next('2026-12-31'), ['2027-01-01', '2027-01-31']);
  assert.deepEqual(next('2027-01-31'), ['2027-02-01', '2027-02-28']);
  assert.deepEqual(next('2027-11-14'), ['2027-11-15', '2027-12-14']);
  assert.deepEqual(next('2027-12-14'), ['2027-12-15', '2028-01-14']);
  // Shorter months end the period on their last day.
  assert.deepEqual(next('2027-01-30'), ['2027-01-31', '2027-02-28']);
  assert.deepEqual(next('2028-01-29'), ['2028-01-30', '2028-02-29']);
});

test('only built features can be bought, and WhatsApp never alone', () => {
  const check = (...keys) =>
    checkFeatures(keys.map((key) => ({ feature: key })));
  assert.doesNotThrow(() => check());
  assert.doesNotThrow(() => check('TOKENS'));
  assert.throws(() => check('TOKENS', 'TOKENS'), { status: 400 });
  assert.throws(() => check('WHATSAPP'), {
    status: 400,
    message: /needs Tokens or Appointments/,
  });
  assert.throws(() => check('APPOINTMENTS'), {
    status: 400,
    message: /not available/,
  });
  assert.throws(() => check('TOKENS', 'WHATSAPP'), {
    status: 400,
    message: /not available/,
  });
});

test('a website is sold in a size, and nothing else is', () => {
  const website = { feature: 'WEBSITE', websiteTier: 'HOME' };
  // A website can be bought on its own.
  assert.doesNotThrow(() => checkFeatures([website]));
  assert.throws(() => checkFeatures([{ feature: 'WEBSITE' }]), {
    status: 400,
    message: /Home page or Full website/,
  });
  assert.throws(
    () => checkFeatures([{ feature: 'TOKENS', websiteTier: 'FULL' }]),
    { status: 400, message: /Only Website/ },
  );
});
