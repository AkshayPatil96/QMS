import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { ConfigService } from '@nestjs/config';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { fakeMeta } from './fake-meta.mjs';

const { fetch } = globalThis;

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
    WHATSAPP_PHONE_NUMBER_ID: '12345678',
    WHATSAPP_ACCESS_TOKEN: 'meta-token',
    WHATSAPP_APP_SECRET: 'app-secret-of-the-pretend-meta',
    WHATSAPP_WEBHOOK_TOKEN: 'webhook-token-of-the-tests',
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
  const otherAlerts = new AlertsService(prisma, config, publicQueues);
  await app.listen(0);
  const webhook = `http://127.0.0.1:${app.getHttpServer().address().port}/api/v1/whatsapp/webhook`;
  const meta = fakeMeta();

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
      meta.restore();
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

  // From here on, messages go to the pretend Meta.
  const near = 'NEAR SKIPPED ALREADY_NEAR';
  const saved = (token, kind = 'CONFIRMED') =>
    prisma.whatsappMessage.findFirstOrThrow({
      where: { tokenId: token.id, kind },
    });
  const sentTo = async (token) => {
    const to = (await row(token.id)).whatsappPhone.slice(1);
    return meta.received.filter((message) => message.to === to);
  };
  const post = (value, { secret = env.WHATSAPP_APP_SECRET, number } = {}) => {
    const body = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: '1',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { phone_number_id: number ?? '12345678' },
                ...value,
              },
            },
          ],
        },
      ],
    });
    const hash = createHmac('sha256', secret).update(body).digest('hex');
    return fetch(webhook, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Hub-Signature-256': `sha256=${hash}`,
      },
      body,
    });
  };
  const update = async (message, status, extra) => {
    const { status: answer } = await post({
      statuses: [
        {
          id: message.id,
          status,
          timestamp: '1798600000',
          biz_opaque_callback_data: message.biz_opaque_callback_data,
          recipient_user_id: `IN.${message.to}`,
          ...extra,
        },
      ],
    });
    assert.equal(answer, 200);
  };
  const reply = (body, from, at = Date.now()) =>
    post({
      messages: [
        {
          id: 'wamid.reply',
          type: 'text',
          timestamp: String(Math.floor(at / 1000)),
          text: { body },
          ...from,
        },
      ],
    });

  await t.test('test mode sends nothing but listens to STOP', async () => {
    assert.equal(meta.received.length, 0);
    const from = `91${phone()}`;
    assert.equal((await reply('STOP', { from })).status, 200);
    const where = { phone: `+${from}` };
    assert.equal(await prisma.whatsappStop.count({ where }), 1);
    config.set('WHATSAPP_MODE', 'live');
  });

  await t.test('two servers send one message with its facts', async () => {
    const clinic = await makeClinic(whatsapp());
    await prisma.businessSettings.update({
      where: { organizationId: clinic.organizationId },
      data: { whatsappLanguage: 'mr' },
    });
    await clinic.walkIn();
    const token = await clinic.agree();
    await Promise.all([alerts.tick(), otherAlerts.tick()]);
    await Promise.all([alerts.tick(), otherAlerts.tick()]);
    const [message, ...more] = await sentTo(token);
    assert.equal(more.length, 0);
    const { id, status, senderId, providerMessageId } = await saved(token);
    assert.deepEqual(
      { status, senderId, providerMessageId },
      {
        status: 'SENT',
        senderId: '12345678',
        providerMessageId: message.id,
      },
    );
    assert.equal(message.biz_opaque_callback_data, `${id}.1`);
    assert.equal(message.template.name, 'token_confirmed');
    assert.equal(message.template.language.code, 'mr');
    const [body, button] = message.template.components;
    assert.deepEqual(
      body.parameters.map(({ text }) => text),
      ['Message Clinic', token.displayLabel, '1'],
    );
    const link = button.parameters[0].text;
    const tracked = await publicQueues.track(`Bearer ${link}`);
    assert.equal(tracked.displayLabel, token.displayLabel);
    assert.doesNotMatch(JSON.stringify(message), /Patient|OPD|Rao/);
  });

  await t.test('a refusal is tried again, a lost answer is not', async () => {
    const clinic = await makeClinic(whatsapp());
    const start = Date.now();
    const tick = (seconds) => alerts.tick(new Date(start + seconds * 1000));
    const refused = await clinic.agree();
    meta.next = [130429, 'down'];
    await tick(1);
    assert.deepEqual(await messages(refused), ['CONFIRMED PENDING', near]);
    // Not at once, but after 10 and then 20 seconds.
    await tick(5);
    assert.equal(meta.next.length, 1);
    await tick(12);
    assert.equal(meta.next.length, 0);
    assert.deepEqual(await messages(refused), ['CONFIRMED PENDING', near]);
    await tick(33);
    assert.deepEqual(await messages(refused), ['CONFIRMED SENT', near]);
    assert.equal((await saved(refused)).attempts, 3);

    const hopeless = await clinic.agree();
    meta.next = [131026];
    await tick(40);
    await tick(80);
    assert.deepEqual(await messages(hopeless), [
      'CONFIRMED FAILED NOT_ON_WHATSAPP',
      near,
    ]);
    assert.equal((await sentTo(hopeless)).length, 1);

    const busy = await clinic.agree();
    meta.next = [131016, 131016, 131016];
    for (const seconds of [41, 52, 73, 100]) await tick(seconds);
    assert.deepEqual(await messages(busy), [
      'CONFIRMED FAILED META_131016',
      near,
    ]);
    assert.equal((await sentTo(busy)).length, 3);

    for (const accident of ['lost', 'garbled']) {
      const token = await clinic.agree();
      meta.next = [accident];
      await tick(42);
      await tick(110);
      assert.equal((await saved(token)).status, 'UNCONFIRMED');
      const [message, ...more] = await sentTo(token);
      assert.equal(more.length, 0);
      // Meta did send it, and says so later.
      await update(message, 'delivered');
      const { status, providerMessageId } = await saved(token);
      assert.equal(status, 'DELIVERED');
      assert.equal(providerMessageId, message.id);
    }
  });

  await t.test('a message left behind by a crash is not repeated', async () => {
    const clinic = await makeClinic(whatsapp());
    const token = await clinic.agree();
    await prisma.whatsappMessage.create({
      data: {
        organizationId: clinic.organizationId,
        tokenId: token.id,
        kind: 'CONFIRMED',
        status: 'SENDING',
        attempts: 1,
      },
    });
    await alerts.tick();
    assert.equal((await saved(token)).status, 'SENDING');
    await alerts.tick(new Date(Date.now() + 61_000));
    assert.equal((await saved(token)).status, 'UNCONFIRMED');
    const names = (await sentTo(token)).map(({ template }) => template.name);
    assert.deepEqual(names, ['turn_is_near']);
  });

  await t.test('the limit holds when many messages go together', async () => {
    const clinic = await makeClinic(whatsapp(2));
    const agreed = [];
    for (let i = 0; i < 4; i += 1) agreed.push(await clinic.agree());
    await alerts.tick();
    const statuses = [];
    for (const token of agreed) statuses.push((await saved(token)).status);
    assert.deepEqual(statuses.sort(), ['SENT', 'SENT', 'SKIPPED', 'SKIPPED']);
  });

  await t.test('tokens are given and called while Meta is down', async () => {
    const clinic = await makeClinic(whatsapp());
    const token = await clinic.agree();
    meta.next = ['down', 'down'];
    await alerts.tick();
    assert.equal((await clinic.callNext()).id, token.id);
    await alerts.tick();
    assert.equal(meta.next.length, 0);
    assert.equal((await saved(token, 'CALLED')).status, 'PENDING');
  });

  await t.test('a status only moves forward', async () => {
    const clinic = await makeClinic(whatsapp());
    const token = await clinic.agree();
    await alerts.tick();
    const [message] = await sentTo(token);
    const status = async () => (await saved(token)).status;
    // The same news without our reference, as for a message of an older version.
    await update(message, 'delivered', { biz_opaque_callback_data: undefined });
    assert.equal(await status(), 'DELIVERED');
    await update(message, 'read');
    for (const old of ['delivered', 'sent', 'failed', 'read', 'played'])
      await update(message, old);
    assert.equal(await status(), 'READ');

    const failing = await clinic.agree();
    await alerts.tick();
    const [other] = await sentTo(failing);
    const errors = [{ code: 131026, title: 'x' }];
    // News about an attempt that is no longer the current one.
    await update(other, 'failed', {
      errors,
      biz_opaque_callback_data: `${(await saved(failing)).id}.9`,
    });
    assert.equal((await saved(failing)).status, 'SENT');
    await update(other, 'failed', { errors });
    assert.deepEqual(await messages(failing), [
      'CONFIRMED FAILED NOT_ON_WHATSAPP',
      near,
    ]);
  });

  await t.test('STOP works at every clinic until START', async () => {
    const clinics = [
      await makeClinic(whatsapp()),
      await makeClinic(whatsapp()),
    ];
    const customerPhone = phone();
    const from = `91${customerPhone}`;
    const stopped = () =>
      prisma.whatsappStop.count({ where: { phone: `+${from}` } });
    const first = await clinics[0].agree({ customerPhone });
    await alerts.tick();
    const [message] = await sentTo(first);
    await update(message, 'delivered');

    const at = Date.now();
    await reply('Please help', { from }, at);
    assert.equal(await stopped(), 0);
    await reply(' stop. ', { from: `+${from}` }, at);
    assert.equal(await stopped(), 1);
    await clinics[0].callNext();
    const second = await clinics[1].agree({ customerPhone });
    await alerts.tick();
    assert.equal((await saved(first, 'CALLED')).reason, 'STOPPED');
    assert.equal((await saved(second)).reason, 'STOPPED');

    // An old START that arrives late changes nothing.
    await reply('START', { from }, at - 60_000);
    assert.equal(await stopped(), 1);
    await reply('Start', { from }, at + 60_000);
    assert.equal(await stopped(), 0);
    await clinics[1].callNext();
    await alerts.tick();
    assert.equal((await saved(second, 'CALLED')).status, 'SENT');

    // People with a username may arrive without their number.
    await reply('STOP', { from_user_id: 'IN.unknown' }, at + 120_000);
    assert.equal(await stopped(), 0);
    await reply('STOP', { from_user_id: `IN.${from}` }, at + 120_000);
    assert.equal(await stopped(), 1);
  });

  await t.test('only Meta can use the webhook', async () => {
    const from = `91${phone()}`;
    const stop = {
      messages: [{ from, timestamp: '1798600000', text: { body: 'STOP' } }],
    };
    const wrong = { secret: 'another-secret-of-somebody' };
    assert.equal((await post(stop, wrong)).status, 403);
    const unsigned = await fetch(webhook, { method: 'POST', body: '{}' });
    assert.equal(unsigned.status, 403);
    // Meta can send the news of another number of ours to the same address.
    assert.equal((await post(stop, { number: '999' })).status, 200);
    const where = { where: { phone: `+${from}` } };
    assert.equal(await prisma.whatsappStop.count(where), 0);
    // A large batch, and news of a kind we do not know.
    const statuses = Array.from({ length: 1000 }, (_, i) => ({
      id: `wamid.${i}`,
      status: 'played',
      padding: 'x'.repeat(200),
    }));
    assert.equal((await post({ ...stop, statuses })).status, 200);
    assert.equal(await prisma.whatsappStop.count(where), 1);
    assert.equal((await post({ messages: 'odd' })).status, 200);

    const check = (token, mode = 'subscribe') =>
      fetch(
        `${webhook}?hub.mode=${mode}&hub.challenge=<b>1</b>&hub.verify_token=${token}`,
      );
    const answer = await check(env.WHATSAPP_WEBHOOK_TOKEN);
    assert.equal(answer.status, 200);
    assert.match(answer.headers.get('content-type'), /^text\/plain/);
    assert.equal(await answer.text(), '<b>1</b>');
    assert.equal((await check('wrong')).status, 403);
    assert.equal((await check(env.WHATSAPP_WEBHOOK_TOKEN, 'x')).status, 403);
  });
});
