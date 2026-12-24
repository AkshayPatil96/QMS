import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { hashPassword } from '../dist/modules/auth/password.js';

const minute = 60_000;

// A fixed-offset zone where the local time is around midday, so the test's
// slots never cross midnight whatever time it runs.
function middayZone(now) {
  const offset = Math.max(-12, Math.min(14, 12 - now.getUTCHours()));
  return {
    timeZone:
      offset === 0
        ? 'Etc/UTC'
        : `Etc/GMT${offset > 0 ? '-' : '+'}${Math.abs(offset)}`,
    offsetMs: offset * 60 * minute,
  };
}
const hhmm = (time, offsetMs) =>
  new Date(time.getTime() + offsetMs).toISOString().slice(11, 16);
const atMinute = (time) =>
  new Date(Math.floor(time.getTime() / minute) * minute);

test('queues open and close on their opening hours', async (t) => {
  assert.ok(env.QMS_TEST_DATABASE_URL && env.QMS_TEST_REDIS_URL);
  const database = new URL(env.QMS_TEST_DATABASE_URL);
  assert.equal(database.pathname, '/qms_test');
  Object.assign(env, {
    NODE_ENV: 'test',
    DATABASE_URL: database.href,
    REDIS_URL: env.QMS_TEST_REDIS_URL,
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    CORS_ORIGINS: 'http://localhost:3000',
    PUBLIC_TRACKING_KEYS: JSON.stringify({
      1: randomBytes(32).toString('hex'),
    }),
  });
  const { createApp } = await import('../dist/main.js');
  const { QueuesService } =
    await import('../dist/modules/queues/queues.service.js');
  const { QueueSchedulerService } =
    await import('../dist/modules/queues/queue-scheduler.service.js');
  const { PublicQueueService } =
    await import('../dist/modules/queues/public-queue.service.js');
  const app = await createApp();
  const prisma = app.get(PRISMA);
  const queues = app.get(QueuesService);
  const scheduler = app.get(QueueSchedulerService);
  const publicQueues = app.get(PublicQueueService);

  const now = atMinute(new Date());
  const { timeZone, offsetMs } = middayZone(now);
  const slotA = {
    start: new Date(now.getTime() - 60 * minute),
    end: new Date(now.getTime() + 30 * minute),
  };
  const slotB = {
    start: new Date(now.getTime() + 90 * minute),
    end: new Date(now.getTime() + 150 * minute),
  };
  const weekday = new Date(now.getTime() + offsetMs).getUTCDay();
  const weeklyHours = Array.from({ length: 7 }, (_, day) =>
    day === weekday
      ? [slotA, slotB].map(({ start, end }) => ({
          open: hhmm(start, offsetMs),
          close: hhmm(end, offsetMs),
        }))
      : [],
  );

  const key = randomUUID();
  const organization = await prisma.organization.create({
    data: {
      name: 'Schedule Clinic',
      slug: `schedule-${key}`,
      businessCategory: 'HEALTHCARE',
      email: 'schedule@example.test',
      phone: '0000000000',
      timezone: timeZone,
      settings: { create: {} },
      subscription: { create: { features: { create: { feature: 'TOKENS' } } } },
    },
  });
  const organizationId = organization.id;
  const user = await prisma.user.create({
    data: {
      email: `schedule-${key}@example.test`,
      firstName: 'Rita',
      lastName: 'Desk',
      passwordHash: await hashPassword(randomBytes(18).toString('hex')),
    },
  });
  t.after(async () => {
    try {
      const where = { where: { organizationId } };
      await prisma.$transaction([
        prisma.auditLog.deleteMany(where),
        prisma.tokenEvent.deleteMany(where),
        prisma.token.deleteMany(where),
        prisma.queueSession.deleteMany(where),
        prisma.queueSpecialDay.deleteMany(where),
        prisma.queue.deleteMany(where),
        prisma.providerAssignment.deleteMany(where),
        prisma.serviceProvider.deleteMany(where),
        prisma.branchService.deleteMany(where),
        prisma.service.deleteMany(where),
        prisma.membership.deleteMany(where),
        prisma.branch.deleteMany(where),
        prisma.businessSettings.deleteMany(where),
        prisma.subscription.deleteMany(where),
        prisma.organization.deleteMany({ where: { id: organizationId } }),
        prisma.user.deleteMany({ where: { id: user.id } }),
      ]);
    } finally {
      await app.close();
    }
  });
  await prisma.membership.create({
    data: { organizationId, userId: user.id, role: 'OWNER' },
  });
  const branch = async (name) =>
    prisma.branch.create({
      data: {
        organizationId,
        name,
        slug: `${name.toLowerCase()}-${key}`,
        addressLine1: '1 Main Road',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        timezone: timeZone,
      },
    });
  const offering = async (branchId, name) => {
    const service = await prisma.service.create({
      data: { organizationId, name, defaultDurationMinutes: 10 },
    });
    await prisma.branchService.create({
      data: { organizationId, branchId, serviceId: service.id },
    });
    return service;
  };
  const main = await branch('Main');
  const other = await branch('Other');
  const opd = await offering(main.id, 'OPD');
  const dental = await offering(main.id, 'Dental');
  const xray = await offering(other.id, 'X-ray');
  const provider = await prisma.serviceProvider.create({
    data: {
      organizationId,
      firstName: 'Asha',
      lastName: 'Rao',
      displayName: 'Dr. Rao',
    },
  });
  await prisma.providerAssignment.create({
    data: {
      organizationId,
      providerId: provider.id,
      branchId: main.id,
      serviceId: opd.id,
    },
  });
  const tenant = { organizationId, role: 'OWNER' };
  const makeQueue = (branchId, serviceId, tokenPrefix) =>
    queues.create(user.id, tenant, {
      branchId,
      serviceId,
      name: `Queue ${tokenPrefix}`,
      tokenPrefix,
      allowPublicBooking: true,
    });
  const queue = await makeQueue(main.id, opd.id, 'A');
  const sibling = await makeQueue(main.id, dental.id, 'B');
  const elsewhere = await makeQueue(other.id, xray.id, 'C');

  await assert.rejects(
    queues.update(user.id, tenant, queue.id, {
      weeklyHours: [
        [{ open: '13:00', close: '09:00' }],
        [],
        [],
        [],
        [],
        [],
        [],
      ],
    }),
    { status: 400 },
  );
  await queues.update(user.id, tenant, queue.id, {
    autoSchedule: true,
    weeklyHours,
  });

  const active = () =>
    prisma.queueSession.findFirst({
      where: {
        organizationId,
        queueId: queue.id,
        status: { in: ['OPEN', 'PAUSED'] },
      },
    });
  const sessions = () =>
    prisma.queueSession.findMany({
      where: { organizationId, queueId: queue.id },
      orderBy: { openedAt: 'asc' },
    });
  const book = (sessionId, customerPhone) =>
    publicQueues.book(organization.slug, randomUUID(), {
      queueId: queue.id,
      sessionId,
      customerName: 'Online guest',
      customerPhone,
      providerId: provider.id,
    });

  await t.test('opens the running slot once', async () => {
    await scheduler.tick(now);
    await scheduler.tick(now);
    const [session, ...extra] = await sessions();
    assert.equal(extra.length, 0);
    assert.equal(session.status, 'OPEN');
    assert.deepEqual(session.scheduledStart, slotA.start);
    assert.deepEqual(session.scheduledEnd, slotA.end);
    const audit = await prisma.auditLog.findFirst({
      where: {
        organizationId,
        entityId: session.id,
        action: 'queue_session.opened',
      },
    });
    assert.equal(audit.actorUserId, null);
  });

  let booked;
  await t.test(
    'online booking stops at the cutoff before closing',
    async () => {
      const session = await active();
      booked = await book(session.id, '+919800000001');
      assert.ok(booked.displayLabel);
      await queues.update(user.id, tenant, queue.id, {
        onlineBookingCutoffMinutes: 60,
      });
      await assert.rejects(book(session.id, '+919800000002'), { status: 409 });
      const listing = await publicQueues.listing(organization.slug);
      const shown = listing.offerings.find(({ id }) => id === queue.id);
      assert.equal(shown.availability, 'CLOSED');
      assert.equal(shown.schedule.opensAt, slotB.start.toISOString());
      const [summary] = (
        await queues.list(tenant, {
          page: 1,
          limit: 10,
          sortBy: 'name',
          sortOrder: 'asc',
        })
      ).items;
      assert.equal(summary.activeSession.scheduledEnd, slotA.end.toISOString());
      await queues.update(user.id, tenant, queue.id, {
        onlineBookingCutoffMinutes: 0,
      });
    },
  );

  await t.test(
    'a day marked closed stops online booking for the open session',
    async () => {
      const session = await active();
      const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(
        new Date(),
      );
      const [day] = await queues.setSpecialDays(user.id, tenant, queue.id, {
        from: today,
        to: today,
        slots: [],
        note: 'Vacation',
      });
      await assert.rejects(book(session.id, '+919800000005'), {
        status: 409,
        message: /paused/,
      });
      const listing = await publicQueues.listing(organization.slug);
      const shown = listing.offerings.find(({ id }) => id === queue.id);
      assert.equal(shown.availability, 'ONLINE_OFF');
      assert.deepEqual(shown.schedule.specialDays, [
        { date: today, slots: [], note: 'Vacation' },
      ]);
      const summary = (
        await queues.list(tenant, {
          page: 1,
          limit: 10,
          sortBy: 'name',
          sortOrder: 'asc',
        })
      ).items.find(({ id }) => id === queue.id);
      assert.equal(summary.specialDays[0].note, 'Vacation');
      assert.equal(summary.activeSession.onlineBooking, false);
      // Removing the day doesn't silently reopen booking; staff turn it on.
      await queues.removeSpecialDay(user.id, tenant, queue.id, day.id);
      await assert.rejects(book(session.id, '+919800000006'), { status: 409 });
      const on = await queues.setOnlineBooking(
        user.id,
        tenant,
        session.id,
        true,
      );
      assert.equal(on.onlineBooking, true);
      assert.ok((await book(session.id, '+919800000006')).displayLabel);
    },
  );

  await t.test(
    'staff can pause online booking with a message, and a quota caps it',
    async () => {
      const session = await active();
      const off = await queues.setOnlineBooking(
        user.id,
        tenant,
        session.id,
        false,
        'Doctor running late',
      );
      assert.equal(off.onlineBookingMessage, 'Doctor running late');
      let shown = (
        await publicQueues.listing(organization.slug)
      ).offerings.find(({ id }) => id === queue.id);
      assert.equal(shown.availability, 'ONLINE_OFF');
      assert.equal(shown.onlineBookingMessage, 'Doctor running late');
      await assert.rejects(book(session.id, '+919800000007'), { status: 409 });
      const on = await queues.setOnlineBooking(
        user.id,
        tenant,
        session.id,
        true,
        'ignored',
      );
      assert.equal(on.onlineBookingMessage, null);

      const taken = await prisma.token.count({
        where: { sessionId: session.id, source: 'ONLINE_BOOKING' },
      });
      await queues.update(user.id, tenant, queue.id, {
        onlineBookingQuota: taken + 1,
      });
      assert.ok((await book(session.id, '+919800000007')).displayLabel);
      await assert.rejects(book(session.id, '+919800000008'), {
        status: 409,
        message: /full/,
      });
      shown = (await publicQueues.listing(organization.slug)).offerings.find(
        ({ id }) => id === queue.id,
      );
      assert.equal(shown.availability, 'ONLINE_FULL');
      const summary = (
        await queues.list(tenant, {
          page: 1,
          limit: 10,
          sortBy: 'name',
          sortOrder: 'asc',
        })
      ).items.find(({ id }) => id === queue.id);
      assert.equal(summary.activeSession.onlineTokens, taken + 1);
      await queues.update(user.id, tenant, queue.id, {
        onlineBookingQuota: null,
      });
      const audits = await prisma.auditLog.findMany({
        where: { organizationId, entityId: session.id },
        select: { action: true },
      });
      assert.ok(
        audits.some(
          ({ action }) => action === 'queue_session.online_booking_off',
        ),
      );
    },
  );

  await t.test(
    'after closing time the session waits for the line to clear',
    async () => {
      const late = new Date(slotA.end.getTime() + minute);
      await scheduler.tick(late);
      assert.equal((await active())?.status, 'OPEN');
      await prisma.token.updateMany({
        where: { organizationId, status: 'WAITING' },
        data: { status: 'COMPLETED', resolvedAt: new Date() },
      });
      await scheduler.tick(late);
      const [closed] = await sessions();
      assert.equal(closed.status, 'CLOSED');
      await scheduler.tick(new Date(late.getTime() + minute));
      assert.equal((await sessions()).length, 1);
    },
  );

  await t.test(
    'leftovers end when the next slot starts, then it opens',
    async () => {
      // The running slot already had its session, so a reopening stays manual.
      const manual = await queues.openSession(user.id, tenant, queue.id);
      assert.equal(manual.scheduledStart, null);
      const leftover = await book(manual.id, '+919800000003');
      assert.ok(leftover.displayLabel);
      await scheduler.tick(new Date(slotB.start.getTime() + minute));
      const all = await sessions();
      assert.equal(all.length, 3);
      assert.equal(all[1].status, 'CLOSED');
      assert.equal(all[2].status, 'OPEN');
      assert.deepEqual(all[2].scheduledStart, slotB.start);
      const ended = await prisma.token.findFirst({
        where: { organizationId, sessionId: manual.id },
        include: { events: { orderBy: { revision: 'desc' }, take: 1 } },
      });
      assert.equal(ended.status, 'CANCELLED');
      assert.equal(ended.events[0].actorType, 'SYSTEM');
      assert.equal(ended.events[0].actorUserId, null);
      assert.equal(ended.events[0].reason, 'DAY_ENDED');
    },
  );

  await t.test(
    'special days apply across the branch and can be removed',
    async () => {
      const today = new Date(now.getTime() + offsetMs)
        .toISOString()
        .slice(0, 10);
      const tomorrow = new Date(now.getTime() + offsetMs + 86_400_000)
        .toISOString()
        .slice(0, 10);
      const days = await queues.setSpecialDays(user.id, tenant, queue.id, {
        from: today,
        to: tomorrow,
        slots: [],
        note: 'Doctor on leave',
        applyToBranch: true,
      });
      assert.deepEqual(
        days.map(({ date, note }) => [date, note]),
        [
          [today, 'Doctor on leave'],
          [tomorrow, 'Doctor on leave'],
        ],
      );
      // The sibling is a manual queue: it has no hours to replace, so it is skipped.
      assert.equal(
        (await queues.listSpecialDays(tenant, sibling.id)).length,
        0,
      );
      assert.equal(
        (await queues.listSpecialDays(tenant, elsewhere.id)).length,
        0,
      );
      await assert.rejects(
        queues.setSpecialDays(user.id, tenant, queue.id, {
          from: tomorrow,
          to: today,
          slots: [],
        }),
        { status: 400 },
      );
      await queues.removeSpecialDay(user.id, tenant, queue.id, days[0].id);
      assert.equal((await queues.listSpecialDays(tenant, queue.id)).length, 1);
      await assert.rejects(
        queues.removeSpecialDay(user.id, tenant, sibling.id, days[1].id),
        { status: 404 },
      );
    },
  );

  await t.test(
    'a schedule copies only to queues in the same branch',
    async () => {
      assert.deepEqual(
        await queues.copySchedule(user.id, tenant, queue.id, [sibling.id]),
        { updated: 1 },
      );
      const copied = await queues.get(tenant, sibling.id);
      assert.equal(copied.autoSchedule, true);
      assert.deepEqual(copied.weeklyHours, weeklyHours);
      await assert.rejects(
        queues.copySchedule(user.id, tenant, queue.id, [elsewhere.id]),
        { status: 404 },
      );
      assert.equal(
        (await queues.get(tenant, elsewhere.id)).autoSchedule,
        false,
      );
    },
  );

  await t.test(
    'opening on a closed day is walk-ins only unless staff choose online',
    async () => {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(
        new Date(),
      );
      await queues.setSpecialDays(user.id, tenant, sibling.id, {
        from: today,
        to: today,
        slots: [],
      });
      const walkIns = await queues.openSession(user.id, tenant, sibling.id);
      assert.equal(walkIns.onlineBooking, false);
      const audit = await prisma.auditLog.findFirst({
        where: {
          organizationId,
          entityId: walkIns.id,
          action: 'queue_session.opened',
        },
      });
      assert.equal(audit.metadata.openedOnClosedDay, true);
      await queues.changeSession(user.id, tenant, walkIns.id, 'CLOSE');
      const both = await queues.openSession(
        user.id,
        tenant,
        sibling.id,
        undefined,
        true,
      );
      assert.equal(both.onlineBooking, true);
      await queues.changeSession(user.id, tenant, both.id, 'CLOSE');
      // A manual session on a normal day takes online bookings as before.
      const normal = await queues.openSession(user.id, tenant, elsewhere.id);
      assert.equal(normal.onlineBooking, true);
    },
  );
});
