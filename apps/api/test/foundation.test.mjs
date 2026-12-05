import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import process from 'node:process';
import { test } from 'node:test';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import {
  JwtAuthGuard,
  RequireTenant,
  TenantAccessGuard,
} from '../dist/common/access.js';

test('the API serves liveness and OpenAPI with safe errors and restricted CORS', async (t) => {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://127.0.0.1:1/qms_test',
    REDIS_URL: 'redis://127.0.0.1:1',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    CORS_ORIGINS: 'http://localhost:3000',
    SWAGGER_ENABLED: 'true',
  });

  const { createApp } = await import('../dist/main.js');
  const app = await createApp();
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;

  const live = await fetch(`${base}/health/live`, {
    headers: { Origin: 'http://localhost:3000' },
  });
  assert.equal(live.status, 200);
  assert.deepEqual(await live.json(), { status: 'ok' });
  assert.equal(
    live.headers.get('access-control-allow-origin'),
    'http://localhost:3000',
  );
  assert.equal(live.headers.get('x-content-type-options'), 'nosniff');

  const missing = await fetch(`${base}/missing`, {
    headers: {
      Origin: 'http://localhost:3001',
      'X-Request-ID': 'untrusted-id',
    },
  });
  const requestId = missing.headers.get('x-request-id');
  assert.match(requestId, /^[0-9a-f-]{36}$/);
  assert.equal(missing.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(await missing.json(), {
    statusCode: 404,
    message: 'Cannot GET /api/v1/missing',
    requestId,
  });

  const docs = await fetch(`${base}/docs-json`);
  assert.equal(docs.status, 200);
  assert.ok((await docs.json()).paths['/api/v1/health/ready']);

  const ready = await fetch(`${base}/health/ready`);
  assert.equal(ready.status, 503);
  assert.deepEqual(await ready.json(), {
    statusCode: 503,
    message: 'Service Unavailable',
    requestId: ready.headers.get('x-request-id'),
  });
});

test('the guards require valid JWTs and enforce tenant access and roles', async () => {
  const jwt = new JwtService({ secret: randomBytes(32).toString('hex') });
  const reflector = new Reflector();
  const authenticate = new JwtAuthGuard(reflector, jwt);
  const userId = randomUUID();
  const organizationId = randomUUID();
  const request = { cookies: {}, params: { organizationId } };
  class Controller {
    handler() {}
  }
  RequireTenant('ADMIN')(
    Controller.prototype,
    'handler',
    Object.getOwnPropertyDescriptor(Controller.prototype, 'handler'),
  );
  const context = {
    getHandler: () => Controller.prototype.handler,
    getClass: () => Controller,
    switchToHttp: () => ({ getRequest: () => request }),
  };

  await assert.rejects(authenticate.canActivate(context), { status: 401 });
  request.cookies.qms_access = jwt.sign({ sub: userId }, { expiresIn: '1m' });
  assert.equal(await authenticate.canActivate(context), true);
  assert.deepEqual(request.user, { id: userId });

  const closed = new TenantAccessGuard(reflector, {
    findActiveTenant: async () => null,
  });
  await assert.rejects(closed.canActivate(context), { status: 403 });

  let membership = { organizationId: randomUUID(), role: 'ADMIN' };
  const authorize = new TenantAccessGuard(reflector, {
    findActiveTenant: async (requestedUserId, requestedOrganizationId) => {
      assert.equal(requestedUserId, userId);
      assert.equal(requestedOrganizationId, organizationId);
      return membership;
    },
  });
  await assert.rejects(authorize.canActivate(context), { status: 403 });
  membership = { organizationId, role: 'RECEPTIONIST' };
  await assert.rejects(authorize.canActivate(context), { status: 403 });
  membership = { organizationId, role: 'ADMIN' };
  assert.equal(await authorize.canActivate(context), true);
  assert.deepEqual(request.tenant, membership);
});
