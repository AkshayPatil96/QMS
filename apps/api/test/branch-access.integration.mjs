import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { hashPassword } from '../dist/modules/auth/password.js';

test('staff limited to some branches only reach those branches', async (t) => {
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
      name: 'Branch Clinic',
      slug: `branch-access-${key}`,
      businessCategory: 'HEALTHCARE',
      email: 'branches@example.test',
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
        prisma.staffInvitation.deleteMany(where),
        prisma.tokenEvent.deleteMany(where),
        prisma.token.deleteMany(where),
        prisma.queueSession.deleteMany(where),
        prisma.queue.deleteMany(where),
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
  const makeQueue = async (branch) => {
    await prisma.branchService.create({
      data: { organizationId, branchId: branch.id, serviceId: service.id },
    });
    return prisma.queue.create({
      data: {
        organizationId,
        branchId: branch.id,
        serviceId: service.id,
        name: `${branch.name} desk`,
        tokenPrefix: branch.name[0],
      },
    });
  };
  const northQueue = await makeQueue(north);
  const southQueue = await makeQueue(south);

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
    const membership = await prisma.membership.create({
      data: {
        organizationId,
        userId: user.id,
        role,
        branches: {
          create: branches.map(({ id }) => ({ branchId: id })),
        },
      },
    });
    return { user, membership };
  };
  const owner = await makeMember('owner', 'OWNER');
  const northAdmin = await makeMember('north-admin', 'ADMIN', [north]);
  const northDesk = await makeMember('north-desk', 'RECEPTIONIST', [north]);
  const anyDesk = await makeMember('any-desk', 'RECEPTIONIST');

  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1/organizations/${organizationId}`;
  const send = async (path, cookie, method = 'GET', body, headers = {}) => {
    const response = await fetch(`${base}/${path}`, {
      method,
      headers: {
        Origin: origin,
        Cookie: cookie,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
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
  const login = async ({ user }) => {
    const response = await fetch(`${await app.getUrl()}/api/v1/auth/login`, {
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
  const adminCookie = await login(northAdmin);
  const deskCookie = await login(northDesk);
  const anyDeskCookie = await login(anyDesk);

  await t.test('lists show only the member branches', async () => {
    const queues = await expect(200, 'queues', deskCookie);
    assert.deepEqual(
      queues.items.map(({ id }) => id),
      [northQueue.id],
    );
    const filtered = await expect(
      200,
      `queues?branchId=${south.id}`,
      deskCookie,
    );
    assert.equal(filtered.total, 0);
    const branches = await expect(200, 'branches', deskCookie);
    assert.deepEqual(
      branches.items.map(({ id }) => id),
      [north.id],
    );
    const everyQueue = await expect(200, 'queues', anyDeskCookie);
    assert.equal(everyQueue.total, 2);
    assert.equal((await expect(200, 'queues', ownerCookie)).total, 2);
  });

  await t.test(
    'another branch answers 404 for queues and sessions',
    async () => {
      await expect(404, `queues/${southQueue.id}`, deskCookie);
      await expect(
        404,
        `queues/${southQueue.id}/sessions`,
        deskCookie,
        'POST',
        {},
      );
      await expect(404, `queues/${southQueue.id}/sessions`, deskCookie);
      await expect(
        201,
        `queues/${northQueue.id}/sessions`,
        deskCookie,
        'POST',
        {},
      );
      const southSession = await expect(
        201,
        `queues/${southQueue.id}/sessions`,
        ownerCookie,
        'POST',
        {},
      );
      const session = `queue-sessions/${southSession.id}`;
      await expect(404, session, deskCookie);
      await expect(404, `${session}/tokens`, deskCookie);
      await expect(
        404,
        `${session}/tokens`,
        deskCookie,
        'POST',
        { customerName: 'Asha' },
        { 'Idempotency-Key': randomUUID() },
      );
      await expect(404, `${session}/actions`, deskCookie, 'POST', {
        action: 'PAUSE',
      });
      await expect(404, `${session}/online-booking`, deskCookie, 'POST', {
        enabled: false,
      });
      const token = await expect(
        201,
        `${session}/tokens`,
        anyDeskCookie,
        'POST',
        { customerName: 'Asha' },
        { 'Idempotency-Key': randomUUID() },
      );
      await expect(404, `${session}/tokens/${token.id}`, deskCookie);
      await expect(
        404,
        `${session}/tokens/${token.id}/actions`,
        deskCookie,
        'POST',
        {
          action: 'CHECK_IN',
        },
      );
      await expect(200, `${session}/actions`, anyDeskCookie, 'POST', {
        action: 'PAUSE',
      });
    },
  );

  await t.test('a limited admin manages only their branches', async () => {
    await expect(404, `queues/${southQueue.id}`, adminCookie, 'PATCH', {
      name: 'Taken over',
    });
    await expect(404, `queues/${southQueue.id}/display`, adminCookie);
    await expect(404, `branches/${south.id}`, adminCookie);
    await expect(404, `branches/${south.id}/services`, adminCookie);
    await expect(403, 'branches', adminCookie, 'POST', {
      name: 'East',
      slug: `east-${key}`,
      addressLine1: '2 Main Road',
      city: 'Pune',
      state: 'Maharashtra',
      postalCode: '411002',
    });
    await expect(200, `queues/${northQueue.id}`, adminCookie, 'PATCH', {
      name: 'North front desk',
    });
  });

  await t.test('branch access is granted by unlimited managers', async () => {
    const path = (member) => `memberships/${member.membership.id}`;
    const members = await expect(200, 'memberships?limit=50', ownerCookie);
    const branchesOf = (member) =>
      members.items.find(({ id }) => id === member.membership.id).branchIds;
    assert.deepEqual(branchesOf(northDesk), [north.id]);
    assert.deepEqual(branchesOf(anyDesk), []);

    await expect(400, path(anyDesk), ownerCookie, 'PATCH', { branchIds: [] });
    await expect(400, path(owner), ownerCookie, 'PATCH', {
      branchIds: [north.id],
    });
    await expect(400, path(anyDesk), ownerCookie, 'PATCH', {
      branchIds: [randomUUID()],
    });
    const updated = await expect(200, path(northDesk), ownerCookie, 'PATCH', {
      branchIds: [north.id, south.id],
    });
    assert.deepEqual(updated.branchIds.sort(), [north.id, south.id].sort());
    assert.equal((await expect(200, 'queues', deskCookie)).total, 2);

    // A limited admin cannot hand out or edit access beyond their branches.
    await expect(403, path(anyDesk), adminCookie, 'PATCH', {
      branchIds: [north.id],
    });
    await expect(403, 'staff-invitations', adminCookie, 'POST', {
      email: `south-${key}@example.test`,
      role: 'RECEPTIONIST',
      branchIds: [south.id],
    });
    await expect(400, 'staff-invitations', adminCookie, 'POST', {
      email: `south-${key}@example.test`,
      role: 'RECEPTIONIST',
    });
  });

  await t.test(
    'an invitation carries its branches to the new member',
    async () => {
      const email = `invited-${key}@example.test`;
      const invite = await expect(
        201,
        'staff-invitations',
        adminCookie,
        'POST',
        {
          email,
          role: 'RECEPTIONIST',
          branchIds: [north.id],
        },
      );
      assert.deepEqual(invite.branchIds, [north.id]);
      assert.equal(invite.delivery, 'copy');
      const response = await fetch(
        `${await app.getUrl()}/api/v1/auth/staff-invitation/setup`,
        {
          method: 'POST',
          headers: { Origin: origin, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: invite.code,
            firstName: 'New',
            lastName: 'Desk',
            password: `Queue-${randomBytes(12).toString('hex')}`,
          }),
        },
      );
      assert.ok(response.ok, await response.text());
      const membership = await prisma.membership.findFirstOrThrow({
        where: { organizationId, user: { email } },
        select: { userId: true, branches: { select: { branchId: true } } },
      });
      userIds.push(membership.userId);
      assert.deepEqual(membership.branches, [{ branchId: north.id }]);
    },
  );

  await t.test(
    'a limited admin sees only staff in their branches',
    async () => {
      const wide = await expect(201, 'staff-invitations', ownerCookie, 'POST', {
        email: `wide-${key}@example.test`,
        role: 'ADMIN',
      });
      const narrow = await expect(
        201,
        'staff-invitations',
        ownerCookie,
        'POST',
        {
          email: `narrow-${key}@example.test`,
          role: 'RECEPTIONIST',
          branchIds: [north.id],
        },
      );
      const members = await expect(200, 'memberships?limit=50', adminCookie);
      const ids = members.items.map(({ id }) => id);
      assert.ok(ids.includes(northAdmin.membership.id));
      assert.ok(!ids.includes(owner.membership.id));
      assert.ok(!ids.includes(anyDesk.membership.id));
      // northDesk now covers South too, so it is outside this admin.
      assert.ok(!ids.includes(northDesk.membership.id));
      const invites = await expect(200, 'staff-invitations', adminCookie);
      assert.deepEqual(
        invites.items.map(({ id }) => id),
        [narrow.id],
      );
      await expect(404, `staff-invitations/${wide.id}`, adminCookie, 'DELETE');
      await expect(
        204,
        `staff-invitations/${narrow.id}`,
        adminCookie,
        'DELETE',
      );
    },
  );

  await t.test(
    'a receptionist needs branches once there are several',
    async () => {
      await expect(400, 'staff-invitations', ownerCookie, 'POST', {
        email: `no-branch-${key}@example.test`,
        role: 'RECEPTIONIST',
      });
      // Invitations from before branch access can still be resent.
      const legacy = await prisma.staffInvitation.create({
        data: {
          organizationId,
          invitedById: owner.user.id,
          email: `legacy-${key}@example.test`,
          role: 'RECEPTIONIST',
          tokenHash: randomBytes(32).toString('hex'),
          expiresAt: new Date(Date.now() + 3_600_000),
        },
      });
      const resent = await expect(
        200,
        `staff-invitations/${legacy.id}/resend`,
        ownerCookie,
        'POST',
      );
      assert.deepEqual(resent.branchIds, []);
      await expect(
        404,
        `staff-invitations/${legacy.id}/resend`,
        adminCookie,
        'POST',
      );
    },
  );
  await t.test('a branch display shows every queue in the branch', async () => {
    const display = `branches/${north.id}/display`;
    await expect(404, `branches/${south.id}/display`, adminCookie);
    await expect(404, `branches/${south.id}/display`, adminCookie, 'POST');
    await expect(403, display, deskCookie, 'POST');
    assert.deepEqual(await expect(200, display, adminCookie), {
      enabled: false,
    });
    const { credential } = await expect(201, display, adminCookie, 'POST');
    assert.deepEqual(await expect(200, display, adminCookie), {
      enabled: true,
    });
    const snapshot = async (key, status = 200) => {
      const response = await fetch(
        `${await app.getUrl()}/api/v1/public/display`,
        {
          headers: { Authorization: `Bearer ${key}` },
        },
      );
      assert.equal(response.status, status);
      return response.json();
    };
    await prisma.queue.update({
      where: { id: northQueue.id },
      data: { allowPublicBooking: true },
    });
    await prisma.organization.update({
      where: { id: organizationId },
      data: { brandColor: '#0f766e', logoUrl: 'https://example.com/logo.png' },
    });
    const board = await snapshot(credential);
    assert.equal(board.branchName, 'North');
    assert.equal(board.brandColor, '#0f766e');
    assert.equal(board.logoUrl, 'https://example.com/logo.png');
    assert.deepEqual(board.booking, {
      slug: organization.slug,
      branchSlug: north.slug,
    });
    assert.deepEqual(
      board.queues.map(({ id }) => id),
      [northQueue.id],
    );

    const queue = await expect(
      201,
      `queues/${southQueue.id}/display`,
      ownerCookie,
      'POST',
    );
    const single = await snapshot(queue.credential);
    assert.equal(single.branchName, 'South');
    assert.equal(single.booking, null);
    assert.deepEqual(
      single.queues.map(({ id, name }) => [id, name]),
      [[southQueue.id, 'South desk']],
    );

    await expect(204, display, adminCookie, 'DELETE');
    await snapshot(credential, 404);
  });
  await t.test(
    'analytics counts tokens inside the member branches',
    async () => {
      const day = 86_400_000;
      const today = Date.parse(
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
          new Date(),
        ),
      );
      const at = Date.now() - 60 * 60_000;
      const minute = (offset) => new Date(at + offset * 60_000);
      // Start from no tokens; earlier subtests opened today's first sessions.
      await prisma.tokenEvent.deleteMany({ where: { organizationId } });
      await prisma.token.deleteMany({ where: { organizationId } });
      let ordinal = 100;
      const session = (queue, branch, daysAgo, tokens) =>
        prisma.queueSession.create({
          data: {
            organizationId,
            queueId: queue.id,
            branchId: branch.id,
            serviceId: service.id,
            serviceDate: new Date(today - daysAgo * day),
            ordinal: (ordinal += 1),
            status: 'CLOSED',
            closedAt: new Date(),
            timezone: 'Asia/Kolkata',
            tokenPrefix: 'A',
            requiresCheckIn: false,
            tokens: {
              create: tokens.map((token, index) => ({
                number: index + 1,
                displayLabel: `A-${index + 1}`,
                customerName: 'Analytics',
                issuanceKey: randomUUID(),
                issuanceFingerprint: 'test',
                createdAt: minute(0),
                ...token,
              })),
            },
          },
        });
      const done = (wait) => ({
        status: 'COMPLETED',
        calledAt: minute(wait),
        startedAt: minute(wait),
        resolvedAt: minute(wait + 15),
      });
      await session(northQueue, north, 0, [
        done(10),
        {
          status: 'NO_SHOW',
          source: 'ONLINE_BOOKING',
          trackingKeyHash: randomUUID(),
          trackingKeyVersion: 1,
          trackingExpiresAt: minute(600),
          calledAt: minute(20),
        },
        { status: 'CANCELLED' },
      ]);
      await session(southQueue, south, 0, [done(30)]);
      await session(northQueue, north, 10, [done(5)]);

      const week = await expect(200, 'analytics?days=7', ownerCookie);
      assert.deepEqual(week.summary, {
        tokens: 4,
        served: 2,
        cancelled: 1,
        noShow: 1,
        avgWaitMinutes: 20,
        avgServiceMinutes: 15,
      });
      assert.equal(week.previous.tokens, 1);
      assert.equal(week.daily.length, 7);
      assert.deepEqual(week.daily.at(-1), {
        date: week.to,
        tokens: 4,
        walkIn: 3,
        online: 1,
        served: 2,
        cancelled: 1,
        noShow: 1,
      });
      assert.equal(
        week.hourly.reduce((sum, { tokens }) => sum + tokens, 0),
        4,
      );
      assert.deepEqual(week.services, [
        { id: service.id, name: 'Consultation', tokens: 4 },
      ]);

      const northOnly = await expect(
        200,
        `analytics?days=7&branchId=${north.id}`,
        ownerCookie,
      );
      assert.equal(northOnly.summary.tokens, 3);
      assert.equal(
        (await expect(200, 'analytics?days=7', adminCookie)).summary.tokens,
        3,
      );
      const hidden = await expect(
        200,
        `analytics?days=7&branchId=${south.id}`,
        adminCookie,
      );
      assert.equal(hidden.summary.tokens, 0);
      await expect(403, 'analytics', deskCookie);
      await expect(400, 'analytics?days=5', ownerCookie);
    },
  );
});
