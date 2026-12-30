import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  publicBookingFormSchema,
  walkInFormSchema,
  whatsappNumber,
} from '@qms/validation';
import { validateEnvironment } from '../dist/config/environment.js';
import {
  defaultAlerts,
  dueAlerts,
  whatsappSender,
} from '../dist/modules/notifications/whatsapp.js';
import {
  peopleAhead,
  providersFor,
} from '../dist/modules/queues/people-ahead.js';

const now = new Date('2026-12-30T06:00:00Z');
const before = (seconds) => new Date(now.getTime() - seconds * 1000);

test('a WhatsApp number needs a country code or ten Indian mobile digits', () => {
  for (const [typed, number] of [
    ['9876543210', '+919876543210'],
    ['+919876543210', '+919876543210'],
    ['+971501234567', '+971501234567'],
    ['0201234567', null],
    ['09876543210', null],
    ['919876543210', null],
    ['+91987654321', null],
    ['1234567', null],
    ['', null],
  ])
    assert.equal(whatsappNumber(typed), number, typed);
});

test('the forms ask for a mobile number only when the box is ticked', () => {
  const fields = { customerName: 'Asha', customerPhone: '', providerId: '' };
  for (const [schema, extra] of [
    [publicBookingFormSchema, {}],
    [walkInFormSchema, { checkIn: true }],
  ]) {
    const parse = (changes) =>
      schema.safeParse({ ...fields, ...extra, ...changes });
    assert.equal(parse({ whatsapp: false }).success, true);
    assert.deepEqual(parse({ whatsapp: true }).error.issues[0].path, [
      'customerPhone',
    ]);
    assert.equal(
      parse({ whatsapp: true, customerPhone: '98765 43210' }).success,
      true,
    );
  }
});

test('each state of a token needs the right messages', () => {
  const due = (token, paused = false, settings = {}) =>
    dueAlerts(
      {
        status: 'WAITING',
        createdAt: before(1),
        calledAt: null,
        recorded: [],
        ahead: 8,
        ...token,
      },
      paused,
      { ...defaultAlerts, ...settings },
      now,
    ).map(({ kind, reason }) => (reason ? `${kind} ${reason}` : kind));
  const known = { recorded: ['CONFIRMED'] };

  assert.deepEqual(due({}), ['CONFIRMED']);
  assert.deepEqual(due({ ahead: null }), ['CONFIRMED']);
  assert.deepEqual(due({ ahead: 3 }), ['CONFIRMED', 'NEAR ALREADY_NEAR']);
  assert.deepEqual(due({ createdAt: before(121) }), []);
  assert.deepEqual(due({ createdAt: before(121), ahead: 2 }), ['NEAR']);

  assert.deepEqual(due({ ...known, ahead: 4 }), []);
  assert.deepEqual(due({ ...known, ahead: 3 }), ['NEAR']);
  assert.deepEqual(due({ ...known, ahead: 0 }), ['NEAR']);
  assert.deepEqual(due({ ...known, ahead: null }), []);
  assert.deepEqual(due({ ...known, ahead: 3 }, true), []);
  assert.deepEqual(due({ recorded: ['CONFIRMED', 'NEAR'], ahead: 1 }), []);
  assert.deepEqual(
    due({ ...known, ahead: 3 }, false, { whatsappNearCount: 2 }),
    [],
  );

  const called = { status: 'CALLED', calledAt: before(1), ahead: 0 };
  assert.deepEqual(due(called), ['CALLED']);
  assert.deepEqual(due(called, true), ['CALLED']);
  assert.deepEqual(due({ ...called, recorded: ['CALLED'] }), []);
  assert.deepEqual(due({ ...called, calledAt: before(121) }), []);

  assert.deepEqual(due({}, false, { whatsappConfirmed: false }), []);
  assert.deepEqual(due({ ahead: 1 }, false, { whatsappConfirmed: false }), [
    'NEAR',
  ]);
  assert.deepEqual(due({ ahead: 1 }, false, { whatsappNear: false }), [
    'CONFIRMED',
  ]);
  assert.deepEqual(due(called, false, { whatsappCalled: false }), []);
  for (const status of ['IN_SERVICE', 'SKIPPED', 'COMPLETED', 'CANCELLED'])
    assert.deepEqual(due({ status, ahead: 0 }), [], status);
});

test('people ahead counts only those who will be called first', () => {
  const place = (number, extra) => ({
    number,
    providerId: null,
    checkedInAt: before(60),
    waitingSince: before(600 - number),
    ...extra,
  });
  const absent = { checkedInAt: null };
  const waiting = [
    place(1),
    place(2, { providerId: 'rao' }),
    place(3, { providerId: 'iyer' }),
    place(4, absent),
    place(5),
    place(6, absent),
    place(7),
  ];
  const ahead = (number, requiresCheckIn, available = ['rao', 'iyer']) => {
    const token = waiting[number - 1];
    return peopleAhead(
      token,
      waiting,
      providersFor(token, available),
      requiresCheckIn,
    );
  };
  assert.equal(ahead(1, false), 0);
  assert.equal(ahead(5, false), 4);
  // Those who have not arrived are passed over.
  assert.equal(ahead(5, true), 3);
  // Without check-in, everybody who arrived goes first.
  assert.equal(ahead(6, true), 5);
  // A chosen doctor does not see the other doctor's patients.
  assert.equal(ahead(3, false), 1);
  assert.equal(ahead(7, false, ['rao']), 5);
  assert.equal(ahead(2, false, ['iyer']), null);
  assert.equal(ahead(1, false, []), null);
  // Tokens from the same moment go by number.
  const same = [1, 2].map((number) => place(number, { waitingSince: now }));
  assert.equal(peopleAhead(same[1], same, ['rao'], false), 1);
  assert.equal(peopleAhead(same[0], same, ['rao'], false), 0);
});

test('messages are offered only with the add-on and the mode turned on', () => {
  const plan = { state: 'ACTIVE', features: ['TOKENS', 'WHATSAPP'] };
  const sender = (mode, changes) =>
    whatsappSender(
      {
        get: (key) =>
          ({ WHATSAPP_MODE: mode, WHATSAPP_SENDER_NAME: 'QMS' })[key],
      },
      { ...plan, ...changes },
    );
  assert.equal(sender('test'), 'QMS');
  assert.equal(sender('test', { state: 'GRACE' }), 'QMS');
  assert.equal(sender('off'), null);
  assert.equal(sender('test', { state: 'PAUSED' }), null);
  assert.equal(sender('test', { features: ['TOKENS'] }), null);
});

test('the mode is off when empty and needs a sender and tracking keys', () => {
  const base = {
    DATABASE_URL: 'postgresql://localhost/qms',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 'j'.repeat(32),
  };
  const ready = {
    WHATSAPP_MODE: 'test',
    WHATSAPP_SENDER_NAME: 'QMS',
    PUBLIC_TRACKING_KEYS: JSON.stringify({ 1: 't'.repeat(32) }),
  };
  const mode = (values) =>
    validateEnvironment({ ...base, ...values }).WHATSAPP_MODE;
  assert.equal(mode({}), 'off');
  assert.equal(mode({ WHATSAPP_MODE: '' }), 'off');
  assert.equal(mode(ready), 'test');
  for (const missing of ['WHATSAPP_SENDER_NAME', 'PUBLIC_TRACKING_KEYS'])
    assert.throws(() => mode({ ...ready, [missing]: '' }), /WHATSAPP_MODE/);
  // Real sending is not built yet.
  assert.throws(() => mode({ ...ready, WHATSAPP_MODE: 'live' }), /WHATSAPP/);
});
