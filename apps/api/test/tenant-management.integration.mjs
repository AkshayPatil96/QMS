import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { hashPassword } from '../dist/modules/auth/password.js';

test('tenant management applies permissions and scopes records to the active organization', async (t) => {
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
    SWAGGER_ENABLED: 'true',
  });
  const { createApp } = await import('../dist/main.js');
  const app = await createApp();
  const prisma = app.get(PRISMA);
  const organizationId = { in: [] };
  const userId = { in: [] };
  t.after(async () => {
    try {
      await prisma.$transaction([
        prisma.auditLog.deleteMany({ where: { organizationId } }),
        prisma.refreshSession.deleteMany({ where: { userId } }),
        prisma.staffInvitation.deleteMany({ where: { organizationId } }),
        prisma.tokenEvent.deleteMany({ where: { organizationId } }),
        prisma.token.deleteMany({ where: { organizationId } }),
        prisma.queueSession.deleteMany({ where: { organizationId } }),
        prisma.queue.deleteMany({ where: { organizationId } }),
        prisma.providerAssignment.deleteMany({ where: { organizationId } }),
        prisma.serviceProvider.deleteMany({ where: { organizationId } }),
        prisma.branchService.deleteMany({ where: { organizationId } }),
        prisma.service.deleteMany({ where: { organizationId } }),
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

  const key = randomUUID();
  const makeOrganization = async (name) => {
    const organization = await prisma.organization.create({
      data: {
        name,
        slug: `${name.toLowerCase()}-${key}`,
        businessCategory: 'OTHER',
        email: 'test@example.test',
        phone: '0000000000',
        timezone: 'Europe/London',
        settings: { create: {} },
        subscription: {
          create: { features: { create: { feature: 'TOKENS' } } },
        },
      },
    });
    organizationId.in.push(organization.id);
    return organization;
  };
  const alpha = await makeOrganization('Alpha');
  const beta = await makeOrganization('Beta');
  const password = randomBytes(18).toString('hex');
  const passwordHash = await hashPassword(password);
  const makeUser = async (lastName, role, platformRole = 'USER') => {
    const user = await prisma.user.create({
      data: {
        firstName: 'Test',
        lastName,
        email: `${lastName}-${key}@example.test`,
        passwordHash,
        platformRole,
        memberships: role
          ? { create: { role, organizationId: alpha.id } }
          : undefined,
      },
    });
    userId.in.push(user.id);
    return user;
  };
  const owner = await makeUser('owner', 'OWNER');
  const receptionist = await makeUser('receptionist', 'RECEPTIONIST');
  const operator = await makeUser('operator', undefined, 'SUPER_ADMIN');
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const send = (path, cookie, method = 'GET', body, requestHeaders = {}) => {
    const headers = { Origin: origin, ...requestHeaders };
    if (cookie) headers.Cookie = cookie;
    if (body) headers['Content-Type'] = 'application/json';
    return fetch(`${base}/${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  };
  const expectStatus = async (status, path, cookie, method = 'GET', body) => {
    const response = await send(path, cookie, method, body);
    assert.equal(response.status, status, `${method} ${path}`);
    return response;
  };
  const login = async ({ email }) => {
    const response = await send('auth/login', undefined, 'POST', {
      email,
      password,
    });
    assert.equal(response.status, 204);
    const cookie = response.headers
      .getSetCookie()
      .find((value) => value.startsWith('qms_access='));
    assert.ok(cookie);
    return cookie.split(';', 1)[0];
  };
  const ownerCookie = await login(owner);
  const receptionistCookie = await login(receptionist);
  const platformCookie = await login(operator);
  const platformPath = `admin/organizations/${alpha.id}`;
  const tenantPath = `organizations/${alpha.id}`;
  const branchPath = `${tenantPath}/branches`;

  assert.equal(
    (await send(platformPath, ownerCookie, 'PATCH', { name: 'Denied' })).status,
    403,
  );
  assert.equal(
    (await send(platformPath, platformCookie, 'PATCH', { slug: beta.slug }))
      .status,
    409,
  );
  assert.equal(
    (
      await send(platformPath, platformCookie, 'PATCH', {
        name: 'Updated Alpha',
      })
    ).status,
    200,
  );
  assert.equal((await send(tenantPath, platformCookie)).status, 403);
  const profile = await send(tenantPath, ownerCookie);
  assert.equal(profile.status, 200);
  assert.equal((await profile.json()).name, 'Updated Alpha');
  assert.equal(
    (await send(tenantPath, ownerCookie, 'PATCH', { phone: '0100000000' }))
      .status,
    200,
  );
  assert.equal(
    (await send(tenantPath, ownerCookie, 'PATCH', { name: null })).status,
    400,
  );
  assert.equal(
    (await send(tenantPath, ownerCookie, 'PATCH', { status: 'INACTIVE' }))
      .status,
    400,
  );

  const settingsPath = `${tenantPath}/settings`;
  assert.equal(
    (
      await send(settingsPath, receptionistCookie, 'PATCH', {
        customerLabel: 'Patient',
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await send(settingsPath, ownerCookie, 'PATCH', {
        customerLabel: 'Patient',
        defaultLocale: 'en-IN',
      })
    ).status,
    200,
  );
  const settings = await send(settingsPath, ownerCookie);
  assert.equal(settings.status, 200);
  const { customerLabel, serviceLabel } = await settings.json();
  assert.equal(customerLabel, 'Patient');
  assert.equal(serviceLabel, 'Service');

  const input = {
    name: 'Main',
    slug: 'main',
    addressLine1: 'Test Street',
    city: 'London',
    state: 'London',
    postalCode: 'SW1A 1AA',
    phone: '0100000000',
  };
  const foreignBranch = await prisma.branch.create({
    data: { ...input, organizationId: beta.id },
  });
  assert.equal(
    (await send(`organizations/${beta.id}/branches`, ownerCookie)).status,
    403,
  );
  assert.equal(
    (await send(`${branchPath}/${foreignBranch.id}`, ownerCookie)).status,
    404,
  );
  assert.equal(
    (
      await send(`${branchPath}/${foreignBranch.id}`, ownerCookie, 'PATCH', {
        name: 'Denied',
      })
    ).status,
    404,
  );
  assert.equal(
    (await send(branchPath, receptionistCookie, 'POST', input)).status,
    403,
  );
  assert.equal(
    (
      await send(branchPath, ownerCookie, 'POST', {
        ...input,
        organizationId: beta.id,
      })
    ).status,
    400,
  );
  const created = await send(branchPath, ownerCookie, 'POST', input);
  assert.equal(created.status, 201);
  const branch = await created.json();
  assert.equal(branch.timezone, alpha.timezone);
  assert.equal(branch.organizationId, alpha.id);
  assert.equal(branch.establishmentType, null);
  assert.equal(
    (await send(branchPath, ownerCookie, 'POST', input)).status,
    409,
  );
  assert.equal(
    (
      await send(branchPath, ownerCookie, 'POST', {
        ...input,
        slug: 'unknown-type',
        establishmentType: 'SALON',
      })
    ).status,
    400,
  );
  const updated = await send(
    `${branchPath}/${branch.id}`,
    ownerCookie,
    'PATCH',
    { phone: null, status: 'INACTIVE', establishmentType: 'DENTAL_CLINIC' },
  );
  assert.equal(updated.status, 200);
  const updatedBranch = await updated.json();
  assert.equal(updatedBranch.phone, null);
  assert.equal(updatedBranch.establishmentType, 'DENTAL_CLINIC');
  const cleared = await send(
    `${branchPath}/${branch.id}`,
    ownerCookie,
    'PATCH',
    { establishmentType: null },
  );
  assert.equal((await cleared.json()).establishmentType, null);
  const list = await send(
    `${branchPath}?sortBy=name&sortOrder=asc&status=INACTIVE&limit=1`,
    receptionistCookie,
  );
  assert.equal(list.status, 200);
  const result = await list.json();
  assert.equal(result.total, 1);
  assert.deepEqual(
    result.items.map(({ id }) => id),
    [branch.id],
  );
  assert.equal(
    (await send(`${branchPath}?sortBy=slug`, ownerCookie)).status,
    400,
  );

  await t.test(
    'services and providers link only to records in the same tenant',
    async () => {
      const active = { status: 'ACTIVE' };
      const inactive = { status: 'INACTIVE' };
      await expectStatus(
        200,
        `${branchPath}/${branch.id}`,
        ownerCookie,
        'PATCH',
        active,
      );
      const services = `${tenantPath}/services`;
      const serviceInput = { name: 'Consultation', defaultDurationMinutes: 30 };
      const foreignService = await prisma.service.create({
        data: { ...serviceInput, organizationId: beta.id },
      });
      await expectStatus(400, services, ownerCookie, 'POST', {
        ...serviceInput,
        defaultDurationMinutes: 0,
      });
      const service = await (
        await expectStatus(201, services, ownerCookie, 'POST', serviceInput)
      ).json();
      const servicePath = `${services}/${service.id}`;
      await expectStatus(200, servicePath, receptionistCookie);
      await expectStatus(
        403,
        servicePath,
        receptionistCookie,
        'PATCH',
        inactive,
      );
      await expectStatus(404, `${services}/${foreignService.id}`, ownerCookie);
      await expectStatus(200, servicePath, ownerCookie, 'PATCH', {
        defaultDurationMinutes: 45,
      });
      assert.equal(
        (
          await (
            await expectStatus(
              200,
              `${services}?status=ACTIVE&limit=1`,
              ownerCookie,
            )
          ).json()
        ).total,
        1,
      );

      const branchServices = `${branchPath}/${branch.id}/services`;
      const branchServicePath = `${branchServices}/${service.id}`;
      await expectStatus(
        404,
        `${branchServices}/${foreignService.id}`,
        ownerCookie,
        'PUT',
        active,
      );
      await expectStatus(
        404,
        `${branchPath}/${foreignBranch.id}/services/${service.id}`,
        ownerCookie,
        'PUT',
        active,
      );
      await expectStatus(
        403,
        branchServicePath,
        receptionistCookie,
        'PUT',
        active,
      );
      const links = await Promise.all(
        [1, 2].map(() =>
          expectStatus(200, branchServicePath, ownerCookie, 'PUT', active),
        ),
      );
      const [firstLink, secondLink] = await Promise.all(
        links.map((response) => response.json()),
      );
      assert.equal(firstLink.id, secondLink.id);
      const offerings = await (
        await expectStatus(200, branchServices, receptionistCookie)
      ).json();
      assert.equal(offerings.total, 1);
      assert.equal(offerings.items[0].service.defaultDurationMinutes, 45);

      const providers = `${tenantPath}/providers`;
      const providerInput = {
        firstName: 'Demo',
        lastName: 'Provider',
        displayName: 'Demo Provider',
      };
      const providerUser = await makeUser('provider', 'SERVICE_PROVIDER');
      const providerCookie = await login(providerUser);
      const foreignProvider = await prisma.serviceProvider.create({
        data: { ...providerInput, organizationId: beta.id },
      });
      await expectStatus(
        404,
        `${providers}/${foreignProvider.id}`,
        ownerCookie,
        'PATCH',
        inactive,
      );
      await expectStatus(404, providers, ownerCookie, 'POST', {
        ...providerInput,
        userId: operator.id,
      });
      const provider = await (
        await expectStatus(201, providers, ownerCookie, 'POST', {
          ...providerInput,
          userId: providerUser.id,
        })
      ).json();
      const otherProvider = await (
        await expectStatus(201, providers, ownerCookie, 'POST', providerInput)
      ).json();
      await expectStatus(
        200,
        `${providers}/${otherProvider.id}`,
        ownerCookie,
        'PATCH',
        { userId: null, specialization: 'Testing' },
      );
      assert.equal(
        (
          await (
            await expectStatus(
              200,
              `${providers}?sortBy=displayName`,
              receptionistCookie,
            )
          ).json()
        ).total,
        2,
      );
      const assignments = `${providers}/${provider.id}/assignments`;
      const assignmentPath = `${assignments}/${branch.id}/${service.id}`;
      await expectStatus(
        404,
        `${assignments}/${foreignBranch.id}/${foreignService.id}`,
        ownerCookie,
        'PUT',
        active,
      );
      await expectStatus(200, assignmentPath, ownerCookie, 'PUT', active);
      await expectStatus(403, assignmentPath, providerCookie, 'PUT', inactive);
      const ownAssignments = await (
        await expectStatus(200, assignments, providerCookie)
      ).json();
      assert.equal(ownAssignments.items[0].serviceId, service.id);
      await expectStatus(
        404,
        `${providers}/${otherProvider.id}/assignments`,
        providerCookie,
      );
      await expectStatus(200, assignmentPath, ownerCookie, 'PUT', inactive);
      await expectStatus(200, branchServicePath, ownerCookie, 'PUT', inactive);
      assert.equal(
        (
          await (
            await expectStatus(
              200,
              `${assignments}?status=INACTIVE`,
              ownerCookie,
            )
          ).json()
        ).total,
        1,
      );
    },
  );

  await t.test(
    'receptionists operate sessions while queue configuration stays with managers',
    async () => {
      const service = await prisma.service.create({
        data: {
          organizationId: alpha.id,
          name: 'Walk-in service',
          defaultDurationMinutes: 20,
        },
      });
      await prisma.branchService.create({
        data: {
          organizationId: alpha.id,
          branchId: branch.id,
          serviceId: service.id,
        },
      });
      const desk = `${tenantPath}/queues`;
      const queueInput = {
        branchId: branch.id,
        serviceId: service.id,
        name: 'Walk-ins',
        tokenPrefix: 'A',
        maxTokens: 20,
        requiresCheckIn: true,
      };
      await expectStatus(401, desk);
      await expectStatus(403, desk, platformCookie);
      await expectStatus(403, desk, receptionistCookie, 'POST', queueInput);
      await expectStatus(404, desk, ownerCookie, 'POST', {
        ...queueInput,
        branchId: foreignBranch.id,
      });
      await expectStatus(400, desk, ownerCookie, 'POST', {
        ...queueInput,
        tokenPrefix: 'invalid prefix',
      });
      const queue = await (
        await expectStatus(201, desk, ownerCookie, 'POST', queueInput)
      ).json();
      await expectStatus(409, desk, ownerCookie, 'POST', queueInput);
      const queuePath = `${desk}/${queue.id}`;
      const sessions = `${queuePath}/sessions`;
      await expectStatus(
        200,
        `${desk}?branchId=${branch.id}`,
        receptionistCookie,
      );
      await expectStatus(403, queuePath, receptionistCookie, 'PATCH', {
        tokenPrefix: 'B',
      });
      await expectStatus(400, queuePath, ownerCookie, 'PATCH', {
        branchId: foreignBranch.id,
      });

      const opening = await Promise.all([
        send(sessions, receptionistCookie, 'POST'),
        send(sessions, ownerCookie, 'POST'),
      ]);
      assert.deepEqual(opening.map(({ status }) => status).sort(), [201, 409]);
      const first = await opening.find(({ status }) => status === 201).json();
      assert.equal(first.ordinal, 1);
      assert.equal(first.maxTokens, 20);
      assert.match(first.serviceDate, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(first.timezone, branch.timezone);
      const session = `${tenantPath}/queue-sessions/${first.id}`;
      const act = (expected, action) =>
        expectStatus(
          expected,
          `${session}/actions`,
          receptionistCookie,
          'POST',
          { action },
        );
      const snapshot = await (
        await expectStatus(200, session, receptionistCookie)
      ).json();
      assert.equal(snapshot.counts.WAITING, 0);
      assert.deepEqual(snapshot.currentTokens, []);
      assert.deepEqual(snapshot.eligibleProviders, []);
      await expectStatus(
        404,
        `${tenantPath}/queue-sessions/${randomUUID()}`,
        ownerCookie,
      );
      await act(200, 'PAUSE');
      await act(409, 'PAUSE');
      await expectStatus(409, sessions, receptionistCookie, 'POST');
      await act(200, 'RESUME');
      await expectStatus(200, queuePath, ownerCookie, 'PATCH', {
        tokenPrefix: 'B',
        maxTokens: null,
      });
      const closed = await (await act(200, 'CLOSE')).json();
      assert.equal(closed.status, 'CLOSED');
      assert.equal(closed.revision, 3);
      assert.equal(closed.tokenPrefix, 'A');
      await act(409, 'RESUME');
      const next = await (
        await expectStatus(201, sessions, receptionistCookie, 'POST')
      ).json();
      assert.equal(
        next.ordinal,
        next.serviceDate === first.serviceDate ? 2 : 1,
      );
      assert.equal(next.tokenPrefix, 'B');
      assert.equal(next.maxTokens, null);
      const page = await (
        await expectStatus(
          200,
          `${sessions}?serviceDate=${first.serviceDate}&status=CLOSED`,
          receptionistCookie,
        )
      ).json();
      assert.equal(page.total, 1);
      assert.equal(page.items[0].id, first.id);
      await expectStatus(
        400,
        `${sessions}?serviceDate=2026-02-30`,
        receptionistCookie,
      );
      await expectStatus(200, queuePath, ownerCookie, 'PATCH', {
        status: 'INACTIVE',
      });
      await expectStatus(
        200,
        `${tenantPath}/queue-sessions/${next.id}/actions`,
        receptionistCookie,
        'POST',
        { action: 'CLOSE' },
      );
      await expectStatus(409, sessions, receptionistCookie, 'POST');
    },
  );

  await t.test(
    'walk-ins remain consistent across retries, token actions, and competing receptionist requests',
    async () => {
      const desk = await prisma.serviceProvider.create({
        data: {
          organizationId: alpha.id,
          firstName: 'Demo',
          lastName: 'Desk',
          displayName: 'Demo Desk',
        },
      });
      const queues = `${tenantPath}/queues`;
      const makeQueue = async (prefix) => {
        const service = await prisma.service.create({
          data: {
            organizationId: alpha.id,
            name: `Desk ${prefix}`,
            defaultDurationMinutes: 20,
          },
        });
        const offering = {
          organizationId: alpha.id,
          branchId: branch.id,
          serviceId: service.id,
        };
        await prisma.branchService.create({ data: offering });
        await prisma.providerAssignment.create({
          data: { ...offering, providerId: desk.id },
        });
        const response = await expectStatus(201, queues, ownerCookie, 'POST', {
          branchId: branch.id,
          serviceId: service.id,
          name: service.name,
          tokenPrefix: prefix,
          maxTokens: 3,
          requiresCheckIn: true,
        });
        return (await response.json()).id;
      };
      const open = async (queueId) => {
        const response = await expectStatus(
          201,
          `${queues}/${queueId}/sessions`,
          receptionistCookie,
          'POST',
        );
        return `${tenantPath}/queue-sessions/${(await response.json()).id}`;
      };
      const issue = (session, body, key = randomUUID()) =>
        send(`${session}/tokens`, receptionistCookie, 'POST', body, {
          'Idempotency-Key': key,
        });
      const sessionAction = (session, action, status = 200) =>
        expectStatus(status, `${session}/actions`, receptionistCookie, 'POST', {
          action,
        });
      const tokenAction = async (
        session,
        id,
        action,
        fields = {},
        status = 200,
      ) => {
        const response = await expectStatus(
          status,
          `${session}/tokens/${id}/actions`,
          receptionistCookie,
          'POST',
          { action, ...fields },
        );
        return response.json();
      };
      const snapshot = async (session) =>
        (await expectStatus(200, session, receptionistCookie)).json();
      const call = (session, revision, cookie = receptionistCookie) =>
        send(`${session}/call-next`, cookie, 'POST', {
          providerId: desk.id,
          revision,
        });
      const detail = async (session, id) =>
        (
          await expectStatus(200, `${session}/tokens/${id}`, receptionistCookie)
        ).json();

      const queueId = await makeQueue('W');
      const session = await open(queueId);
      const initial = await snapshot(session);
      assert.deepEqual(initial.eligibleProviders, [
        { id: desk.id, displayName: 'Demo Desk' },
      ]);
      assert.deepEqual(await (await call(session, initial.revision)).json(), {
        token: null,
        revision: 0,
      });
      const walkIn = {
        customerName: 'Demo Guest',
        customerPhone: '+12025550123',
      };
      await expectStatus(
        400,
        `${session}/tokens`,
        receptionistCookie,
        'POST',
        walkIn,
      );
      assert.equal(
        (await issue(session, { ...walkIn, providerId: randomUUID() })).status,
        404,
      );
      const firstKey = randomUUID();
      const firstResponse = await issue(session, walkIn, firstKey);
      assert.equal(firstResponse.status, 201);
      const first = await firstResponse.json();
      assert.equal(first.number, 1);
      assert.equal(first.maskedPhone, '••••0123');
      assert.equal('customerPhone' in first, false);
      assert.equal('issuanceKey' in first, false);
      const sameKey = randomUUID();
      const another = { customerName: 'Second Guest', checkIn: true };
      const issued = await Promise.all([
        issue(session, another, sameKey),
        issue(session, another, sameKey),
        issue(session, { customerName: 'Third Guest', checkIn: true }),
      ]);
      assert.deepEqual(
        issued.map(({ status }) => status),
        [201, 201, 201],
      );
      const [second, duplicate, third] = await Promise.all(
        issued.map((response) => response.json()),
      );
      assert.equal(duplicate.id, second.id);
      assert.deepEqual([second.number, third.number].sort(), [2, 3]);
      assert.equal(
        (
          await issue(
            session,
            { ...another, customerName: 'Different' },
            sameKey,
          )
        ).status,
        409,
      );
      assert.equal((await issue(session, walkIn)).status, 409);
      const beforeCall = await snapshot(session);
      assert.equal(beforeCall.counts.WAITING, 3);
      await sessionAction(session, 'CLOSE', 409);
      await tokenAction(session, first.id, 'START', {}, 409);
      const concurrent = await Promise.all([
        call(session, beforeCall.revision),
        call(session, beforeCall.revision, ownerCookie),
      ]);
      assert.deepEqual(
        concurrent.map(({ status }) => status).sort(),
        [200, 409],
      );
      const { token: called } = await concurrent
        .find(({ status }) => status === 200)
        .json();
      assert.equal(called.number, Math.min(second.number, third.number));
      assert.equal((await snapshot(session)).currentTokens[0].id, called.id);
      await sessionAction(session, 'PAUSE');
      assert.equal(
        (await call(session, (await snapshot(session)).revision)).status,
        409,
      );
      await tokenAction(session, called.id, 'RECALL');
      await tokenAction(session, called.id, 'START');
      assert.equal(
        (await tokenAction(session, called.id, 'COMPLETE')).status,
        'COMPLETED',
      );
      const history = await detail(session, called.id);
      assert.deepEqual(
        history.events.map(({ action }) => action),
        ['ISSUED', 'CHECKED_IN', 'CALLED', 'RECALLED', 'STARTED', 'COMPLETED'],
      );
      assert.equal('issuanceFingerprint' in history, false);
      await sessionAction(session, 'RESUME');

      await tokenAction(session, first.id, 'CHECK_IN');
      const checkedIn = await snapshot(session);
      await tokenAction(session, first.id, 'CHECK_IN');
      assert.equal((await snapshot(session)).revision, checkedIn.revision);
      assert.equal(
        (await (await call(session, checkedIn.revision)).json()).token.id,
        first.id,
      );
      await tokenAction(session, first.id, 'SKIP');
      assert.equal(
        (await tokenAction(session, first.id, 'REQUEUE')).number,
        first.number,
      );
      await tokenAction(session, first.id, 'ASSIGN', { providerId: null });
      await tokenAction(session, first.id, 'ASSIGN', { providerId: desk.id });
      const filtered = await (
        await expectStatus(
          200,
          `${session}/tokens?status=WAITING&providerId=${desk.id}&limit=1`,
          receptionistCookie,
        )
      ).json();
      assert.equal(filtered.total, 1);
      assert.equal(filtered.items[0].id, first.id);
      const remaining = called.id === second.id ? third : second;
      assert.equal(
        (await (await call(session, (await snapshot(session)).revision)).json())
          .token.id,
        remaining.id,
      );
      await tokenAction(session, remaining.id, 'NO_SHOW', {}, 400);
      await tokenAction(session, remaining.id, 'NO_SHOW', {
        reason: 'NO_RESPONSE',
      });
      await tokenAction(session, first.id, 'CANCEL', {
        reason: 'CUSTOMER_REQUEST',
      });
      await sessionAction(session, 'CLOSE');
      const replay = await issue(session, walkIn, firstKey);
      assert.equal(replay.status, 201);
      assert.equal((await replay.json()).id, first.id);

      const ending = await open(await makeQueue('Z'));
      const skipped = await (
        await issue(ending, { customerName: 'Skipped Guest', checkIn: true })
      ).json();
      const serving = await (
        await issue(ending, { customerName: 'Serving Guest', checkIn: true })
      ).json();
      const waiting = await (
        await issue(ending, { customerName: 'Waiting Guest' })
      ).json();
      await call(ending, (await snapshot(ending)).revision);
      await tokenAction(ending, skipped.id, 'SKIP');
      await call(ending, (await snapshot(ending)).revision);
      await tokenAction(ending, serving.id, 'START');
      await sessionAction(ending, 'CLOSE', 409);
      await sessionAction(ending, 'END_DAY');
      const ended = await snapshot(ending);
      assert.equal(ended.status, 'CLOSED');
      assert.equal(ended.counts.NO_SHOW, 1);
      assert.equal(ended.counts.COMPLETED, 1);
      assert.equal(ended.counts.CANCELLED, 1);
      const cancelled = await detail(ending, waiting.id);
      assert.equal(cancelled.status, 'CANCELLED');
      assert.equal(cancelled.events.at(-1).reason, 'DAY_ENDED');
      await sessionAction(ending, 'END_DAY', 409);

      const nextSession = await open(queueId);
      const otherSession = await open(await makeQueue('X'));
      await expectStatus(
        404,
        `${otherSession}/tokens/${first.id}`,
        ownerCookie,
      );
      assert.equal((await issue(nextSession, another)).status, 201);
      assert.equal((await issue(otherSession, another)).status, 201);
      const [nextState, otherState] = await Promise.all([
        snapshot(nextSession),
        snapshot(otherSession),
      ]);
      const competition = await Promise.all([
        call(nextSession, nextState.revision),
        call(otherSession, otherState.revision),
      ]);
      assert.deepEqual(
        competition.map(({ status }) => status).sort(),
        [200, 409],
      );
      const calls = await Promise.all([
        snapshot(nextSession),
        snapshot(otherSession),
      ]);
      assert.equal(
        calls.reduce((total, state) => total + state.counts.CALLED, 0),
        1,
      );
      assert.equal(
        calls.reduce((total, state) => total + state.counts.WAITING, 0),
        1,
      );

      const closingSession = await open(await makeQueue('Y'));
      const [issuedDuringClose, close] = await Promise.all([
        issue(closingSession, walkIn),
        send(`${closingSession}/actions`, receptionistCookie, 'POST', {
          action: 'CLOSE',
        }),
      ]);
      if (close.status === 200) assert.equal(issuedDuringClose.status, 409);
      else
        assert.deepEqual([issuedDuringClose.status, close.status], [201, 409]);
    },
  );

  await t.test(
    'staff invitations grant access once and require the intended account',
    async () => {
      const invites = `${tenantPath}/staff-invitations`;
      const publicInvite = 'auth/staff-invitation';
      const email = `invite-${key}@example.test`;
      const input = { email, role: 'RECEPTIONIST' };
      await expectStatus(403, invites, receptionistCookie, 'POST', input);
      await expectStatus(400, invites, ownerCookie, 'POST', {
        ...input,
        role: 'OWNER',
      });
      const created = await (
        await expectStatus(201, invites, ownerCookie, 'POST', input)
      ).json();
      assert.equal(created.delivery, 'copy');
      assert.equal(typeof created.code, 'string');
      await expectStatus(409, invites, ownerCookie, 'POST', input);
      const list = await (await expectStatus(200, invites, ownerCookie)).json();
      assert.equal(list.items[0].email, email);
      assert.equal('code' in list.items[0], false);
      assert.equal('tokenHash' in list.items[0], false);
      const replacement = await (
        await expectStatus(
          200,
          `${invites}/${created.id}/resend`,
          ownerCookie,
          'POST',
        )
      ).json();
      await expectStatus(404, `${publicInvite}/preview`, undefined, 'POST', {
        code: created.code,
      });
      const preview = await (
        await expectStatus(200, `${publicInvite}/preview`, undefined, 'POST', {
          code: replacement.code,
        })
      ).json();
      assert.equal(preview.account, 'new');
      assert.equal(preview.email, email);
      assert.equal(await prisma.user.count({ where: { email } }), 0);
      const setup = {
        code: replacement.code,
        firstName: 'Invite',
        lastName: 'Test',
        password,
      };
      const claims = await Promise.all([
        send(`${publicInvite}/setup`, undefined, 'POST', setup),
        send(`${publicInvite}/setup`, undefined, 'POST', setup),
      ]);
      const createdAccount = await prisma.user.findUniqueOrThrow({
        where: { email },
        select: { id: true },
      });
      userId.in.push(createdAccount.id);
      assert.deepEqual(claims.map(({ status }) => status).sort(), [204, 404]);
      const newCookie = await login({ email });
      await expectStatus(200, `${tenantPath}/queues`, newCookie);
      await expectStatus(403, `${tenantPath}/memberships`, newCookie);

      const existing = await makeUser('existing-invite');
      const existingInvite = await (
        await expectStatus(201, invites, ownerCookie, 'POST', {
          email: existing.email,
          role: 'RECEPTIONIST',
        })
      ).json();
      const existingPreview = await (
        await expectStatus(200, `${publicInvite}/preview`, undefined, 'POST', {
          code: existingInvite.code,
        })
      ).json();
      assert.equal(existingPreview.account, 'existing');
      await expectStatus(409, `${publicInvite}/setup`, undefined, 'POST', {
        ...setup,
        code: existingInvite.code,
      });
      await expectStatus(
        403,
        `${publicInvite}/accept`,
        receptionistCookie,
        'POST',
        { code: existingInvite.code },
      );
      await expectStatus(
        200,
        `${publicInvite}/accept`,
        await login(existing),
        'POST',
        { code: existingInvite.code },
      );
      const revoked = await (
        await expectStatus(201, invites, ownerCookie, 'POST', {
          email: `revoke-${key}@example.test`,
          role: 'SERVICE_PROVIDER',
        })
      ).json();
      await expectStatus(
        204,
        `${invites}/${revoked.id}`,
        ownerCookie,
        'DELETE',
      );
      await expectStatus(404, `${publicInvite}/preview`, undefined, 'POST', {
        code: revoked.code,
      });
    },
  );

  await t.test(
    'staff management protects roles and restricts membership changes to the current tenant',
    async () => {
      const members = `${tenantPath}/memberships`;
      const ownerMembership = await prisma.membership.findUniqueOrThrow({
        where: {
          organizationId_userId: { organizationId: alpha.id, userId: owner.id },
        },
      });
      const admin = await makeUser('admin');
      const staff = await makeUser('staff');
      const alreadyInBeta = await prisma.membership.create({
        data: {
          organizationId: beta.id,
          userId: staff.id,
          role: 'RECEPTIONIST',
        },
      });

      await expectStatus(403, members, receptionistCookie);
      await expectStatus(404, members, ownerCookie, 'POST', {
        email: `unknown-${key}@example.test`,
        role: 'RECEPTIONIST',
      });
      await expectStatus(201, members, ownerCookie, 'POST', {
        email: admin.email,
        role: 'ADMIN',
      });
      const adminCookie = await login(admin);
      await expectStatus(403, members, adminCookie, 'POST', {
        email: staff.email,
        role: 'OWNER',
      });
      const added = await (
        await expectStatus(201, members, adminCookie, 'POST', {
          email: ` ${staff.email.toUpperCase()} `,
          role: 'RECEPTIONIST',
        })
      ).json();
      assert.equal(added.user.id, staff.id);
      assert.equal(Object.hasOwn(added.user, 'passwordHash'), false);
      await expectStatus(409, members, adminCookie, 'POST', {
        email: staff.email,
        role: 'RECEPTIONIST',
      });
      const current = `${members}/${added.id}`;
      await expectStatus(
        404,
        `${members}/${alreadyInBeta.id}`,
        adminCookie,
        'PATCH',
        { status: 'INACTIVE' },
      );
      await expectStatus(403, current, adminCookie, 'PATCH', { role: 'ADMIN' });
      await expectStatus(
        403,
        `${members}/${ownerMembership.id}`,
        adminCookie,
        'PATCH',
        { status: 'INACTIVE' },
      );
      await expectStatus(
        409,
        `${members}/${ownerMembership.id}`,
        ownerCookie,
        'PATCH',
        { role: 'ADMIN' },
      );
      await expectStatus(
        409,
        `${members}/${ownerMembership.id}`,
        ownerCookie,
        'PATCH',
        { status: 'INACTIVE' },
      );

      const staffCookie = await login(staff);
      await expectStatus(200, tenantPath, staffCookie);
      await expectStatus(200, current, adminCookie, 'PATCH', {
        role: 'SERVICE_PROVIDER',
        status: 'INACTIVE',
      });
      await expectStatus(403, tenantPath, staffCookie);
      await expectStatus(200, `organizations/${beta.id}`, staffCookie);
      const listed = await (
        await expectStatus(
          200,
          `${members}?role=SERVICE_PROVIDER&status=INACTIVE&sortBy=name`,
          adminCookie,
        )
      ).json();
      assert.deepEqual(
        listed.items.map(({ id }) => id),
        [added.id],
      );
      assert.equal(listed.total, 1);
      await expectStatus(200, current, ownerCookie, 'PATCH', {
        status: 'ACTIVE',
      });
      await expectStatus(200, tenantPath, staffCookie);
    },
  );

  const swagger = await send('docs-json');
  assert.equal(swagger.status, 200);
  const document = await swagger.json();
  assert.ok(
    document.paths[
      '/api/v1/organizations/{organizationId}/branches'
    ].get.parameters.some(
      ({ name, in: location }) =>
        name === 'organizationId' && location === 'path',
    ),
  );
});
