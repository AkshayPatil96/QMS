import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { ConfigService } from '@nestjs/config';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';

test('patients who agree get each WhatsApp message once', async (t) => {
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
    WHATSAPP_MODE: 'test',
    WHATSAPP_SENDER_NAME: 'QMS Updates',
  });
  const { createApp } = await import('../dist/main.js');
  const load = async (path, name) =>
    (await import(`../dist/modules/${path}.js`))[name];
  const app = await createApp();
  const prisma = app.get(PRISMA);
  const queues = app.get(await load('queues/queues.service', 'QueuesService'));
  const tokens = app.get(await load('queues/tokens.service', 'TokensService'));
  const publicQueues = app.get(
    await load('queues/public-queue.service', 'PublicQueueService'),
  );
  const AlertsService = await load(
    'notifications/whatsapp-alerts.service',
    'WhatsAppAlertsService',
  );
  const { trackingCredential } =
    await import('../dist/modules/queues/tracking.js');
  const alerts = app.get(AlertsService);
  const config = app.get(ConfigService);
  // A second server, with its own idea of what is running.
  const otherAlerts = new AlertsService(prisma, config);

  const key = randomUUID();
  const organizationIds = [];
  const phones = [];
  const user = await prisma.user.create({
    data: {
      email: `whatsapp-${key}@example.test`,
      firstName: 'Rita',
      lastName: 'Desk',
      passwordHash: 'unused',
    },
  });
  t.after(async () => {
    const where = { where: { organizationId: { in: organizationIds } } };
    try {
      await prisma.$transaction([
        prisma.whatsappStop.deleteMany({ where: { phone: { in: phones } } }),
        prisma.whatsappMessage.deleteMany(where),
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
        prisma.businessSettings.deleteMany(where),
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

  let number = 0;
  // Ten digits that no other run used, so a STOP never meets old data.
  const phone = () => {
    number += 1;
    const typed = `9${String(Date.now()).slice(-7)}${String(number).padStart(2, '0')}`;
    phones.push(`+91${typed}`);
    return typed;
  };
  const whatsapp = (messageLimit = 3000) => [
    { feature: 'TOKENS' },
    { feature: 'WHATSAPP', messageLimit },
  ];

  async function makeClinic(features, { requiresCheckIn = false } = {}) {
    const slug = `whatsapp-${randomUUID()}`;
    const { id: organizationId } = await prisma.organization.create({
      data: {
        name: 'Message Clinic',
        slug,
        businessCategory: 'HEALTHCARE',
        email: 'whatsapp@example.test',
        phone: '0000000000',
        settings: { create: {} },
        subscription: { create: { features: { create: features } } },
      },
    });
    organizationIds.push(organizationId);
    await prisma.membership.create({
      data: { organizationId, userId: user.id, role: 'OWNER' },
    });
    const { id: branchId } = await prisma.branch.create({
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
    const { id: serviceId } = await prisma.service.create({
      data: { organizationId, name: 'OPD', defaultDurationMinutes: 10 },
    });
    const { id: providerId } = await prisma.serviceProvider.create({
      data: {
        organizationId,
        firstName: 'Asha',
        lastName: 'Rao',
        displayName: 'Dr. Rao',
      },
    });
    const offering = { organizationId, branchId, serviceId };
    await prisma.branchService.create({ data: offering });
    await prisma.providerAssignment.create({
      data: { ...offering, providerId },
    });
    const tenant = { organizationId, role: 'OWNER', branchIds: null };
    const queue = await queues.create(user.id, tenant, {
      branchId,
      serviceId,
      name: 'OPD',
      tokenPrefix: 'W',
      allowPublicBooking: true,
      requiresCheckIn,
    });
    const session = await queues.openSession(user.id, tenant, queue.id);
    const walkIn = (input = {}) =>
      tokens.issue(user.id, tenant, session.id, randomUUID(), {
        customerName: 'Patient',
        checkIn: true,
        ...input,
      });
    return {
      organizationId,
      session,
      walkIn,
      snapshot: () => queues.snapshot(tenant, session.id),
      agree: (input) =>
        walkIn({ whatsapp: true, customerPhone: phone(), ...input }),
      act: (id, action, extra) =>
        tokens.change(user.id, tenant, session.id, id, { action, ...extra }),
      setSession: (action) =>
        queues.changeSession(user.id, tenant, session.id, action),
      listing: () => publicQueues.listing(slug),
      book: (input) =>
        publicQueues.book(slug, randomUUID(), {
          queueId: queue.id,
          sessionId: session.id,
          customerName: 'Online patient',
          customerPhone: phone(),
          ...input,
        }),
      async callNext() {
        const { revision } = await queues.snapshot(tenant, session.id);
        const { token } = await tokens.callNext(user.id, tenant, session.id, {
          providerId,
          revision,
        });
        return token;
      },
    };
  }
  // What a token was sent, or why not, in the order of the visit.
  const messages = async ({ id }) =>
    (
      await prisma.whatsappMessage.findMany({
        where: { tokenId: id },
        orderBy: { kind: 'asc' },
      })
    ).map(({ kind, status, reason }) =>
      [kind, status, reason].filter(Boolean).join(' '),
    );
  const row = (id) => prisma.token.findUniqueOrThrow({ where: { id } });

  await t.test('a visit gives three messages, each one once', async () => {
    const clinic = await makeClinic(whatsapp());
    assert.equal((await clinic.snapshot()).whatsapp, true);
    for (let i = 0; i < 4; i += 1) await clinic.walkIn();
    const token = await clinic.agree();
    assert.equal(token.whatsapp, true);
    await Promise.all([alerts.tick(), otherAlerts.tick()]);
    assert.deepEqual(await messages(token), ['CONFIRMED SENT']);

    const first = await clinic.callNext();
    await Promise.all([alerts.tick(), otherAlerts.tick()]);
    assert.deepEqual(await messages(token), ['CONFIRMED SENT', 'NEAR SENT']);
    // Nobody else agreed, so nobody else gets anything.
    assert.equal(
      await prisma.whatsappMessage.count({
        where: {
          organizationId: clinic.organizationId,
          tokenId: { not: token.id },
        },
      }),
      0,
    );

    await clinic.act(first.id, 'CANCEL', { reason: 'LEFT' });
    for (let i = 0; i < 3; i += 1) {
      const { id } = await clinic.callNext();
      await clinic.act(id, 'CANCEL', { reason: 'LEFT' });
    }
    assert.equal((await clinic.callNext()).id, token.id);
    await alerts.tick();
    await clinic.act(token.id, 'RECALL');
    await alerts.tick();
    // Back in line and called again: every message was already sent.
    await clinic.act(token.id, 'SKIP');
    await clinic.act(token.id, 'REQUEUE');
    await alerts.tick();
    await clinic.callNext();
    await alerts.tick();
    const all = ['CONFIRMED SENT', 'NEAR SENT', 'CALLED SENT'];
    assert.deepEqual(await messages(token), all);
    const { attempts, sentAt } = await prisma.whatsappMessage.findFirstOrThrow({
      where: { tokenId: token.id, kind: 'CALLED' },
    });
    assert.equal(attempts, 1);
    assert.ok(sentAt);
  });

  await t.test('a queue without changes is not checked again', async () => {
    const clinic = await makeClinic(whatsapp());
    const token = await clinic.agree();
    await alerts.tick();
    const { revision, alertsRevision } =
      await prisma.queueSession.findUniqueOrThrow({
        where: { id: clinic.session.id },
      });
    assert.equal(alertsRevision, revision);
    // Near was skipped, because the confirmation already said it.
    assert.deepEqual(await messages(token), [
      'CONFIRMED SENT',
      'NEAR SKIPPED ALREADY_NEAR',
    ]);
  });

  await t.test('walk-ins who agree get a private tracking page', async () => {
    const clinic = await makeClinic(whatsapp());
    const token = await clinic.agree();
    const saved = await row(token.id);
    assert.equal(saved.whatsappPhone, `+91${saved.customerPhone}`);
    const link = trackingCredential(
      config.get('PUBLIC_TRACKING_KEYS'),
      token.id,
      saved.trackingKeyVersion,
    );
    const tracked = await publicQueues.track(`Bearer ${link}`);
    assert.equal(tracked.displayLabel, token.displayLabel);
    assert.equal(tracked.ahead, 0);
    // Staff never see the patient's private link.
    assert.doesNotMatch(JSON.stringify(token), new RegExp(link));

    const plain = await clinic.walkIn({ customerPhone: phone() });
    assert.equal(plain.whatsapp, false);
    assert.equal((await row(plain.id)).trackingKeyHash, null);
  });

  await t.test('online patients agree while booking', async () => {
    const clinic = await makeClinic(whatsapp());
    assert.equal((await clinic.listing()).whatsapp, 'QMS Updates');
    assert.equal((await clinic.book({ whatsapp: true })).whatsapp, true);
    assert.equal((await clinic.book()).whatsapp, false);
    for (const customerPhone of [null, '12345678', '919876543210'])
      await assert.rejects(clinic.book({ whatsapp: true, customerPhone }), {
        status: 400,
      });
    await alerts.tick();
    assert.equal(
      await prisma.whatsappMessage.count({
        where: { organizationId: clinic.organizationId, status: 'SENT' },
      }),
      1,
    );
  });

  await t.test('a retry with the same key gives the same token', async () => {
    const clinic = await makeClinic(whatsapp());
    const tenant = {
      organizationId: clinic.organizationId,
      role: 'OWNER',
      branchIds: null,
    };
    const issuanceKey = randomUUID();
    const input = { customerName: 'Patient', customerPhone: phone() };
    const issue = (agreed) =>
      tokens.issue(user.id, tenant, clinic.session.id, issuanceKey, {
        ...input,
        whatsapp: agreed,
      });
    const { id } = await issue(true);
    assert.equal((await issue(true)).id, id);
    await assert.rejects(issue(false), { status: 409 });
  });

  await t.test('without the add-on the token is given quietly', async () => {
    const clinic = await makeClinic([{ feature: 'TOKENS' }]);
    assert.equal((await clinic.listing()).whatsapp, null);
    assert.equal((await clinic.snapshot()).whatsapp, false);
    const token = await clinic.agree();
    assert.equal(token.whatsapp, false);
    assert.equal((await row(token.id)).whatsappPhone, null);
    await alerts.tick();
    assert.deepEqual(await messages(token), []);
  });

  await t.test('agreed tokens keep their messages without it', async () => {
    const clinic = await makeClinic(whatsapp());
    const token = await clinic.agree();
    await prisma.subscriptionFeature.delete({
      where: {
        organizationId_feature: {
          organizationId: clinic.organizationId,
          feature: 'WHATSAPP',
        },
      },
    });
    await clinic.callNext();
    await alerts.tick();
    assert.deepEqual(await messages(token), ['CALLED SENT']);
  });

  await t.test('news that is no longer true is not sent', async () => {
    const clinic = await makeClinic(whatsapp());
    const pending = async (token, kind, createdAt = new Date()) =>
      prisma.whatsappMessage.create({
        data: {
          organizationId: clinic.organizationId,
          tokenId: token.id,
          kind,
          createdAt,
        },
      });
    const cancelled = await clinic.agree();
    await pending(cancelled, 'NEAR');
    await clinic.act(cancelled.id, 'CANCEL', { reason: 'LEFT' });

    const late = await clinic.agree();
    await pending(late, 'NEAR', new Date(Date.now() - 121_000));

    const off = await clinic.agree();
    await pending(off, 'NEAR');
    await prisma.token.update({
      where: { id: off.id },
      data: { whatsappOffAt: new Date() },
    });

    const stopped = await clinic.agree();
    await prisma.whatsappStop.create({
      data: { phone: (await row(stopped.id)).whatsappPhone },
    });
    await alerts.tick();
    assert.deepEqual(await messages(cancelled), ['NEAR SKIPPED NOT_NEEDED']);
    assert.deepEqual(await messages(late), ['NEAR SKIPPED TOO_LATE']);
    assert.deepEqual(await messages(off), ['NEAR SKIPPED TURNED_OFF']);
    assert.deepEqual(await messages(stopped), [
      'CONFIRMED SKIPPED STOPPED',
      'NEAR SKIPPED ALREADY_NEAR',
    ]);
  });

  await t.test('an outage never leads to late messages', async () => {
    const clinic = await makeClinic(whatsapp());
    const called = await clinic.agree();
    await clinic.callNext();
    for (let i = 0; i < 4; i += 1) await clinic.walkIn();
    const waiting = await clinic.agree();
    await alerts.tick(new Date(Date.now() + 121_000));
    assert.deepEqual(await messages(called), []);
    assert.deepEqual(await messages(waiting), []);
  });

  await t.test('a paused queue holds back "turn is near"', async () => {
    const clinic = await makeClinic(whatsapp());
    const others = [];
    for (let i = 0; i < 4; i += 1) others.push(await clinic.walkIn());
    const token = await clinic.agree();
    await alerts.tick();
    await clinic.setSession('PAUSE');
    await clinic.act(others[0].id, 'CANCEL', { reason: 'LEFT' });
    await alerts.tick();
    assert.deepEqual(await messages(token), ['CONFIRMED SENT']);
    await clinic.setSession('RESUME');
    await alerts.tick();
    assert.deepEqual(await messages(token), ['CONFIRMED SENT', 'NEAR SENT']);
  });

  await t.test('patients who have not arrived are told to come', async () => {
    const clinic = await makeClinic(whatsapp(), { requiresCheckIn: true });
    for (let i = 0; i < 4; i += 1) await clinic.walkIn();
    const token = await clinic.agree({ checkIn: false });
    await alerts.tick();
    await clinic.callNext();
    await alerts.tick();
    assert.deepEqual(await messages(token), ['CONFIRMED SENT', 'NEAR SENT']);
  });

  await t.test('a session of an earlier day sends nothing', async () => {
    const clinic = await makeClinic(whatsapp());
    const token = await clinic.agree();
    await prisma.queueSession.update({
      where: { id: clinic.session.id },
      data: { serviceDate: new Date('2026-01-05') },
    });
    await alerts.tick();
    assert.deepEqual(await messages(token), []);
  });

  await t.test(
    'messages stop at the monthly limit, tokens do not',
    async () => {
      const clinic = await makeClinic(whatsapp(1));
      const other = await makeClinic(whatsapp(1));
      const first = await clinic.agree();
      await alerts.tick();
      // Last month does not count.
      await prisma.whatsappMessage.updateMany({
        where: { tokenId: first.id },
        data: { createdAt: new Date(Date.now() - 32 * 86_400_000) },
      });
      const second = await clinic.agree();
      await alerts.tick();
      const third = await clinic.agree();
      const elsewhere = await other.agree();
      await alerts.tick();
      const near = 'NEAR SKIPPED ALREADY_NEAR';
      assert.deepEqual(await messages(second), ['CONFIRMED SENT', near]);
      assert.deepEqual(await messages(third), [
        'CONFIRMED SKIPPED LIMIT',
        near,
      ]);
      assert.deepEqual(await messages(elsewhere), ['CONFIRMED SENT', near]);
      assert.equal((await clinic.callNext()).id, first.id);
    },
  );

  await t.test('the clinic chooses the messages', async () => {
    const clinic = await makeClinic(whatsapp());
    await prisma.businessSettings.update({
      where: { organizationId: clinic.organizationId },
      data: { whatsappConfirmed: false, whatsappNearCount: 1 },
    });
    await clinic.walkIn();
    await clinic.walkIn();
    const token = await clinic.agree();
    await alerts.tick();
    assert.deepEqual(await messages(token), []);
    await clinic.callNext();
    await alerts.tick();
    assert.deepEqual(await messages(token), ['NEAR SENT']);
  });
});
