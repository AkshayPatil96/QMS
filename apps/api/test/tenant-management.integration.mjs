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
        prisma.queueSession.deleteMany({ where: { organizationId } }),
        prisma.queue.deleteMany({ where: { organizationId } }),
        prisma.providerAssignment.deleteMany({ where: { organizationId } }),
        prisma.serviceProvider.deleteMany({ where: { organizationId } }),
        prisma.branchService.deleteMany({ where: { organizationId } }),
        prisma.service.deleteMany({ where: { organizationId } }),
        prisma.membership.deleteMany({ where: { organizationId } }),
        prisma.branch.deleteMany({ where: { organizationId } }),
        prisma.businessSettings.deleteMany({ where: { organizationId } }),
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
  const send = (path, cookie, method = 'GET', body) => {
    const headers = { Origin: origin };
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
  assert.equal(
    (await send(branchPath, ownerCookie, 'POST', input)).status,
    409,
  );
  const updated = await send(
    `${branchPath}/${branch.id}`,
    ownerCookie,
    'PATCH',
    { phone: null, status: 'INACTIVE' },
  );
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).phone, null);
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
