import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { mock, test } from 'node:test';
import { URL } from 'node:url';
import { Logger } from '@nestjs/common';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';

const dayMs = 86_400_000;
// Whole days from today, far enough from midnight in any timezone.
const daysAway = (days) => new Date(Date.now() + days * dayMs);

test('a plan decides what an organization can start, never what it can finish', async (t) => {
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
  const load = async (path, name) =>
    (await import(`../dist/modules/${path}.js`))[name];
  const app = await createApp();
  const prisma = app.get(PRISMA);
  const queues = app.get(await load('queues/queues.service', 'QueuesService'));
  const tokens = app.get(await load('queues/tokens.service', 'TokensService'));
  const scheduler = app.get(
    await load('queues/queue-scheduler.service', 'QueueSchedulerService'),
  );
  const publicQueues = app.get(
    await load('queues/public-queue.service', 'PublicQueueService'),
  );
  const rateCards = app.get(
    await load('organizations/rate-card.service', 'RateCardService'),
  );
  const memberships = app.get(
    await load('memberships/memberships.service', 'MembershipsService'),
  );

  const key = randomUUID();
  const organizationIds = [];
  const user = await prisma.user.create({
    data: {
      email: `plan-${key}@example.test`,
      firstName: 'Rita',
      lastName: 'Desk',
      passwordHash: 'unused',
    },
  });
  t.after(async () => {
    const where = { where: { organizationId: { in: organizationIds } } };
    try {
      await prisma.$transaction([
        prisma.auditLog.deleteMany(where),
        prisma.tokenEvent.deleteMany(where),
        prisma.token.deleteMany(where),
        prisma.queueSession.deleteMany(where),
        prisma.queue.deleteMany(where),
        prisma.providerAssignment.deleteMany(where),
        prisma.serviceProvider.deleteMany(where),
        prisma.branchService.deleteMany(where),
        prisma.service.deleteMany(where),
        prisma.membership.deleteMany(where),
        prisma.branch.deleteMany(where),
        prisma.subscription.deleteMany(where),
        prisma.organization.deleteMany({
          where: { id: { in: organizationIds } },
        }),
        prisma.user.deleteMany({ where: { id: user.id } }),
      ]);
    } finally {
      await app.close();
    }
  });

  const makeClinic = async (name, subscription) => {
    const organization = await prisma.organization.create({
      data: {
        name,
        slug: `${name.toLowerCase()}-${key}`,
        businessCategory: 'HEALTHCARE',
        email: 'plan@example.test',
        phone: '0000000000',
        ...(subscription && { subscription: { create: subscription } }),
      },
    });
    const organizationId = organization.id;
    organizationIds.push(organizationId);
    await prisma.membership.create({
      data: { organizationId, userId: user.id, role: 'OWNER' },
    });
    const branch = await prisma.branch.create({
      data: {
        organizationId,
        name: 'Main',
        slug: 'main',
        addressLine1: '1 Main Road',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
      },
    });
    const provider = await prisma.serviceProvider.create({
      data: {
        organizationId,
        firstName: 'Asha',
        lastName: 'Rao',
        displayName: 'Dr. Rao',
      },
    });
    const offering = async (serviceName) => {
      const service = await prisma.service.create({
        data: {
          organizationId,
          name: serviceName,
          defaultDurationMinutes: 10,
        },
      });
      const ids = { branchId: branch.id, serviceId: service.id };
      await prisma.branchService.create({ data: { organizationId, ...ids } });
      await prisma.providerAssignment.create({
        data: { organizationId, providerId: provider.id, ...ids },
      });
      return ids;
    };
    return {
      organizationId,
      slug: organization.slug,
      tenant: { organizationId, role: 'OWNER', branchIds: null },
      provider,
      opd: await offering('OPD'),
      xray: await offering('X-ray'),
    };
  };
  const makeQueue = ({ tenant }, offering, tokenPrefix) =>
    queues.create(user.id, tenant, {
      ...offering,
      name: `Queue ${tokenPrefix}`,
      tokenPrefix,
      allowPublicBooking: true,
    });
  const planOf = async ({ organizationId }) =>
    (await memberships.listActive(user.id)).find(
      ({ organization }) => organization.id === organizationId,
    ).plan;
  const tokensOn = { features: { create: { feature: 'TOKENS' } } };
  const paused = /plan is paused/;
  const notBought = /not part of your plan/;

  const clinic = await makeClinic('Paying', tokensOn);
  const { organizationId, tenant, provider, slug } = clinic;
  const setPlan = (data) =>
    prisma.subscription.update({ where: { organizationId }, data });
  const queue = await makeQueue(clinic, clinic.opd, 'A');
  const session = await queues.openSession(user.id, tenant, queue.id);
  const walkIn = (issuanceKey = randomUUID()) =>
    tokens.issue(user.id, tenant, session.id, issuanceKey, {
      customerName: 'Walk-in guest',
      providerId: provider.id,
    });
  const book = (bookingKey = randomUUID()) =>
    publicQueues.book(slug, bookingKey, {
      queueId: queue.id,
      sessionId: session.id,
      customerName: 'Online guest',
      providerId: provider.id,
    });
  const issuanceKey = randomUUID();
  const first = await walkIn(issuanceKey);
  await book();

  await t.test('grace keeps everything working', async () => {
    await setPlan({ activeUntil: daysAway(-3) });
    assert.equal((await planOf(clinic)).state, 'GRACE');
    assert.ok((await walkIn()).displayLabel);
    assert.equal((await publicQueues.listing(slug)).offerings.length, 1);
    assert.equal((await rateCards.rateCard(slug)).bookingAvailable, true);
  });

  await t.test('after grace nothing new can be started', async () => {
    await setPlan({ activeUntil: daysAway(-10) });
    const plan = await planOf(clinic);
    assert.equal(plan.state, 'PAUSED');
    assert.deepEqual(plan.features, ['TOKENS']);
    await assert.rejects(makeQueue(clinic, clinic.xray, 'B'), {
      status: 409,
      message: paused,
    });
    await assert.rejects(walkIn(), { status: 409, message: paused });
    // Patients are not told about the clinic's payments.
    await assert.rejects(book(), {
      status: 409,
      message: 'Public booking is unavailable',
    });
    assert.deepEqual((await publicQueues.listing(slug)).offerings, []);
    const card = await rateCards.rateCard(slug);
    assert.equal(card.bookingAvailable, false);
    assert.equal(card.services.length, 2);
    // A retry of a token given before the pause still returns it.
    assert.equal((await walkIn(issuanceKey)).id, first.id);
  });

  await t.test('patients already in line are served to the end', async () => {
    const waiting = await prisma.token.count({
      where: { sessionId: session.id, status: 'WAITING' },
    });
    assert.equal(waiting, 3);
    for (let served = 0; served < waiting; served += 1) {
      const { revision } = await prisma.queueSession.findUniqueOrThrow({
        where: { id: session.id },
      });
      const { token } = await tokens.callNext(user.id, tenant, session.id, {
        providerId: provider.id,
        revision,
      });
      for (const action of ['START', 'COMPLETE'])
        await tokens.change(user.id, tenant, session.id, token.id, { action });
    }
    const closed = await queues.changeSession(
      user.id,
      tenant,
      session.id,
      'CLOSE',
    );
    assert.equal(closed.status, 'CLOSED');
    await assert.rejects(queues.openSession(user.id, tenant, queue.id), {
      status: 409,
      message: paused,
    });
  });

  await t.test('a longer grace period brings the clinic back', async () => {
    await setPlan({ graceDays: 30 });
    assert.equal((await planOf(clinic)).state, 'GRACE');
    const reopened = await queues.openSession(user.id, tenant, queue.id);
    await queues.changeSession(user.id, tenant, reopened.id, 'CLOSE');
  });

  await t.test(
    'the scheduler closes a paused clinic’s session but opens none',
    async () => {
      const allDay = Array.from({ length: 7 }, () => [
        { open: '00:00', close: '23:59' },
      ]);
      await queues.update(user.id, tenant, queue.id, {
        autoSchedule: true,
        weeklyHours: allDay,
      });
      const openSessions = () =>
        prisma.queueSession.count({
          where: { organizationId, status: { in: ['OPEN', 'PAUSED'] } },
        });
      const warn = mock.method(Logger.prototype, 'warn', () => {});
      const ownWarnings = () =>
        warn.mock.calls.filter(({ arguments: [message] }) =>
          String(message).includes(queue.id),
        ).length;
      try {
        await setPlan({ pausedAt: new Date() });
        await scheduler.tick();
        assert.equal(await openSessions(), 0);
        assert.equal(ownWarnings(), 0, 'a paused clinic is not a failure');

        await setPlan({ pausedAt: null });
        await scheduler.tick();
        assert.equal(await openSessions(), 1);

        await setPlan({ pausedAt: new Date() });
        // The next day the old session ends and no new one opens.
        await scheduler.tick(daysAway(1));
        assert.equal(await openSessions(), 0);
        assert.equal(ownWarnings(), 0);
      } finally {
        warn.mock.restore();
        await setPlan({ pausedAt: null });
      }
    },
  );

  await t.test('without tokens the clinic keeps its profile only', async () => {
    for (const [name, subscription] of [
      ['Base', { features: undefined }],
      ['Missing', null],
    ]) {
      const base = await makeClinic(name, subscription);
      assert.deepEqual(await planOf(base), {
        state: 'ACTIVE',
        features: [],
        pausesOn: null,
      });
      await assert.rejects(makeQueue(base, base.opd, 'A'), {
        status: 409,
        message: notBought,
      });
      assert.deepEqual((await publicQueues.listing(base.slug)).offerings, []);
      const card = await rateCards.rateCard(base.slug);
      assert.equal(card.bookingAvailable, false);
      assert.equal(card.services.length, 2);
    }
    // One clinic's plan never changes another's.
    assert.deepEqual((await planOf(clinic)).features, ['TOKENS']);
  });

  await t.test('memberships carry the plan and nothing private', async () => {
    const [membership] = await memberships.listActive(user.id);
    assert.deepEqual(Object.keys(membership).sort(), [
      'allBranches',
      'organization',
      'plan',
      'role',
    ]);
    assert.deepEqual(Object.keys(membership.organization).sort(), [
      'businessCategory',
      'id',
      'name',
      'slug',
      'status',
    ]);
    assert.deepEqual(Object.keys(membership.plan).sort(), [
      'features',
      'pausesOn',
      'state',
    ]);
  });
});
