import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { JwtService } from '@nestjs/jwt';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { bootstrapAdmin } from '../dist/modules/auth/bootstrap-admin.js';
import { hashPassword } from '../dist/modules/auth/password.js';
import { MembershipsService } from '../dist/modules/memberships/memberships.service.js';

const origin = 'http://localhost:3000';
const secret = () => randomBytes(18).toString('base64url');

function readCookies(response) {
  return Object.fromEntries(
    response.headers.getSetCookie().map((header) => {
      const pair = header.split(';', 1)[0];
      const separator = pair.indexOf('=');
      return [pair.slice(0, separator), pair.slice(separator + 1)];
    }),
  );
}

test('staff sessions rotate and revoke, browser mutations require a trusted origin, and owner changes are protected', async (t) => {
  assert.ok(
    env.QMS_TEST_DATABASE_URL && env.QMS_TEST_REDIS_URL,
    'Set the disposable database and Redis URLs',
  );
  const database = new URL(env.QMS_TEST_DATABASE_URL);
  const redis = new URL(env.QMS_TEST_REDIS_URL);
  const loopback = ['127.0.0.1', 'localhost', '[::1]'];
  assert.ok(
    ['postgres:', 'postgresql:'].includes(database.protocol) &&
      loopback.includes(database.hostname),
  );
  assert.equal(database.pathname, '/qms_test');
  assert.ok(redis.protocol === 'redis:' && loopback.includes(redis.hostname));

  Object.assign(env, {
    NODE_ENV: 'test',
    DATABASE_URL: database.href,
    REDIS_URL: redis.href,
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_ACCESS_TTL_SECONDS: '180',
    REFRESH_SESSION_TTL_SECONDS: '3600',
    AUTH_COOKIE_SAME_SITE: 'lax',
    AUTH_COOKIE_DOMAIN: '',
    CORS_ORIGINS: origin,
  });
  const { createApp } = await import('../dist/main.js');
  const app = await createApp();
  const prisma = app.get(PRISMA);
  const memberships = app.get(MembershipsService);
  const userIds = [];
  const organizationIds = [];
  t.after(async () => {
    try {
      await prisma.$transaction([
        prisma.auditLog.deleteMany({ where: { actorUserId: { in: userIds } } }),
        prisma.refreshSession.deleteMany({
          where: { userId: { in: userIds } },
        }),
        prisma.membership.deleteMany({
          where: { organizationId: { in: organizationIds } },
        }),
        prisma.organization.deleteMany({
          where: { id: { in: organizationIds } },
        }),
        prisma.user.deleteMany({ where: { id: { in: userIds } } }),
      ]);
    } finally {
      await app.close();
    }
  });
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1/auth`;

  function request(
    path,
    { method = 'GET', requestOrigin = origin, cookies = {}, body } = {},
  ) {
    const headers = {
      Cookie: Object.entries(cookies)
        .map(([key, value]) => `${key}=${value}`)
        .join('; '),
    };
    if (requestOrigin) headers.Origin = requestOrigin;
    if (body) headers['Content-Type'] = 'application/json';
    return fetch(`${base}/${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  const post = (path, options) => request(path, { ...options, method: 'POST' });
  const key = randomUUID();
  const adminEmail = `platform-${key}@example.test`;
  const password = secret();
  assert.equal(await bootstrapAdmin(prisma, adminEmail, password), 'created');
  const superAdmin = await prisma.user.findUniqueOrThrow({
    where: { email: adminEmail },
  });
  userIds.push(superAdmin.id);
  assert.equal(
    await bootstrapAdmin(prisma, adminEmail, secret()),
    'already-present',
  );
  await assert.rejects(
    bootstrapAdmin(prisma, `other-${key}@example.test`, secret()),
    /already exists/,
  );
  assert.equal(
    await prisma.auditLog.count({
      where: {
        actorUserId: superAdmin.id,
        action: 'platform.super_admin_bootstrapped',
      },
    }),
    1,
  );

  const login = (email, suppliedPassword, requestOrigin) =>
    post('login', {
      body: { email, password: suppliedPassword },
      requestOrigin,
    });
  assert.equal((await login(adminEmail, password, null)).status, 403);
  assert.equal(
    (await login(adminEmail, password, 'https://untrusted.example')).status,
    403,
  );
  const invalid = await login(adminEmail, 'wrong-password');
  const unknown = await login(`missing-${key}@example.test`, 'wrong-password');
  assert.equal(invalid.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal((await invalid.json()).message, (await unknown.json()).message);

  const loginResponse = await login(` ${adminEmail.toUpperCase()} `, password);
  assert.equal(loginResponse.status, 204);
  assert.equal(loginResponse.headers.get('Cache-Control'), 'no-store');
  const [accessHeader, refreshHeader] = loginResponse.headers.getSetCookie();
  assert.match(accessHeader, /Path=\/;.*HttpOnly.*SameSite=Lax/);
  assert.match(refreshHeader, /Path=\/api\/v1\/auth;.*HttpOnly.*SameSite=Lax/);
  const cookies = readCookies(loginResponse);
  const me = await request('me', { cookies });
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), {
    id: superAdmin.id,
    email: adminEmail,
    firstName: 'Platform',
    lastName: 'Administrator',
    platformRole: 'SUPER_ADMIN',
  });
  assert.deepEqual(
    await (await request('memberships', { cookies })).json(),
    [],
  );

  const jwt = app.get(JwtService);
  const { sid, sub, exp, iat } = jwt.decode(cookies.qms_access);
  assert.equal(exp - iat, 180);
  const session = await prisma.refreshSession.findUniqueOrThrow({
    where: { id: sid },
    select: { tokenHash: true, createdAt: true, expiresAt: true },
  });
  assert.equal(
    session.tokenHash,
    createHash('sha256').update(cookies.qms_refresh).digest('hex'),
  );
  assert.ok(Math.abs(session.expiresAt - session.createdAt - 3_600_000) < 5000);
  const expired = jwt.sign({ sub, sid }, { expiresIn: -1 });
  assert.equal(
    (await request('me', { cookies: { qms_access: expired } })).status,
    401,
  );
  assert.equal(
    (
      await request('me', {
        cookies: { qms_access: jwt.sign({ sub: randomUUID(), sid }) },
      })
    ).status,
    401,
  );

  const [first, second] = await Promise.all([
    post('refresh', { cookies }),
    post('refresh', { cookies }),
  ]);
  assert.deepEqual([first.status, second.status].sort(), [204, 401]);
  const rotated = readCookies(first.status === 204 ? first : second);
  assert.notEqual(rotated.qms_refresh, cookies.qms_refresh);
  assert.equal((await post('refresh', { cookies })).status, 401);
  assert.equal(
    (await post('logout', { cookies: rotated, requestOrigin: null })).status,
    403,
  );
  const logout = await post('logout', {
    cookies: { qms_access: rotated.qms_access },
  });
  assert.equal(logout.status, 204);
  assert.deepEqual(readCookies(logout), { qms_access: '', qms_refresh: '' });
  assert.equal((await request('me', { cookies })).status, 401);
  assert.equal((await post('refresh', { cookies: rotated })).status, 401);

  const limitedEmail = `limited-${key}@example.test`;
  for (let attempt = 0; attempt < 5; attempt++)
    assert.equal((await login(limitedEmail, 'wrong-password')).status, 401);
  assert.equal(
    (await login(` ${limitedEmail.toUpperCase()} `, 'wrong-password')).status,
    429,
  );

  const org = await prisma.organization.create({
    data: {
      name: 'Auth test',
      slug: `auth-${key}`,
      businessCategory: 'OTHER',
      email: 'auth@example.test',
      phone: '0000000000',
    },
  });
  organizationIds.push(org.id);
  const createMember = async (label, role) => {
    const user = await prisma.user.create({
      data: {
        email: `${label}-${key}@example.test`,
        firstName: 'Test',
        lastName: label,
        passwordHash: await hashPassword(password),
      },
    });
    userIds.push(user.id);
    return prisma.membership.create({
      data: { userId: user.id, organizationId: org.id, role },
    });
  };
  const owner = await createMember('owner', 'OWNER');
  const coOwner = await createMember('co-owner', 'OWNER');
  const admin = await createMember('administrator', 'ADMIN');
  const receptionist = await createMember('receptionist', 'RECEPTIONIST');
  const tenant = { organizationId: org.id, role: 'OWNER' };
  await assert.rejects(
    memberships.updateAccess(admin.userId, tenant, admin.id, { role: 'OWNER' }),
    { status: 403 },
  );
  await assert.rejects(
    memberships.updateAccess(admin.userId, tenant, receptionist.id, {
      role: 'ADMIN',
    }),
    { status: 403 },
  );

  const changes = await Promise.allSettled(
    [owner, coOwner].map((member) =>
      memberships.updateAccess(member.userId, tenant, member.id, {
        status: 'INACTIVE',
      }),
    ),
  );
  assert.equal(
    changes.filter(({ status }) => status === 'fulfilled').length,
    1,
  );
  assert.equal(
    changes.find(({ status }) => status === 'rejected')?.reason.status,
    409,
  );
  const last = await prisma.membership.findFirstOrThrow({
    where: { organizationId: org.id, status: 'ACTIVE', role: 'OWNER' },
  });
  await assert.rejects(
    memberships.updateAccess(last.userId, tenant, last.id, { role: 'ADMIN' }),
    { status: 409 },
  );
  assert.equal(
    await prisma.auditLog.count({
      where: { organizationId: org.id, action: 'membership.access_updated' },
    }),
    1,
  );

  const staffLogin = await login(`receptionist-${key}@example.test`, password);
  const staffCookies = readCookies(staffLogin);
  const assigned = await request('memberships', { cookies: staffCookies });
  assert.equal(assigned.status, 200);
  assert.deepEqual(await assigned.json(), [
    {
      role: 'RECEPTIONIST',
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        businessCategory: 'OTHER',
        status: 'ACTIVE',
      },
      allBranches: true,
      plan: { state: 'ACTIVE', features: [], pausesOn: null },
    },
  ]);
  await prisma.organization.update({
    where: { id: org.id },
    data: { status: 'INACTIVE' },
  });
  assert.deepEqual(
    (
      await (await request('memberships', { cookies: staffCookies })).json()
    ).map(({ organization }) => organization.status),
    ['INACTIVE'],
  );
  await prisma.user.update({
    where: { id: receptionist.userId },
    data: { status: 'INACTIVE' },
  });
  assert.equal((await request('me', { cookies: staffCookies })).status, 401);
  assert.equal((await post('refresh', { cookies: staffCookies })).status, 401);
});
