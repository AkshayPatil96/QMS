import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { bootstrapAdmin } from '../dist/modules/auth/bootstrap-admin.js';
import { hashPassword } from '../dist/modules/auth/password.js';

const day = (offset) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

test('a platform administrator manages plans and payments', async (t) => {
  assert.ok(env.QMS_TEST_DATABASE_URL && env.QMS_TEST_REDIS_URL);
  const database = new URL(env.QMS_TEST_DATABASE_URL);
  assert.equal(database.pathname, '/qms_test');
  const origin = 'http://localhost:3000';
  Object.assign(env, {
    NODE_ENV: 'test',
    DATABASE_URL: database.href,
    REDIS_URL: env.QMS_TEST_REDIS_URL,
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    CORS_ORIGINS: origin,
  });
  const { createApp } = await import('../dist/main.js');
  const app = await createApp();
  const prisma = app.get(PRISMA);
  const key = randomUUID();
  const adminEmail = `platform-${key}@example.test`;
  const ownerEmail = `owner-${key}@example.test`;
  const deskEmail = `desk-${key}@example.test`;
  const ids = [];
  t.after(async () => {
    const where = { where: { organizationId: { in: ids } } };
    const users = { email: { in: [adminEmail, ownerEmail, deskEmail] } };
    try {
      await prisma.$transaction([
        prisma.auditLog.deleteMany(where),
        prisma.auditLog.deleteMany({ where: { actor: users } }),
        prisma.subscriptionPayment.deleteMany(where),
        prisma.subscription.deleteMany(where),
        prisma.membership.deleteMany(where),
        prisma.branch.deleteMany(where),
        prisma.organization.deleteMany({ where: { id: { in: ids } } }),
        prisma.refreshSession.deleteMany({ where: { user: users } }),
        prisma.user.deleteMany({ where: users }),
      ]);
    } finally {
      await app.close();
    }
  });

  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const send = async (cookie, method, path, body) => {
    const response = await fetch(`${base}/${path}`, {
      method,
      headers: {
        Origin: origin,
        ...(cookie && { Cookie: cookie }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
    const text = await response.text();
    return {
      status: response.status,
      cacheControl: response.headers.get('Cache-Control'),
      cookies: response.headers.getSetCookie(),
      body: text ? JSON.parse(text) : undefined,
    };
  };
  const signIn = async (email, password) => {
    const { status, cookies } = await send(undefined, 'POST', 'auth/login', {
      email,
      password,
    });
    assert.equal(status, 204);
    return cookies
      .find((cookie) => cookie.startsWith('qms_access='))
      .split(';', 1)[0];
  };
  const password = randomBytes(24).toString('base64url');
  await bootstrapAdmin(prisma, adminEmail, password);
  const passwordHash = await hashPassword(password);
  const [owner, desk] = await Promise.all(
    [ownerEmail, deskEmail].map((email) =>
      prisma.user.create({
        data: { email, firstName: 'Demo', lastName: 'Staff', passwordHash },
      }),
    ),
  );
  const adminCookie = await signIn(adminEmail, password);
  const ownerCookie = await signIn(ownerEmail, password);
  const deskCookie = await signIn(deskEmail, password);
  const admin = (method, path, body) => send(adminCookie, method, path, body);

  const makeClinic = async (name, subscription) => {
    const { id } = await prisma.organization.create({
      data: {
        name: `${name} ${key}`,
        slug: `${name.toLowerCase()}-${key}`,
        businessCategory: 'HEALTHCARE',
        email: 'plan@example.test',
        phone: '0000000000',
        memberships: { create: { userId: owner.id, role: 'OWNER' } },
        ...(subscription && { subscription: { create: subscription } }),
      },
    });
    ids.push(id);
    return id;
  };
  const addBranch = (organizationId, slug, status = 'ACTIVE') =>
    prisma.branch.create({
      data: {
        organizationId,
        name: slug,
        slug,
        status,
        addressLine1: '1 Main Road',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
      },
    });
  const tokens = (extra) => ({ feature: 'TOKENS', pricePaise: 0, ...extra });
  const clinic = await makeClinic('Clinic', {
    features: { create: tokens({ pricePaise: 99900 }) },
    basePricePaise: 50000,
    extraBranchPricePaise: 20000,
  });
  await addBranch(clinic, 'main');
  await addBranch(clinic, 'second');
  await addBranch(clinic, 'closed', 'INACTIVE');
  const other = await makeClinic('Other', { activeUntil: new Date(day(3)) });
  const missing = await makeClinic('Missing');
  const at = (id) => `admin/organizations/${id}`;
  const get = async (id) => {
    const { status, cacheControl, body } = await admin(
      'GET',
      `${at(id)}/subscription`,
    );
    assert.equal(status, 200);
    assert.equal(cacheControl, 'no-store');
    return body;
  };
  const audits = (organizationId, action) =>
    prisma.auditLog.findMany({
      where: { organizationId, action },
      orderBy: { createdAt: 'desc' },
    });
  const payment = (extra) => ({
    amountPaise: 169900,
    paidOn: day(0),
    method: 'UPI',
    reference: 'UPI-1',
    coversFrom: day(0),
    coversUntil: day(30),
    ...extra,
  });

  await t.test('only platform administrators reach these routes', async () => {
    for (const [method, path, body] of [
      ['GET', 'admin/subscriptions'],
      ['GET', `${at(clinic)}/subscription`],
      ['PUT', `${at(clinic)}/subscription`, { features: [], updatedAt: null }],
      ['POST', `${at(clinic)}/subscription/pause`],
      ['POST', `${at(clinic)}/subscription/resume`],
      ['GET', `${at(clinic)}/payments`],
      ['POST', `${at(clinic)}/payments`, payment()],
      [
        'POST',
        `${at(clinic)}/payments/${randomUUID()}/void`,
        { activeUntil: null },
      ],
    ]) {
      assert.equal((await send(undefined, method, path, body)).status, 401);
      const denied = await send(ownerCookie, method, path, body);
      assert.equal(denied.status, 403, `${method} ${path}`);
    }
    for (const path of ['subscription', 'payments'])
      assert.equal(
        (await admin('GET', `${at(randomUUID())}/${path}`)).status,
        404,
      );
  });

  await t.test('the monthly total counts active extra branches', async () => {
    const plan = await get(clinic);
    assert.equal(plan.activeBranches, 2);
    assert.equal(plan.monthlyTotalPaise, 99900 + 50000 + 20000);
    assert.deepEqual(plan.plan, {
      state: 'ACTIVE',
      features: ['TOKENS'],
      pausesOn: null,
    });
    assert.deepEqual(plan.features, [
      {
        feature: 'TOKENS',
        websiteTier: null,
        messageLimit: null,
        pricePaise: 99900,
        endsOn: null,
      },
    ]);
  });

  await t.test(
    'saving a plan replaces it and rejects a stale edit',
    async () => {
      const path = `${at(clinic)}/subscription`;
      const { updatedAt } = await get(clinic);
      for (const body of [
        { features: [tokens()] },
        { features: [tokens()], updatedAt: 'yesterday' },
        { features: [{ feature: 'WHATSAPP', pricePaise: 0 }], updatedAt },
        { features: [tokens(), tokens()], updatedAt },
        { features: [tokens({ messageLimit: 100 })], updatedAt },
        { features: [tokens()], updatedAt, graceDays: 91 },
        { features: [tokens()], updatedAt, activeUntil: '2027-02-30' },
        { updatedAt },
      ])
        assert.equal(
          (await admin('PUT', path, body)).status,
          400,
          JSON.stringify(body),
        );
      const edit = (pricePaise) =>
        admin('PUT', path, {
          features: [tokens({ pricePaise, endsOn: day(60) })],
          basePricePaise: 0,
          includedBranches: 2,
          extraBranchPricePaise: 20000,
          activeUntil: null,
          graceDays: 15,
          note: 'Agreed by phone',
          updatedAt,
        });
      const results = await Promise.all([edit(80000), edit(80000)]);
      assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
      const saved = await get(clinic);
      assert.equal(saved.monthlyTotalPaise, 80000);
      assert.equal(saved.graceDays, 15);
      assert.equal(saved.note, 'Agreed by phone');
      assert.equal(saved.features[0].endsOn, day(60));
      assert.notEqual(saved.updatedAt, updatedAt);

      const [entry, ...rest] = await audits(clinic, 'subscription.updated');
      assert.equal(rest.length, 0);
      assert.equal(entry.metadata.before.features[0].pricePaise, 99900);
      assert.equal(entry.metadata.after.features[0].pricePaise, 80000);
      assert.equal(entry.metadata.before.graceDays, 7);
      assert.equal(entry.metadata.after.graceDays, 15);
      assert.doesNotMatch(JSON.stringify(entry.metadata), /Agreed by phone/);
    },
  );

  await t.test('owners read their own plan without the note', async () => {
    const path = `organizations/${clinic}/subscription`;
    await prisma.membership.create({
      data: { organizationId: clinic, userId: desk.id, role: 'RECEPTIONIST' },
    });
    const own = await send(ownerCookie, 'GET', path);
    assert.equal(own.status, 200);
    assert.equal(own.cacheControl, 'no-store');
    const { note, ...expected } = await get(clinic);
    assert.equal(note, 'Agreed by phone');
    assert.deepEqual(own.body, expected);
    assert.equal((await send(undefined, 'GET', path)).status, 401);
    // Prices are for owners and admins, and only for their own clinic.
    assert.equal((await send(deskCookie, 'GET', path)).status, 403);
    assert.equal(
      (await send(deskCookie, 'GET', `organizations/${other}/subscription`))
        .status,
      403,
    );
  });

  await t.test('pausing by hand lasts until it is resumed', async () => {
    const set = (action) =>
      admin('POST', `${at(clinic)}/subscription/${action}`);
    const paused = await set('pause');
    assert.equal(paused.status, 200);
    assert.equal(paused.body.plan.state, 'PAUSED');
    // Repeating it keeps the first date and adds no second log entry.
    assert.equal((await set('pause')).body.pausedAt, paused.body.pausedAt);
    assert.equal((await audits(clinic, 'subscription.paused')).length, 1);
    const resumed = await set('resume');
    assert.equal(resumed.body.plan.state, 'ACTIVE');
    assert.equal(resumed.body.pausedAt, null);
    assert.equal((await audits(clinic, 'subscription.resumed')).length, 1);
  });

  await t.test('a payment extends the plan and never shortens it', async () => {
    const path = `${at(clinic)}/payments`;
    for (const extra of [
      { amountPaise: 0 },
      { amountPaise: 10.5 },
      { method: 'CARD' },
      { paidOn: null },
      { coversUntil: undefined },
      { coversFrom: '31-01-2027' },
      { coversFrom: day(31) },
      { note: 'unknown field' },
    ])
      assert.equal(
        (await admin('POST', path, payment(extra))).status,
        400,
        JSON.stringify(extra),
      );
    const first = await admin('POST', path, payment());
    assert.equal(first.status, 201);
    assert.equal(first.body.coversUntil, day(30));
    const plan = await get(clinic);
    assert.equal(plan.activeUntil, day(30));
    assert.equal(plan.nextPeriod.from, day(31));

    const late = await admin(
      'POST',
      path,
      payment({ coversFrom: day(-60), coversUntil: day(-30), method: 'BANK' }),
    );
    assert.equal(late.status, 201);
    assert.equal((await get(clinic)).activeUntil, day(30));

    const [entry] = (
      await audits(clinic, 'subscription.payment_recorded')
    ).slice(-1);
    assert.equal(entry.entityId, first.body.id);
    assert.equal(entry.metadata.before.activeUntil, null);
    assert.equal(entry.metadata.after.activeUntil, day(30));
    assert.equal(entry.metadata.payment.amountPaise, 169900);

    // Two at once are applied one after the other; the later date wins.
    await Promise.all(
      [61, 91].map((until) =>
        admin('POST', path, payment({ coversUntil: day(until) })),
      ),
    );
    assert.equal((await get(clinic)).activeUntil, day(91));
  });

  await t.test(
    'voiding keeps the entry and sets the confirmed date',
    async () => {
      const path = `${at(clinic)}/payments`;
      const { body: before } = await admin('GET', `${path}?limit=100`);
      assert.equal(before.total, 4);
      const [wrong] = before.items;
      assert.deepEqual(wrong.recordedBy, {
        firstName: 'Platform',
        lastName: 'Administrator',
      });
      const voidIt = (body, organizationId = clinic) =>
        admin('POST', `${at(organizationId)}/payments/${wrong.id}/void`, body);
      assert.equal((await voidIt({})).status, 400);
      assert.equal((await voidIt({ activeUntil: day(61) }, other)).status, 404);
      assert.equal((await get(other)).activeUntil, day(3));
      const done = await voidIt({ activeUntil: day(61) });
      assert.equal(done.status, 200);
      assert.ok(done.body.voidedAt);
      assert.equal((await get(clinic)).activeUntil, day(61));
      assert.equal((await voidIt({ activeUntil: null })).status, 409);
      assert.equal((await get(clinic)).activeUntil, day(61));
      const { body: after } = await admin('GET', `${path}?limit=100`);
      assert.equal(after.total, 4);
      const [entry] = await audits(clinic, 'subscription.payment_voided');
      assert.equal(entry.metadata.before.activeUntil, day(91));
      assert.equal(entry.metadata.after.activeUntil, day(61));
    },
  );

  await t.test('a one-time payment leaves the paid-until date', async () => {
    const path = `${at(clinic)}/payments`;
    const { activeUntil } = await get(clinic);
    const once = { coversFrom: undefined, coversUntil: undefined };
    for (const extra of [
      { ...once, coversFrom: day(0) },
      { ...once, coversUntil: day(200) },
    ])
      assert.equal(
        (await admin('POST', path, payment(extra))).status,
        400,
        JSON.stringify(extra),
      );
    const { status, body } = await admin('POST', path, payment(once));
    assert.equal(status, 201);
    assert.deepEqual([body.coversFrom, body.coversUntil], [null, null]);
    assert.equal((await get(clinic)).activeUntil, activeUntil);

    const voidIt = (input) => admin('POST', `${path}/${body.id}/void`, input);
    assert.equal((await voidIt({ activeUntil: null })).status, 400);
    const done = await voidIt({});
    assert.equal(done.status, 200);
    assert.ok(done.body.voidedAt);
    assert.equal((await get(clinic)).activeUntil, activeUntil);
    for (const action of ['recorded', 'voided']) {
      const [{ metadata }] = await audits(
        clinic,
        `subscription.payment_${action}`,
      );
      assert.equal(metadata.payment.coversUntil, null);
      assert.deepEqual(metadata.before, metadata.after);
    }
  });

  await t.test('the list shows who is due first', async () => {
    const overdue = await makeClinic('Overdue', {
      activeUntil: new Date(day(-20)),
      features: { create: tokens({ pricePaise: 70000 }) },
    });
    const closed = await makeClinic('Closed', {
      activeUntil: new Date(day(-90)),
    });
    await prisma.organization.update({
      where: { id: closed },
      data: { status: 'INACTIVE' },
    });
    const list = async (query) => {
      const { status, body } = await admin(
        'GET',
        `admin/subscriptions?limit=100${query}`,
      );
      assert.equal(status, 200);
      return body.items.filter(({ id }) => ids.includes(id));
    };
    const due = await list('&due=true');
    assert.deepEqual(
      due.map(({ id }) => id),
      [overdue, other],
    );
    assert.equal(due[0].plan.state, 'PAUSED');
    assert.equal(due[0].monthlyTotalPaise, 70000);
    assert.equal(due[1].plan.state, 'ACTIVE');
    assert.deepEqual(
      (await list('')).map(({ id }) => id),
      [closed, overdue, other, clinic, missing],
    );
    assert.equal(
      (await admin('GET', 'admin/subscriptions?due=maybe')).status,
      400,
    );
  });

  await t.test('an organization without a plan can be given one', async () => {
    const empty = await get(missing);
    assert.equal(empty.updatedAt, null);
    assert.deepEqual(empty.features, []);
    assert.equal(
      (await admin('POST', `${at(missing)}/subscription/pause`)).status,
      409,
    );
    assert.equal(
      (await admin('POST', `${at(missing)}/payments`, payment())).status,
      409,
    );
    const saved = await admin('PUT', `${at(missing)}/subscription`, {
      features: [tokens()],
      updatedAt: null,
    });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.plan.features, ['TOKENS']);
    assert.ok(saved.body.updatedAt);
  });

  await t.test('a website is added in a size and removed again', async () => {
    const path = `${at(missing)}/subscription`;
    const website = {
      feature: 'WEBSITE',
      websiteTier: 'HOME',
      pricePaise: 5000,
    };
    const save = async (...features) => {
      const { updatedAt } = await get(missing);
      return admin('PUT', path, { features, updatedAt });
    };
    assert.equal(
      (await save({ ...website, websiteTier: undefined })).status,
      400,
    );
    assert.equal((await save({ ...website, websiteTier: 'BIG' })).status, 400);
    const custom = await save({ ...website, websiteTier: 'CUSTOM' });
    assert.equal(custom.body.features[0].websiteTier, 'CUSTOM');
    assert.equal((await save(tokens({ websiteTier: 'HOME' }))).status, 400);
    const { body } = await save(tokens(), website);
    assert.deepEqual(
      body.features.map(({ feature, websiteTier }) => [feature, websiteTier]),
      [
        ['TOKENS', null],
        ['WEBSITE', 'HOME'],
      ],
    );
    assert.equal(body.monthlyTotalPaise, 5000);
    assert.deepEqual((await save(tokens())).body.plan.features, ['TOKENS']);
  });
});
