import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { hashPassword } from '../dist/modules/auth/password.js';

test('clinic profile data: fees, credentials, registration and translations', async (t) => {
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
  const organizationIds = [];
  const userIds = [];
  t.after(async () => {
    const organizationId = { in: organizationIds };
    try {
      await prisma.$transaction([
        prisma.auditLog.deleteMany({ where: { organizationId } }),
        prisma.refreshSession.deleteMany({
          where: { userId: { in: userIds } },
        }),
        prisma.providerAssignment.deleteMany({ where: { organizationId } }),
        prisma.serviceProvider.deleteMany({ where: { organizationId } }),
        prisma.branchService.deleteMany({ where: { organizationId } }),
        prisma.service.deleteMany({ where: { organizationId } }),
        prisma.membership.deleteMany({ where: { organizationId } }),
        prisma.branch.deleteMany({ where: { organizationId } }),
        prisma.businessSettings.deleteMany({ where: { organizationId } }),
        prisma.organization.deleteMany({ where: { id: organizationId } }),
        prisma.user.deleteMany({ where: { id: { in: userIds } } }),
      ]);
    } finally {
      await app.close();
    }
  });

  const key = randomUUID();
  const organization = await prisma.organization.create({
    data: {
      name: 'Profile Clinic',
      slug: `profile-clinic-${key}`,
      businessCategory: 'HEALTHCARE',
      email: 'clinic@example.test',
      phone: '0000000000',
      settings: { create: {} },
    },
  });
  organizationIds.push(organization.id);
  const password = randomBytes(18).toString('hex');
  const passwordHash = await hashPassword(password);
  const makeUser = async (lastName, role) => {
    const user = await prisma.user.create({
      data: {
        firstName: 'Test',
        lastName,
        email: `${lastName}-${key}@example.test`,
        passwordHash,
        memberships: { create: { role, organizationId: organization.id } },
      },
    });
    userIds.push(user.id);
    return user;
  };
  const owner = await makeUser('owner', 'OWNER');
  const receptionist = await makeUser('receptionist', 'RECEPTIONIST');
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const send = async (path, cookie, method = 'GET', body) => {
    const headers = { Origin: origin, Cookie: cookie };
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${base}/${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  const login = async ({ email }) => {
    const response = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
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
  const tenant = `organizations/${organization.id}`;
  const ok = async (path, method, body, status = 200) => {
    const response = await send(path, ownerCookie, method, body);
    assert.equal(response.status, status, `${method} ${path}`);
    return response.body;
  };
  const rejected = async (path, method, body) =>
    assert.equal(
      (await send(path, ownerCookie, method, body)).status,
      400,
      `${method} ${path} ${JSON.stringify(body)}`,
    );

  await t.test('organization translations', async () => {
    const updated = await ok(tenant, 'PATCH', {
      translations: { mr: { name: 'प्रोफाइल क्लिनिक' }, hi: { name: '' } },
    });
    assert.deepEqual(updated.translations, {
      mr: { name: 'प्रोफाइल क्लिनिक' },
    });
    await rejected(tenant, 'PATCH', { translations: { mr: { city: 'x' } } });
    assert.equal(
      (await ok(tenant, 'PATCH', { translations: null })).translations,
      null,
    );
  });

  const branch = await ok(
    `${tenant}/branches`,
    'POST',
    {
      name: 'Main Branch',
      slug: 'main',
      addressLine1: '1 Test Road',
      city: 'Pune',
      state: 'Maharashtra',
      postalCode: '411001',
    },
    201,
  );
  const branchPath = `${tenant}/branches/${branch.id}`;

  await t.test('branch registration and translations', async () => {
    assert.equal(branch.registrationNumber, null);
    assert.equal(branch.translations, null);
    const updated = await ok(branchPath, 'PATCH', {
      registrationNumber: ' REG-001 ',
      registrationAuthority: 'Pune Municipal Corporation',
      registrationValidUntil: '2028-03-31',
      translations: {
        mr: { name: 'मुख्य शाखा', city: 'पुणे' },
        hi: { name: 'मुख्य शाखा' },
      },
    });
    assert.equal(updated.registrationNumber, 'REG-001');
    assert.equal(updated.registrationAuthority, 'Pune Municipal Corporation');
    assert.equal(updated.registrationValidUntil.slice(0, 10), '2028-03-31');
    assert.deepEqual(updated.translations.mr, {
      name: 'मुख्य शाखा',
      city: 'पुणे',
    });
    // Fields left out stay as they are.
    const renamed = await ok(branchPath, 'PATCH', { name: 'Main' });
    assert.equal(renamed.registrationNumber, 'REG-001');
    assert.deepEqual(renamed.translations, updated.translations);

    for (const registrationValidUntil of ['2028-02-30', '31-03-2028', 'soon'])
      await rejected(branchPath, 'PATCH', { registrationValidUntil });
    await rejected(branchPath, 'PATCH', { registrationNumber: '' });
    await rejected(branchPath, 'PATCH', {
      translations: { mr: { phone: '1' } },
    });

    const cleared = await ok(branchPath, 'PATCH', {
      registrationNumber: null,
      registrationAuthority: null,
      registrationValidUntil: null,
      translations: null,
    });
    assert.equal(cleared.registrationNumber, null);
    assert.equal(cleared.registrationAuthority, null);
    assert.equal(cleared.registrationValidUntil, null);
    assert.equal(cleared.translations, null);
  });

  const service = await ok(
    `${tenant}/services`,
    'POST',
    { name: 'Consultation', defaultDurationMinutes: 15 },
    201,
  );
  const provider = await ok(
    `${tenant}/providers`,
    'POST',
    { firstName: 'Mira', lastName: 'Shah', displayName: 'Dr. Mira Shah' },
    201,
  );

  await t.test('service translations', async () => {
    const servicePath = `${tenant}/services/${service.id}`;
    const updated = await ok(servicePath, 'PATCH', {
      translations: { mr: { name: 'सल्ला', description: 'तपासणी' } },
    });
    assert.deepEqual(updated.translations, {
      mr: { name: 'सल्ला', description: 'तपासणी' },
    });
    await rejected(servicePath, 'PATCH', {
      translations: { mr: { name: 'x'.repeat(121) } },
    });
  });

  await t.test('doctor credentials and translations', async () => {
    const providerPath = `${tenant}/providers/${provider.id}`;
    const updated = await ok(providerPath, 'PATCH', {
      qualifications: 'MBBS, MD (Medicine)',
      registrationCouncil: 'Maharashtra Medical Council',
      registrationNumber: 'MMC-1001',
      translations: {
        mr: { displayName: 'डॉ. मीरा शहा', qualifications: 'एमबीबीएस' },
      },
    });
    assert.equal(updated.qualifications, 'MBBS, MD (Medicine)');
    assert.equal(updated.registrationCouncil, 'Maharashtra Medical Council');
    assert.equal(updated.registrationNumber, 'MMC-1001');
    assert.equal(updated.translations.mr.displayName, 'डॉ. मीरा शहा');
    await rejected(providerPath, 'PATCH', {
      registrationNumber: 'x'.repeat(61),
    });
    const cleared = await ok(providerPath, 'PATCH', {
      qualifications: null,
      registrationCouncil: null,
      registrationNumber: null,
    });
    assert.equal(cleared.qualifications, null);
    assert.equal(cleared.registrationNumber, null);
    assert.ok(cleared.translations);
  });

  await t.test('branch service fees are audited', async () => {
    const offering = `${branchPath}/services/${service.id}`;
    assert.equal(
      (
        await send(offering, receptionistCookie, 'PUT', {
          status: 'ACTIVE',
          feePaise: 1,
        })
      ).status,
      403,
    );
    const missingFees = async () =>
      (await ok(`${tenant}/services?feeMissing=true`)).total;
    assert.equal(await missingFees(), 0, 'not offered anywhere yet');
    const created = await ok(offering, 'PUT', { status: 'ACTIVE' });
    assert.equal(created.feePaise, null);
    assert.equal(await missingFees(), 1);
    const priced = await ok(offering, 'PUT', {
      status: 'ACTIVE',
      feePaise: 50_000,
      feeNote: 'Per visit',
      translations: { mr: { feeNote: 'प्रति भेट' } },
    });
    assert.equal(priced.feePaise, 50_000);
    assert.equal(priced.feeNote, 'Per visit');
    assert.deepEqual(priced.translations, { mr: { feeNote: 'प्रति भेट' } });

    const statusOnly = await ok(offering, 'PUT', { status: 'INACTIVE' });
    assert.equal(statusOnly.feePaise, 50_000);
    assert.equal(statusOnly.feeNote, 'Per visit');

    const free = await ok(offering, 'PUT', { status: 'ACTIVE', feePaise: 0 });
    assert.equal(free.feePaise, 0);
    assert.equal(await missingFees(), 0, 'free is a fee');
    assert.equal(
      (await ok(`${tenant}/services?feeMissing=false`)).total,
      1,
      'false lists every service',
    );
    await rejected(`${tenant}/services?feeMissing=maybe`);

    for (const feePaise of [-1, 1.5, 100_000_001, '500'])
      await rejected(offering, 'PUT', { status: 'ACTIVE', feePaise });

    const logs = await prisma.auditLog.findMany({
      where: { entityId: priced.id, action: 'branch_service.updated' },
      orderBy: { createdAt: 'asc' },
    });
    assert.deepEqual(
      logs.map(({ metadata }) => metadata.fee ?? null),
      [null, { from: null, to: 50_000 }, null, { from: 50_000, to: 0 }],
    );

    const cleared = await ok(offering, 'PUT', {
      status: 'ACTIVE',
      feePaise: null,
      feeNote: null,
      translations: null,
    });
    assert.equal(cleared.feePaise, null);
    assert.equal(cleared.feeNote, null);
    assert.equal(cleared.translations, null);
  });

  await t.test('doctor fee overrides the branch fee', async () => {
    const assignment = `${tenant}/providers/${provider.id}/assignments/${branch.id}/${service.id}`;
    const created = await ok(assignment, 'PUT', { status: 'ACTIVE' });
    assert.equal(created.feePaise, null);
    const priced = await ok(assignment, 'PUT', {
      status: 'ACTIVE',
      feePaise: 80_000,
    });
    assert.equal(priced.feePaise, 80_000);
    assert.equal(
      (await ok(assignment, 'PUT', { status: 'ACTIVE' })).feePaise,
      80_000,
    );
    await rejected(assignment, 'PUT', { status: 'ACTIVE', feePaise: -5 });
    const log = await prisma.auditLog.findFirst({
      where: { entityId: priced.id, action: 'provider_assignment.updated' },
      orderBy: { createdAt: 'desc' },
    });
    assert.ok(log);
    assert.equal(
      (await ok(assignment, 'PUT', { status: 'ACTIVE', feePaise: null }))
        .feePaise,
      null,
    );
  });
});
