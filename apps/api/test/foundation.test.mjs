import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import process from 'node:process';
import { test } from 'node:test';
import { Reflector } from '@nestjs/core';
import {
  JwtAuthGuard,
  RequireTenant,
  TenantAccessGuard,
} from '../dist/common/access.js';
import { serviceDateAt } from '../dist/modules/queues/queue-session.js';
import { isPastServiceDate } from '../dist/modules/queues/token-lifecycle.js';
import { WhatsAppTestController } from '../dist/modules/notifications/whatsapp-test.module.js';
import { WhatsAppTestService } from '../dist/modules/notifications/whatsapp-test.service.js';

test('the queue service date uses the branch time zone at midnight', () => {
  const opening = new Date('2026-12-06T19:00:00Z');
  assert.equal(
    serviceDateAt(opening, 'Asia/Kolkata').toISOString(),
    '2026-12-07T00:00:00.000Z',
  );
  assert.equal(
    serviceDateAt(opening, 'America/New_York').toISOString(),
    '2026-12-06T00:00:00.000Z',
  );
});

test('a session from an earlier branch-local day is past', () => {
  const today = serviceDateAt(new Date(), 'Asia/Kolkata');
  const yesterday = new Date(today.getTime() - 86_400_000);
  assert.equal(isPastServiceDate(today, 'Asia/Kolkata'), false);
  assert.equal(isPastServiceDate(yesterday, 'Asia/Kolkata'), true);
});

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
  const { paths } = await docs.json();
  assert.ok(paths['/api/v1/health/ready']);
  assert.ok(paths['/api/v1/auth/login']);
  const whatsAppTest = await fetch(
    `${base}/admin/notifications/whatsapp-test`,
    { method: 'POST' },
  );
  assert.equal(whatsAppTest.status, 401);
  const queueSession =
    '/api/v1/organizations/{organizationId}/queue-sessions/{sessionId}';
  const issuance = paths[`${queueSession}/tokens`].post;
  assert.ok(
    issuance.parameters.some(
      (parameter) =>
        parameter.name === 'Idempotency-Key' &&
        parameter.in === 'header' &&
        parameter.required,
    ),
  );
  assert.ok(paths[`${queueSession}/call-next`].post.responses['409']);

  const ready = await fetch(`${base}/health/ready`);
  assert.equal(ready.status, 503);
  assert.deepEqual(await ready.json(), {
    statusCode: 503,
    message: 'Service Unavailable',
    requestId: ready.headers.get('x-request-id'),
  });
});

test('the visitor address comes from the proxy header only when it is valid', async () => {
  const { visitorAddress } = await import('../dist/common/http.js');
  const read = (value) => {
    const request = Object.create(
      { ip: '10.0.0.1' },
      { get: { value: (name) => (name === 'do-connecting-ip' ? value : '') } },
    );
    let passedOn = 0;
    visitorAddress('do-connecting-ip')(request, {}, () => passedOn++);
    assert.equal(passedOn, 1);
    return request.ip;
  };
  assert.equal(read('203.0.113.7'), '203.0.113.7');
  assert.equal(read('::ffff:203.0.113.7'), '203.0.113.7');
  assert.equal(read('2001:db8::7'), '2001:db8:0:0::/64');
  assert.equal(read('2001:DB8:0:0:ffff:1:2:3'), '2001:db8:0:0::/64');
  assert.equal(read('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2::/64');
  assert.equal(read('2001:db8:1:3::1'), '2001:db8:1:3::/64');
  assert.equal(read('fe80::1%eth0'), 'fe80:0:0:0::/64');
  assert.equal(read('::1'), '0:0:0:0::/64');
  assert.equal(read(undefined), '10.0.0.1');
  assert.equal(read('203.0.113.7, 198.51.100.1'), '10.0.0.1');
});

test('startup needs both Vercel settings or neither', async () => {
  const { validateEnvironment } = await import('../dist/config/environment.js');
  const values = {
    DATABASE_URL: 'postgresql://qms@127.0.0.1/qms',
    REDIS_URL: 'redis://127.0.0.1',
    JWT_ACCESS_SECRET: 'x'.repeat(32),
  };
  const both = { VERCEL_TOKEN: 'secret-token', VERCEL_PROJECT_ID: 'prj_1' };
  assert.equal(
    validateEnvironment({ ...values, ...both }).VERCEL_PROJECT_ID,
    'prj_1',
  );
  assert.doesNotThrow(() =>
    validateEnvironment({ ...values, VERCEL_TOKEN: '' }),
  );
  for (const key of Object.keys(both))
    assert.throws(
      () => validateEnvironment({ ...values, [key]: both[key] }),
      /^Error: Invalid or missing environment variables: set both VERCEL_TOKEN and VERCEL_PROJECT_ID or neither$/,
    );
});

test('startup says which file storage settings are missing', async () => {
  const { validateEnvironment } = await import('../dist/config/environment.js');
  assert.throws(
    () =>
      validateEnvironment({
        DATABASE_URL: 'postgresql://127.0.0.1:1/qms_test',
        REDIS_URL: 'redis://127.0.0.1:1',
        JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
        STORAGE_ENDPOINT: 'https://storage.example.test',
      }),
    /^Error: Invalid or missing environment variables: STORAGE_ACCESS_KEY_ID, /,
  );
});

test('only a platform superadmin can access the WhatsApp test route', async () => {
  const guard = new TenantAccessGuard(new Reflector(), {
    findActiveTenant: async () => assert.fail('Unexpected tenant lookup'),
  });
  const request = { params: {}, user: { platformRole: 'USER' } };
  const context = {
    getHandler: () => WhatsAppTestController.prototype.send,
    getClass: () => WhatsAppTestController,
    switchToHttp: () => ({ getRequest: () => request }),
  };
  await assert.rejects(guard.canActivate(context), { status: 403 });
  request.user.platformRole = 'SUPER_ADMIN';
  assert.equal(await guard.canActivate(context), true);
});

test('WhatsApp test sends only the fixed template to the configured recipient', async (t) => {
  const values = {
    WHATSAPP_TEST_PHONE_NUMBER_ID: '12345678',
    WHATSAPP_TEST_ACCESS_TOKEN: 'example-test-token',
  };
  const service = new WhatsAppTestService({ get: (key) => values[key] });
  const provider = t.mock.method(globalThis, 'fetch', async () =>
    globalThis.Response.json({ messages: [{ id: 'wamid.example' }] }),
  );
  assert.equal(service.enabled, false);
  await assert.rejects(service.send(), { status: 409 });
  assert.equal(provider.mock.callCount(), 0);

  values.WHATSAPP_TEST_RECIPIENT = '+15550123456';
  assert.equal(service.enabled, true);
  await service.send();
  const [url, options] = provider.mock.calls[0].arguments;
  assert.match(
    url,
    /^https:\/\/graph\.facebook\.com\/v\d+\.\d+\/12345678\/messages$/,
  );
  assert.equal(options.method, 'POST');
  assert.equal(options.headers.Authorization, 'Bearer example-test-token');
  assert.deepEqual(JSON.parse(options.body), {
    messaging_product: 'whatsapp',
    to: '15550123456',
    type: 'template',
    template: { name: 'hello_world', language: { code: 'en_US' } },
  });

  provider.mock.mockImplementation(async () =>
    globalThis.Response.json(
      { error: { message: 'private details' } },
      { status: 400 },
    ),
  );
  await assert.rejects(service.send(), { status: 502, message: 'Bad Gateway' });
});

test('the guards require an authenticated session and enforce tenant access and roles', async () => {
  const reflector = new Reflector();
  const userId = randomUUID();
  const user = { id: userId, platformRole: 'USER' };
  const authenticate = new JwtAuthGuard(reflector, {
    authenticateAccessToken: async (token) =>
      token === 'valid-test-session' ? user : null,
  });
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
  request.cookies.qms_access = 'valid-test-session';
  assert.equal(await authenticate.canActivate(context), true);
  assert.deepEqual(request.user, user);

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
