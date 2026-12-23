import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { STORAGE } from '../dist/infrastructure/storage.js';
import { hashPassword } from '../dist/modules/auth/password.js';

test('media uploads: logo, doctor photo and registration certificate', async (t) => {
  assert.ok(
    env.QMS_TEST_DATABASE_URL &&
      env.QMS_TEST_REDIS_URL &&
      env.QMS_TEST_STORAGE_URL,
  );
  const database = new URL(env.QMS_TEST_DATABASE_URL);
  const redis = new URL(env.QMS_TEST_REDIS_URL);
  // http://<access key>:<secret>@127.0.0.1:<port>
  const storage = new URL(env.QMS_TEST_STORAGE_URL);
  const loopback = ['127.0.0.1', 'localhost', '[::1]'];
  assert.ok(
    ['postgres:', 'postgresql:'].includes(database.protocol) &&
      loopback.includes(database.hostname),
  );
  assert.equal(database.pathname, '/qms_test');
  assert.ok(redis.protocol === 'redis:' && loopback.includes(redis.hostname));
  assert.ok(loopback.includes(storage.hostname) && storage.username);

  const origin = 'http://localhost:3000';
  const endpoint = storage.origin;
  Object.assign(env, {
    NODE_ENV: 'test',
    DATABASE_URL: database.href,
    REDIS_URL: redis.href,
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    CORS_ORIGINS: origin,
    STORAGE_ENDPOINT: endpoint,
    STORAGE_REGION: 'us-east-1',
    STORAGE_ACCESS_KEY_ID: decodeURIComponent(storage.username),
    STORAGE_SECRET_ACCESS_KEY: decodeURIComponent(storage.password),
    STORAGE_PUBLIC_BUCKET: 'qms-public',
    STORAGE_PRIVATE_BUCKET: 'qms-private',
    STORAGE_PUBLIC_BASE_URL: `${endpoint}/qms-public`,
  });
  const s3 = new S3Client({
    endpoint,
    region: 'us-east-1',
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.STORAGE_ACCESS_KEY_ID,
      secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
    },
  });
  const { createApp } = await import('../dist/main.js');
  const app = await createApp();
  const prisma = app.get(PRISMA);
  const store = app.get(STORAGE);
  const organizationIds = [];
  const userIds = [];
  t.after(async () => {
    const organizationId = { in: organizationIds };
    try {
      const assets = await prisma.mediaAsset.findMany({
        where: { organizationId },
      });
      for (const { kind, storageKey } of assets)
        await store.delete(
          store.bucket(kind !== 'REGISTRATION_CERTIFICATE'),
          storageKey,
        );
      await prisma.$transaction([
        prisma.auditLog.deleteMany({ where: { organizationId } }),
        prisma.refreshSession.deleteMany({
          where: { userId: { in: userIds } },
        }),
        prisma.serviceProvider.deleteMany({ where: { organizationId } }),
        prisma.membership.deleteMany({ where: { organizationId } }),
        prisma.branch.deleteMany({ where: { organizationId } }),
        prisma.mediaAsset.deleteMany({ where: { organizationId } }),
        prisma.businessSettings.deleteMany({ where: { organizationId } }),
        prisma.organization.deleteMany({ where: { id: organizationId } }),
        prisma.user.deleteMany({ where: { id: { in: userIds } } }),
      ]);
    } finally {
      s3.destroy();
      await app.close();
    }
  });

  const key = randomUUID();
  const makeOrganization = async (name) => {
    const organization = await prisma.organization.create({
      data: {
        name,
        slug: `${name.toLowerCase().replaceAll(' ', '-')}-${key}`,
        businessCategory: 'HEALTHCARE',
        email: 'clinic@example.test',
        phone: '0000000000',
        settings: { create: {} },
      },
    });
    organizationIds.push(organization.id);
    return organization;
  };
  const organization = await makeOrganization('Media Clinic');
  const other = await makeOrganization('Other Clinic');
  const password = randomBytes(18).toString('hex');
  const passwordHash = await hashPassword(password);
  const makeUser = async (lastName, role, organizationId) => {
    const user = await prisma.user.create({
      data: {
        firstName: 'Test',
        lastName,
        email: `${lastName}-${key}@example.test`,
        passwordHash,
        memberships: { create: { role, organizationId } },
      },
    });
    userIds.push(user.id);
    return user;
  };
  const owner = await makeUser('owner', 'OWNER', organization.id);
  const receptionist = await makeUser(
    'receptionist',
    'RECEPTIONIST',
    organization.id,
  );
  const otherOwner = await makeUser('other', 'OWNER', other.id);
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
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
  const send = async (path, method = 'GET', body, cookie = ownerCookie) => {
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
  const tenant = `organizations/${organization.id}`;
  const media = `${tenant}/media`;
  const file = (size) => new Uint8Array(size).fill(1);
  // Starts an upload, sends the bytes, then completes it.
  const upload = async (
    kind,
    contentType,
    size,
    tenantPath = tenant,
    cookie,
  ) => {
    const started = await send(
      `${tenantPath}/media/uploads`,
      'POST',
      { kind, contentType, byteSize: size, fileName: `file ${kind}.bin` },
      cookie,
    );
    assert.equal(started.status, 201, JSON.stringify(started.body));
    const put = await fetch(started.body.uploadUrl, {
      method: 'PUT',
      headers: started.body.headers,
      body: file(size),
    });
    assert.equal(put.status, 200);
    const completed = await send(
      `${tenantPath}/media/${started.body.assetId}/complete`,
      'POST',
      undefined,
      cookie,
    );
    assert.equal(completed.status, 200, JSON.stringify(completed.body));
    return completed.body;
  };

  await t.test('upload requests are checked against the limits', async () => {
    const start = (body) => send(`${media}/uploads`, 'POST', body);
    const valid = {
      kind: 'LOGO',
      contentType: 'image/png',
      byteSize: 100,
      fileName: 'logo.png',
    };
    for (const body of [
      { ...valid, contentType: 'image/svg+xml' },
      { ...valid, contentType: 'application/pdf' },
      { ...valid, byteSize: 5 * 1024 * 1024 + 1 },
      { ...valid, kind: 'VIDEO' },
      { ...valid, fileName: '' },
    ])
      assert.equal((await start(body)).status, 400, JSON.stringify(body));
    assert.equal(
      (
        await start({
          ...valid,
          kind: 'REGISTRATION_CERTIFICATE',
          contentType: 'application/pdf',
          byteSize: 10 * 1024 * 1024,
        })
      ).status,
      201,
    );
    assert.equal(
      (await send(`${media}/uploads`, 'POST', valid, receptionistCookie))
        .status,
      403,
    );
  });

  await t.test(
    'a completed logo is public and completing is repeatable',
    async () => {
      const logo = await upload('LOGO', 'image/png', 2048);
      assert.equal(logo.kind, 'LOGO');
      assert.equal(logo.fileName, 'file LOGO.bin');
      const served = await fetch(logo.url);
      assert.equal(served.status, 200);
      assert.equal(served.headers.get('content-type'), 'image/png');
      assert.deepEqual(
        (await send(`${media}/${logo.id}/complete`, 'POST')).body,
        logo,
      );
      assert.equal((await send(`${media}/${logo.id}/download`)).status, 400);
      const saved = await send(tenant, 'PATCH', { logoUrl: logo.url });
      assert.equal(saved.status, 200);
      assert.equal(saved.body.logoUrl, logo.url);
    },
  );

  await t.test(
    'a file that differs from its declared size is removed',
    async () => {
      const started = await send(`${media}/uploads`, 'POST', {
        kind: 'PROVIDER_PHOTO',
        contentType: 'image/jpeg',
        byteSize: 500,
        fileName: 'photo.jpg',
      });
      const path = `${media}/${started.body.assetId}/complete`;
      assert.equal((await send(path, 'POST')).status, 422, 'nothing uploaded');
      const asset = await prisma.mediaAsset.findUniqueOrThrow({
        where: { id: started.body.assetId },
      });
      await s3.send(
        new PutObjectCommand({
          Bucket: 'qms-public',
          Key: asset.storageKey,
          Body: file(900),
          ContentType: 'image/jpeg',
        }),
      );
      assert.equal((await send(path, 'POST')).status, 422);
      assert.equal(await store.head('qms-public', asset.storageKey), null);
      const after = await prisma.mediaAsset.findUniqueOrThrow({
        where: { id: asset.id },
      });
      assert.equal(after.status, 'PENDING');
    },
  );

  await t.test(
    'doctor photo attaches only a finished photo of this organization',
    async () => {
      const created = await send(`${tenant}/providers`, 'POST', {
        firstName: 'Asha',
        lastName: 'Rao',
        displayName: 'Dr. Asha Rao',
      });
      assert.equal(created.status, 201);
      assert.equal(created.body.photoUrl, null);
      const providerPath = `${tenant}/providers/${created.body.id}`;
      const photo = await upload('PROVIDER_PHOTO', 'image/webp', 1000);
      const updated = await send(providerPath, 'PATCH', { photoId: photo.id });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.photoId, photo.id);
      assert.equal(updated.body.photoUrl, photo.url);
      assert.equal(updated.body.photo, undefined);
      const listed = await send(`${tenant}/providers`);
      assert.equal(listed.body.items[0].photoUrl, photo.url);

      const pending = await send(`${media}/uploads`, 'POST', {
        kind: 'PROVIDER_PHOTO',
        contentType: 'image/png',
        byteSize: 10,
        fileName: 'pending.png',
      });
      const logo = await upload('LOGO', 'image/png', 10);
      const foreign = await upload(
        'PROVIDER_PHOTO',
        'image/png',
        10,
        `organizations/${other.id}`,
        await login(otherOwner),
      );
      for (const photoId of [
        pending.body.assetId,
        logo.id,
        foreign.id,
        randomUUID(),
      ])
        assert.equal(
          (await send(providerPath, 'PATCH', { photoId })).status,
          422,
          photoId,
        );
      assert.equal(
        (await send(`${tenant}/media/${foreign.id}/complete`, 'POST')).status,
        404,
      );
      const cleared = await send(providerPath, 'PATCH', { photoId: null });
      assert.equal(cleared.body.photoUrl, null);
    },
  );

  await t.test('registration certificate stays private', async () => {
    const branch = await send(`${tenant}/branches`, 'POST', {
      name: 'Main Branch',
      slug: 'main',
      addressLine1: '1 Test Road',
      city: 'Pune',
      state: 'Maharashtra',
      postalCode: '411001',
    });
    assert.equal(branch.body.registrationCertificate, null);
    const certificate = await upload(
      'REGISTRATION_CERTIFICATE',
      'application/pdf',
      3000,
    );
    assert.equal(certificate.url, null);
    const asset = await prisma.mediaAsset.findUniqueOrThrow({
      where: { id: certificate.id },
    });
    assert.equal(
      (await fetch(`${env.STORAGE_ENDPOINT}/qms-private/${asset.storageKey}`))
        .status,
      403,
    );
    const updated = await send(
      `${tenant}/branches/${branch.body.id}`,
      'PATCH',
      {
        registrationCertificateId: certificate.id,
      },
    );
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.body.registrationCertificate, {
      id: certificate.id,
      fileName: certificate.fileName,
    });
    const link = await send(`${media}/${certificate.id}/download`);
    assert.equal(link.status, 200);
    assert.ok(Date.parse(link.body.expiresAt) > Date.now());
    const downloaded = await fetch(link.body.url);
    assert.equal(downloaded.status, 200);
    assert.equal((await downloaded.arrayBuffer()).byteLength, 3000);
    assert.equal(
      (
        await send(
          `${media}/${certificate.id}/download`,
          'GET',
          undefined,
          receptionistCookie,
        )
      ).status,
      403,
    );
    // An admin limited to another branch cannot reach this certificate.
    const second = await send(`${tenant}/branches`, 'POST', {
      name: 'Second Branch',
      slug: 'second',
      addressLine1: '2 Test Road',
      city: 'Pune',
      state: 'Maharashtra',
      postalCode: '411002',
    });
    const secondPath = `${tenant}/branches/${second.body.id}`;
    const admin = await makeUser('admin', 'ADMIN', organization.id);
    const membership = await prisma.membership.findFirstOrThrow({
      where: { userId: admin.id },
    });
    await prisma.membershipBranch.create({
      data: {
        organizationId: organization.id,
        membershipId: membership.id,
        branchId: second.body.id,
      },
    });
    const adminCookie = await login(admin);
    const asAdmin = (path, method, body) =>
      send(path, method, body, adminCookie);
    assert.equal(
      (await asAdmin(`${media}/${certificate.id}/download`)).status,
      404,
    );
    assert.equal(
      (
        await asAdmin(secondPath, 'PATCH', {
          registrationCertificateId: certificate.id,
        })
      ).status,
      422,
    );
    const own = await upload(
      'REGISTRATION_CERTIFICATE',
      'image/png',
      50,
      tenant,
      adminCookie,
    );
    assert.equal(
      (
        await asAdmin(secondPath, 'PATCH', {
          registrationCertificateId: own.id,
        })
      ).status,
      200,
    );
    assert.equal((await asAdmin(`${media}/${own.id}/download`)).status, 200);
  });
});
