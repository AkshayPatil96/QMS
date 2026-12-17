import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { Controller, Get, Module, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import cookieParser from 'cookie-parser';
import {
  ACCESS_TOKEN_COOKIE,
  CurrentTenant,
  RequireOrganizationPermission,
  RequirePlatformPermission,
} from '../dist/common/access.js';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';

// Exercise the real global guards without exposing a production probe route.
class TenantProbe {
  member(tenant) {
    return tenant;
  }

  admin(tenant) {
    return tenant;
  }
}

const probe = TenantProbe.prototype;
Controller('organizations/:organizationId')(TenantProbe);
Post('member')(
  probe,
  'member',
  Object.getOwnPropertyDescriptor(probe, 'member'),
);
CurrentTenant()(probe, 'member', 0);
Get('admin')(probe, 'admin', Object.getOwnPropertyDescriptor(probe, 'admin'));
RequireOrganizationPermission('organization:manage')(
  probe,
  'admin',
  Object.getOwnPropertyDescriptor(probe, 'admin'),
);
CurrentTenant()(probe, 'admin', 0);

class PlatformProbe {
  check() {
    return { ok: true };
  }
}
const platformProbe = PlatformProbe.prototype;
Controller('admin')(PlatformProbe);
Get('permission-probe')(
  platformProbe,
  'check',
  Object.getOwnPropertyDescriptor(platformProbe, 'check'),
);
RequirePlatformPermission('platform:organizations:manage')(
  platformProbe,
  'check',
  Object.getOwnPropertyDescriptor(platformProbe, 'check'),
);

test('tenant routes enforce the signed identity and current membership, role, and status', async (t) => {
  assert.ok(
    env.QMS_TEST_DATABASE_URL,
    'Set QMS_TEST_DATABASE_URL to a local qms_test database',
  );
  const url = new URL(env.QMS_TEST_DATABASE_URL);
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  assert.equal(url.pathname, '/qms_test');

  Object.assign(env, {
    NODE_ENV: 'test',
    DATABASE_URL: url.href,
    REDIS_URL: 'redis://127.0.0.1:1',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    CORS_ORIGINS: 'http://localhost:3000',
  });
  const { AppModule } = await import('../dist/app.module.js');
  class TestModule {}
  Module({ imports: [AppModule], controllers: [TenantProbe, PlatformProbe] })(
    TestModule,
  );

  const app = await NestFactory.create(TestModule, {
    logger: false,
    abortOnError: false,
  });
  const prisma = app.get(PRISMA);
  const orgIds = [];
  const userIds = [];
  t.after(async () => {
    try {
      await prisma.$transaction([
        prisma.refreshSession.deleteMany({
          where: { userId: { in: userIds } },
        }),
        prisma.membership.deleteMany({
          where: { organizationId: { in: orgIds } },
        }),
        prisma.organization.deleteMany({ where: { id: { in: orgIds } } }),
        prisma.user.deleteMany({ where: { id: { in: userIds } } }),
      ]);
    } finally {
      await app.close();
    }
  });

  const key = randomUUID();
  const createOrg = async (label) => {
    const org = await prisma.organization.create({
      data: {
        name: `Test ${label}`,
        slug: `${label}-${key}`,
        businessCategory: 'OTHER',
        email: `${label}@example.test`,
        phone: '0000000000',
      },
    });
    orgIds.push(org.id);
    return org.id;
  };
  const createUser = async (label, platformRole) => {
    const user = await prisma.user.create({
      data: {
        firstName: 'Test',
        lastName: label,
        email: `${label}-${key}@example.test`,
        passwordHash: 'fixture-hash',
        platformRole,
      },
    });
    userIds.push(user.id);
    return user.id;
  };
  const alpha = await createOrg('alpha');
  const beta = await createOrg('beta');
  const other = await createOrg('other');
  const staffId = await createUser('staff', 'USER');
  const platformAdminId = await createUser('platform-admin', 'SUPER_ADMIN');
  await prisma.membership.createMany({
    data: [
      { userId: staffId, organizationId: alpha, role: 'ADMIN' },
      { userId: staffId, organizationId: beta, role: 'RECEPTIONIST' },
    ],
  });

  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  await app.listen(0, '127.0.0.1');
  const api = `${await app.getUrl()}/api/v1`;
  const base = `${api}/organizations`;
  const jwt = app.get(JwtService);
  const issue = async (userId) => {
    const session = await prisma.refreshSession.create({
      data: {
        userId,
        tokenHash: randomBytes(32).toString('hex'),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    return jwt.sign({ sub: userId, sid: session.id });
  };
  const staffToken = await issue(staffId);
  const platformToken = await issue(platformAdminId);

  function member(
    organizationId,
    token = staffToken,
    bodyOrganizationId = alpha,
  ) {
    const headers = {
      'Content-Type': 'application/json',
      Origin: 'http://localhost:3000',
    };
    if (token) headers.Cookie = `${ACCESS_TOKEN_COOKIE}=${token}`;
    return fetch(`${base}/${organizationId}/member`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ organizationId: bodyOrganizationId }),
    });
  }

  assert.equal((await member(alpha, null)).status, 401);
  assert.equal(
    (await member(alpha, jwt.sign({ sub: 'not-a-user-id' }))).status,
    401,
  );
  assert.equal((await member('not-an-organization-id')).status, 400);
  const denied = await member(other);
  assert.equal(denied.status, 403);
  const unknown = await member(randomUUID());
  assert.equal(unknown.status, 403);
  assert.deepEqual(await unknown.json(), await denied.json());
  assert.equal((await member(alpha, platformToken)).status, 403);

  const [alphaResponse, betaResponse] = await Promise.all([
    member(alpha.toUpperCase(), staffToken, beta),
    member(beta, staffToken, alpha),
  ]);
  assert.equal(alphaResponse.status, 201);
  assert.deepEqual(await alphaResponse.json(), {
    organizationId: alpha,
    role: 'ADMIN',
    branchIds: null,
  });
  assert.equal(betaResponse.status, 201);
  assert.deepEqual(await betaResponse.json(), {
    organizationId: beta,
    role: 'RECEPTIONIST',
    branchIds: null,
  });

  const headers = { Cookie: `${ACCESS_TOKEN_COOKIE}=${staffToken}` };
  assert.equal(
    (await fetch(`${api}/admin/permission-probe`, { headers })).status,
    403,
  );
  assert.equal(
    (
      await fetch(`${api}/admin/permission-probe`, {
        headers: { Cookie: `${ACCESS_TOKEN_COOKIE}=${platformToken}` },
      })
    ).status,
    200,
  );
  assert.equal(
    (await fetch(`${base}/${alpha}/admin`, { headers })).status,
    200,
  );
  assert.equal((await fetch(`${base}/${beta}/admin`, { headers })).status, 403);

  const membership = { organizationId: alpha, userId: staffId };
  await prisma.membership.update({
    where: { organizationId_userId: membership },
    data: { status: 'INACTIVE' },
  });
  assert.equal((await member(alpha)).status, 403);

  await prisma.membership.update({
    where: { organizationId_userId: membership },
    data: { status: 'ACTIVE' },
  });
  await prisma.organization.update({
    where: { id: beta },
    data: { status: 'INACTIVE' },
  });
  assert.equal((await member(beta)).status, 403);

  await prisma.user.update({
    where: { id: staffId },
    data: { status: 'INACTIVE' },
  });
  assert.equal((await member(alpha)).status, 401);
});
