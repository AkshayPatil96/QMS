import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { bootstrapAdmin } from '../dist/modules/auth/bootstrap-admin.js';
import { verifyPassword } from '../dist/modules/auth/password.js';

test('platform onboarding is transactional and supports one-time owner setup and tenant status changes', async (t) => {
  assert.ok(env.QMS_TEST_DATABASE_URL && env.QMS_TEST_REDIS_URL);
  const database = new URL(env.QMS_TEST_DATABASE_URL);
  const redis = new URL(env.QMS_TEST_REDIS_URL);
  const loopback = ['127.0.0.1', 'localhost', '[::1]'];
  assert.ok(
    ['postgres:', 'postgresql:'].includes(database.protocol) &&
      loopback.includes(database.hostname),
  );
  assert.equal(database.pathname, '/qms_test');
  assert.ok(redis.protocol === 'redis:' && loopback.includes(redis.hostname));

  const origin = 'http://localhost:3000';
  Object.assign(env, {
    NODE_ENV: 'test',
    DATABASE_URL: database.href,
    REDIS_URL: redis.href,
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    CORS_ORIGINS: origin,
  });
  const { createApp } = await import('../dist/main.js');
  const app = await createApp();
  const prisma = app.get(PRISMA);
  const key = randomUUID();
  const userEmails = [
    `platform-${key}@example.test`,
    `owner-${key}@example.test`,
    `rolled-back-${key}@example.test`,
  ];
  const slugs = [`alpha-${key}`, `beta-${key}`];
  t.after(async () => {
    try {
      const users = await prisma.user.findMany({
        where: { email: { in: userEmails } },
        select: { id: true },
      });
      const organizations = await prisma.organization.findMany({
        where: { slug: { in: slugs } },
        select: { id: true },
      });
      const userId = { in: users.map(({ id }) => id) };
      const organizationId = { in: organizations.map(({ id }) => id) };
      await prisma.$transaction([
        prisma.auditLog.deleteMany({ where: { actorUserId: userId } }),
        prisma.refreshSession.deleteMany({ where: { userId } }),
        prisma.staffCredentialSetup.deleteMany({ where: { userId } }),
        prisma.membership.deleteMany({ where: { organizationId } }),
        prisma.branch.deleteMany({ where: { organizationId } }),
        prisma.businessSettings.deleteMany({ where: { organizationId } }),
        prisma.subscription.deleteMany({ where: { organizationId } }),
        prisma.organization.deleteMany({ where: { id: organizationId } }),
        prisma.user.deleteMany({ where: { id: userId } }),
      ]);
    } finally {
      await app.close();
    }
  });

  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const platformPath = 'admin/organizations';
  const send = (path, { method = 'GET', cookie, body } = {}) => {
    const headers = { Origin: origin };
    if (cookie) headers.Cookie = cookie;
    if (body) headers['Content-Type'] = 'application/json';
    return fetch(`${base}/${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  };
  const adminPassword = randomBytes(24).toString('base64url');
  const password = randomBytes(24).toString('base64url');
  await bootstrapAdmin(prisma, userEmails[0], adminPassword);
  const signIn = (email, password) =>
    send('auth/login', { method: 'POST', body: { email, password } });
  const accessCookie = (response) =>
    response.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith('qms_access='))
      ?.split(';', 1)[0];
  const adminLogin = await signIn(userEmails[0], adminPassword);
  assert.equal(adminLogin.status, 204);
  const adminCookie = accessCookie(adminLogin);
  assert.ok(adminCookie);
  assert.equal((await send(platformPath)).status, 401);

  const input = {
    name: 'Example Clinic',
    slug: slugs[0],
    businessCategory: 'HEALTHCARE',
    email: 'contact@example.test',
    phone: '0000000000',
    timezone: 'Europe/London',
    owner: {
      email: ` ${userEmails[1].toUpperCase()} `,
      firstName: 'Demo',
      lastName: 'Owner',
    },
    branch: {
      name: 'Main',
      slug: 'main',
      addressLine1: 'Example Street',
      city: 'London',
      state: 'London',
      postalCode: 'SW1A 1AA',
      country: 'United Kingdom',
    },
  };
  const provision = (body, cookie = adminCookie) =>
    send(platformPath, { method: 'POST', cookie, body });
  assert.equal(
    (await provision({ ...input, owner: { email: userEmails[1] } })).status,
    400,
  );
  const feature = (key, extra) => ({ feature: key, pricePaise: 0, ...extra });
  for (const subscription of [
    null,
    {},
    { features: [{ feature: 'TOKENS' }] },
    { features: [feature('TOKENS', { pricePaise: -1 })] },
    { features: [feature('TOKENS', { endsOn: '2027-02-30' })] },
    { features: [feature('TOKENS'), feature('TOKENS')] },
    { features: [feature('WHATSAPP')] },
    { features: [feature('WEBSITE')] },
    { features: [feature('WEBSITE', { websiteTier: 'CUSTOM' })] },
    { features: [], graceDays: 91 },
    { features: [], includedBranches: 0 },
  ])
    assert.equal(
      (await provision({ ...input, subscription })).status,
      400,
      JSON.stringify(subscription),
    );
  const createdResponse = await provision({
    ...input,
    subscription: {
      features: [
        feature('TOKENS', { pricePaise: 99900, endsOn: '2099-01-31' }),
      ],
      basePricePaise: 49900,
      includedBranches: 2,
      extraBranchPricePaise: 20000,
      activeUntil: '2099-12-31',
      graceDays: 15,
      note: 'Two branches for the price of one',
    },
  });
  assert.equal(createdResponse.status, 201);
  assert.equal(createdResponse.headers.get('Cache-Control'), 'no-store');
  const created = await createdResponse.json();
  const organizationId = created.organization.id;
  const ownerId = created.owner.userId;
  assert.equal(created.branch.organizationId, organizationId);
  assert.equal(created.branch.timezone, 'Europe/London');
  assert.equal(created.settings.organizationId, organizationId);
  assert.equal(created.settings.customerLabel, 'Customer');
  assert.equal(created.owner.email, userEmails[1]);
  const subscriptionOf = (id) =>
    prisma.subscription.findUniqueOrThrow({
      where: { organizationId: id },
      include: { features: true },
    });
  const plan = await subscriptionOf(organizationId);
  assert.equal(plan.basePricePaise, 49900);
  assert.equal(plan.includedBranches, 2);
  assert.equal(plan.extraBranchPricePaise, 20000);
  assert.equal(plan.graceDays, 15);
  assert.equal(plan.activeUntil.toISOString().slice(0, 10), '2099-12-31');
  assert.deepEqual(
    plan.features.map(({ feature, pricePaise, endsOn }) => [
      feature,
      pricePaise,
      endsOn.toISOString().slice(0, 10),
    ]),
    [['TOKENS', 99900, '2099-01-31']],
  );
  const { metadata } = await prisma.auditLog.findFirstOrThrow({
    where: { organizationId, action: 'organization.created' },
  });
  assert.equal(metadata.subscription.graceDays, 15);
  assert.equal(Object.hasOwn(metadata.subscription, 'note'), false);
  assert.equal(metadata.subscription.features[0].pricePaise, 99900);
  assert.match(metadata.subscription.activeUntil, /^2099-12-31/);
  assert.equal(created.owner.setupRequired, true);
  assert.equal(Object.hasOwn(created.owner, 'passwordHash'), false);
  assert.equal((await signIn(userEmails[1], password)).status, 401);

  const firstCode = created.ownerSetup.code;
  const saved = await prisma.staffCredentialSetup.findUniqueOrThrow({
    where: { userId: ownerId },
    select: { tokenHash: true },
  });
  assert.equal(
    saved.tokenHash,
    createHash('sha256').update(firstCode).digest('hex'),
  );
  assert.equal(
    (
      await provision({
        ...input,
        owner: { ...input.owner, email: userEmails[2] },
      })
    ).status,
    409,
  );
  assert.equal(await prisma.user.count({ where: { email: userEmails[2] } }), 0);
  assert.equal(await prisma.branch.count({ where: { organizationId } }), 1);
  assert.equal(await prisma.membership.count({ where: { organizationId } }), 1);

  await prisma.staffCredentialSetup.update({
    where: { userId: ownerId },
    data: { expiresAt: new Date(0) },
  });
  const claim = (code) =>
    send('auth/owner-setup', { method: 'POST', body: { code, password } });
  assert.equal((await claim(firstCode)).status, 401);
  const setupPath = `${platformPath}/${organizationId}/owners/${created.owner.membershipId}/setup-token`;
  const replacement = await send(setupPath, {
    method: 'POST',
    cookie: adminCookie,
  });
  assert.equal(replacement.status, 201);
  const { code } = await replacement.json();
  assert.notEqual(code, firstCode);
  const claims = await Promise.all([claim(code), claim(code)]);
  assert.deepEqual(claims.map(({ status }) => status).sort(), [200, 401]);
  assert.equal(
    await prisma.staffCredentialSetup.count({ where: { userId: ownerId } }),
    0,
  );
  assert.equal(
    (await send(setupPath, { method: 'POST', cookie: adminCookie })).status,
    409,
  );

  const activated = await prisma.user.findUniqueOrThrow({
    where: { id: ownerId },
    select: { passwordHash: true, status: true },
  });
  assert.equal(activated.status, 'ACTIVE');
  assert.equal(await verifyPassword(password, activated.passwordHash), true);
  const ownerLogin = await signIn(userEmails[1], password);
  assert.equal(ownerLogin.status, 204);
  const ownerCookie = accessCookie(ownerLogin);
  assert.ok(ownerCookie);
  assert.equal((await provision(input, ownerCookie)).status, 403);
  assert.equal((await send(platformPath, { cookie: ownerCookie })).status, 403);

  const secondResponse = await provision({
    ...input,
    slug: slugs[1],
    owner: { email: userEmails[1] },
  });
  assert.equal(secondResponse.status, 201);
  const second = await secondResponse.json();
  assert.equal(second.owner.userId, ownerId);
  assert.equal(second.ownerSetup, null);
  const basePlan = await subscriptionOf(second.organization.id);
  assert.deepEqual(basePlan.features, [], 'base product only');
  assert.deepEqual([basePlan.activeUntil, basePlan.graceDays], [null, 7]);
  assert.deepEqual(
    await prisma.user.findUniqueOrThrow({
      where: { id: ownerId },
      select: { passwordHash: true, status: true },
    }),
    activated,
  );
  assert.equal(
    await prisma.membership.count({
      where: { userId: ownerId, role: 'OWNER' },
    }),
    2,
  );

  const detail = await send(`${platformPath}/${organizationId}`, {
    cookie: adminCookie,
  });
  assert.equal(detail.status, 200);
  const organization = await detail.json();
  assert.equal(organization.memberships[0].user.id, ownerId);
  assert.equal(
    Object.hasOwn(organization.memberships[0].user, 'passwordHash'),
    false,
  );
  const setStatus = (status) =>
    send(`${platformPath}/${organizationId}/status`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status },
    });
  assert.equal((await setStatus('INACTIVE')).status, 200);
  assert.equal((await setStatus('INACTIVE')).status, 200);
  const result = await send(`${platformPath}?status=INACTIVE&limit=1`, {
    cookie: adminCookie,
  });
  assert.equal(result.status, 200);
  assert.deepEqual(
    (await result.json()).items.map(({ id }) => id),
    [organizationId],
  );
  const memberships = async () =>
    await (await send('auth/memberships', { cookie: ownerCookie })).json();
  const plans = new Map(
    (await memberships()).map(({ organization, plan }) => [
      organization.id,
      plan,
    ]),
  );
  assert.deepEqual(plans.get(organizationId), {
    state: 'ACTIVE',
    features: ['TOKENS'],
    pausesOn: '2100-01-16',
  });
  assert.deepEqual(plans.get(second.organization.id).features, []);
  const activeMemberships = async () =>
    (await memberships())
      .filter(({ organization }) => organization.status === 'ACTIVE')
      .map(({ organization }) => organization.id);
  assert.deepEqual(await activeMemberships(), [second.organization.id]);
  // Inactive tenants stay listed so the workspace can explain why access is paused.
  assert.equal(
    (await memberships()).find(
      ({ organization }) => organization.id === organizationId,
    )?.organization.status,
    'INACTIVE',
  );
  assert.equal((await setStatus('ACTIVE')).status, 200);
  assert.equal((await activeMemberships()).length, 2);

  assert.equal(
    await prisma.auditLog.count({
      where: { organizationId, action: 'organization.status_changed' },
    }),
    2,
  );
  assert.equal(
    await prisma.auditLog.count({
      where: { organizationId, action: 'organization.created' },
    }),
    1,
  );
  assert.equal(
    await prisma.auditLog.count({
      where: { organizationId, action: 'staff.owner_setup_reissued' },
    }),
    1,
  );
  assert.equal(
    await prisma.auditLog.count({
      where: {
        actorUserId: ownerId,
        action: 'staff.credential_setup_completed',
      },
    }),
    1,
  );
});
