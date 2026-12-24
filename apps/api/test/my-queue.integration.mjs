import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { hashPassword } from '../dist/modules/auth/password.js';

test('providers serve only their own tokens; desks find tokens and keep prefixes unique', async (t) => {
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
  const organization = await prisma.organization.create({
    data: {
      name: 'My Queue Clinic',
      slug: `my-queue-${key}`,
      businessCategory: 'HEALTHCARE',
      email: 'my-queue@example.test',
      phone: '0000000000',
      timezone: 'Asia/Kolkata',
      settings: { create: {} },
      subscription: { create: { features: { create: { feature: 'TOKENS' } } } },
    },
  });
  const organizationId = organization.id;
  const userIds = [];
  t.after(async () => {
    try {
      const where = { where: { organizationId } };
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
        prisma.businessSettings.deleteMany(where),
        prisma.subscription.deleteMany(where),
        prisma.organization.deleteMany({ where: { id: organizationId } }),
        prisma.refreshSession.deleteMany({
          where: { userId: { in: userIds } },
        }),
        prisma.user.deleteMany({ where: { id: { in: userIds } } }),
      ]);
    } finally {
      await app.close();
    }
  });

  const makeBranch = (name) =>
    prisma.branch.create({
      data: {
        organizationId,
        name,
        slug: `${name.toLowerCase()}-${key}`,
        addressLine1: '1 Main Road',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
      },
    });
  const north = await makeBranch('North');
  const south = await makeBranch('South');
  const service = await prisma.service.create({
    data: { organizationId, name: 'Consultation', defaultDurationMinutes: 10 },
  });
  const vaccination = await prisma.service.create({
    data: { organizationId, name: 'Vaccination', defaultDurationMinutes: 5 },
  });
  for (const branch of [north, south])
    await prisma.branchService.create({
      data: { organizationId, branchId: branch.id, serviceId: service.id },
    });
  await prisma.branchService.create({
    data: { organizationId, branchId: north.id, serviceId: vaccination.id },
  });
  const makeQueue = (branch, prefix) =>
    prisma.queue.create({
      data: {
        organizationId,
        branchId: branch.id,
        serviceId: service.id,
        name: `${branch.name} OPD`,
        tokenPrefix: prefix,
      },
    });
  const northQueue = await makeQueue(north, 'N');
  const southQueue = await makeQueue(south, 'S');

  const password = randomBytes(18).toString('hex');
  const passwordHash = await hashPassword(password);
  const makeMember = async (name, role, branches = []) => {
    const user = await prisma.user.create({
      data: {
        firstName: 'Test',
        lastName: name,
        email: `${name}-${key}@example.test`,
        passwordHash,
      },
    });
    userIds.push(user.id);
    await prisma.membership.create({
      data: {
        organizationId,
        userId: user.id,
        role,
        branches: { create: branches.map(({ id }) => ({ branchId: id })) },
      },
    });
    return user;
  };
  const owner = await makeMember('owner', 'OWNER');
  const doctor = await makeMember('doctor', 'SERVICE_PROVIDER');
  const southDesk = await makeMember('south-desk', 'RECEPTIONIST', [south]);
  const makeProvider = async (displayName, userId) => {
    const provider = await prisma.serviceProvider.create({
      data: {
        organizationId,
        userId,
        firstName: displayName,
        lastName: 'Test',
        displayName,
      },
    });
    await prisma.providerAssignment.create({
      data: {
        organizationId,
        providerId: provider.id,
        branchId: north.id,
        serviceId: service.id,
      },
    });
    return provider;
  };
  const arjun = await makeProvider('Dr. Arjun', doctor.id);
  const kavita = await makeProvider('Dr. Kavita');

  await app.listen(0, '127.0.0.1');
  const root = `${await app.getUrl()}/api/v1`;
  const base = `${root}/organizations/${organizationId}`;
  const send = async (path, cookie, method = 'GET', body, headers = {}) => {
    const response = await fetch(
      path.startsWith('http') ? path : `${base}/${path}`,
      {
        method,
        headers: {
          Origin: origin,
          Cookie: cookie,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  const expect = async (status, path, cookie, method, body, headers) => {
    const response = await send(path, cookie, method, body, headers);
    assert.equal(
      response.status,
      status,
      `${method ?? 'GET'} ${path}: ${JSON.stringify(response.body)}`,
    );
    return response.body;
  };
  const login = async (user) => {
    const response = await fetch(`${root}/auth/login`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, password }),
    });
    assert.equal(response.status, 204);
    return response.headers
      .getSetCookie()
      .find((value) => value.startsWith('qms_access='))
      .split(';', 1)[0];
  };
  const ownerCookie = await login(owner);
  const doctorCookie = await login(doctor);
  const deskCookie = await login(southDesk);

  const session = await expect(
    201,
    `queues/${northQueue.id}/sessions`,
    ownerCookie,
    'POST',
    {},
  );
  const sessionPath = `queue-sessions/${session.id}`;
  const issue = (body) =>
    expect(201, `${sessionPath}/tokens`, ownerCookie, 'POST', body, {
      'Idempotency-Key': randomUUID(),
    });
  const asha = await issue({
    customerName: 'Asha Rao',
    customerPhone: '9876543210',
  });
  const ravi = await issue({ customerName: 'Ravi', providerId: kavita.id });

  await t.test('the provider sees and serves their own queue', async () => {
    const mine = await expect(200, 'my-queue', doctorCookie);
    assert.equal(mine.provider.id, arjun.id);
    assert.equal(mine.sessions.length, 1);
    const [view] = mine.sessions;
    // Ravi waits for Dr. Kavita, so only Asha is Dr. Arjun's to call.
    assert.equal(view.waiting, 1);
    assert.deepEqual(
      view.upNext.map(({ id }) => id),
      [asha.id],
    );
    const called = await expect(
      200,
      `my-queue/sessions/${session.id}/call-next`,
      doctorCookie,
      'POST',
      { revision: view.revision },
    );
    assert.equal(called.token.id, asha.id);
    assert.equal(called.token.providerId, arjun.id);
    const action = (token, action, status = 200, cookie = doctorCookie) =>
      expect(
        status,
        `my-queue/sessions/${session.id}/tokens/${token.id}/actions`,
        cookie,
        'POST',
        { action },
      );
    await action(asha, 'START');
    const done = await action(asha, 'COMPLETE');
    assert.equal(done.status, 'COMPLETED');
    // Ravi belongs to Dr. Kavita: the doctor may not act on him.
    await expect(200, `${sessionPath}/call-next`, ownerCookie, 'POST', {
      providerId: kavita.id,
      revision: (await expect(200, sessionPath, ownerCookie)).revision,
    });
    await action(ravi, 'RECALL', 409);
    // Staff-only actions are not available on the provider route.
    await action(ravi, 'CANCEL', 400);
  });

  await t.test('other roles and other tenants are refused', async () => {
    await expect(403, 'my-queue', deskCookie);
    await expect(403, `${sessionPath}/tokens`, doctorCookie);
    await expect(
      403,
      `${root}/organizations/${randomUUID()}/my-queue`,
      doctorCookie,
    );
    const unlinked = await expect(200, 'my-queue', ownerCookie);
    assert.equal(unlinked.provider, null);
    await expect(
      404,
      `my-queue/sessions/${session.id}/call-next`,
      ownerCookie,
      'POST',
      { revision: 0 },
    );
  });

  await t.test('busy providers are named on the desk', async () => {
    const snapshot = await expect(200, sessionPath, ownerCookie);
    assert.equal(snapshot.busyElsewhere.length, 0);
    const busy = await send(`${sessionPath}/call-next`, ownerCookie, 'POST', {
      providerId: kavita.id,
      revision: snapshot.revision,
    });
    assert.equal(busy.status, 409);
    assert.match(busy.body.message, /Dr\. Kavita is still serving N1-002/);

    // A desk limited to South learns only that Kavita is busy elsewhere.
    await prisma.providerAssignment.create({
      data: {
        organizationId,
        providerId: kavita.id,
        branchId: south.id,
        serviceId: service.id,
      },
    });
    const southSession = await expect(
      201,
      `queues/${southQueue.id}/sessions`,
      ownerCookie,
      'POST',
      {},
    );
    const southPath = `queue-sessions/${southSession.id}`;
    const ownerView = await expect(200, southPath, ownerCookie);
    assert.deepEqual(ownerView.busyElsewhere, [
      {
        providerId: kavita.id,
        displayLabel: 'N1-002',
        queueName: 'North OPD',
        branchName: 'North',
      },
    ]);
    const deskView = await expect(200, southPath, deskCookie);
    assert.deepEqual(deskView.busyElsewhere, [
      {
        providerId: kavita.id,
        displayLabel: null,
        queueName: null,
        branchName: null,
      },
    ]);
    const hiddenBusy = await send(
      `${southPath}/call-next`,
      deskCookie,
      'POST',
      {
        providerId: kavita.id,
        revision: deskView.revision,
      },
    );
    assert.equal(hiddenBusy.status, 409);
    assert.match(hiddenBusy.body.message, /at another branch/);
    assert.doesNotMatch(hiddenBusy.body.message, /N1-002|North/);
  });

  await t.test('token search stays inside the member branches', async () => {
    const found = await expect(200, 'tokens/search?q=asha', ownerCookie);
    assert.deepEqual(
      found.items.map(({ id }) => id),
      [asha.id],
    );
    assert.equal(found.items[0].queueName, 'North OPD');
    // Phones match on the last 4 digits or the full number, never a fragment.
    for (const [q, total] of [
      ['3210', 1],
      ['98765 43210', 1],
      ['43210', 0],
      ['876543', 0],
    ]) {
      const byPhone = await expect(
        200,
        `tokens/search?q=${encodeURIComponent(q)}`,
        ownerCookie,
      );
      assert.equal(byPhone.total, total, q);
    }
    const hidden = await expect(200, 'tokens/search?q=asha', deskCookie);
    assert.equal(hidden.total, 0);
    await expect(403, 'tokens/search?q=asha', doctorCookie);
    await expect(400, 'tokens/search?q=a', ownerCookie);
  });

  await t.test('token prefixes and service names stay unique', async () => {
    const queue = {
      branchId: north.id,
      serviceId: vaccination.id,
      name: 'Vaccination',
    };
    const clash = await expect(409, 'queues', ownerCookie, 'POST', {
      ...queue,
      tokenPrefix: 'N',
    });
    assert.match(clash.message, /already used by North OPD/);
    await expect(201, 'queues', ownerCookie, 'POST', {
      ...queue,
      tokenPrefix: 'V',
    });
    await expect(409, 'services', ownerCookie, 'POST', {
      name: ' consultation ',
      defaultDurationMinutes: 10,
    });
  });
});
