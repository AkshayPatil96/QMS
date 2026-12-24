import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';

test('public rate card lists active fees, doctors and registration', async (t) => {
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
  // The rate card only builds public URLs, so storage is never contacted.
  Object.assign(env, {
    NODE_ENV: 'test',
    DATABASE_URL: database.href,
    REDIS_URL: redis.href,
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    CORS_ORIGINS: 'http://localhost:3000',
    STORAGE_ENDPOINT: 'http://127.0.0.1:9',
    STORAGE_ACCESS_KEY_ID: 'unused',
    STORAGE_SECRET_ACCESS_KEY: 'unused',
    STORAGE_PUBLIC_BASE_URL: 'https://media.example.test',
  });
  const { createApp } = await import('../dist/main.js');
  const app = await createApp();
  const prisma = app.get(PRISMA);
  const key = randomUUID();
  const organization = await prisma.organization.create({
    data: {
      name: 'Rate Clinic',
      slug: `rate-clinic-${key}`,
      businessCategory: 'HEALTHCARE',
      email: 'clinic@example.test',
      phone: '0000000000',
      translations: { mr: { name: 'दर क्लिनिक' } },
      settings: { create: {} },
      subscription: { create: { features: { create: { feature: 'TOKENS' } } } },
    },
  });
  const organizationId = organization.id;
  const user = await prisma.user.create({
    data: {
      firstName: 'Test',
      lastName: 'Owner',
      email: `rate-${key}@example.test`,
      passwordHash: 'unused',
    },
  });
  t.after(async () => {
    const where = { organizationId };
    try {
      await prisma.$transaction([
        prisma.queue.deleteMany({ where }),
        prisma.providerAssignment.deleteMany({ where }),
        prisma.branchService.deleteMany({ where }),
        prisma.serviceProvider.deleteMany({ where }),
        prisma.service.deleteMany({ where }),
        prisma.branch.deleteMany({ where }),
        prisma.mediaAsset.deleteMany({ where }),
        prisma.businessSettings.deleteMany({ where }),
        prisma.subscription.deleteMany({ where }),
        prisma.organization.deleteMany({ where: { id: organizationId } }),
        prisma.user.deleteMany({ where: { id: user.id } }),
      ]);
    } finally {
      await app.close();
    }
  });

  const branch = (name, status = 'ACTIVE', extra = {}) =>
    prisma.branch.create({
      data: {
        organizationId,
        name,
        slug: name.toLowerCase(),
        addressLine1: '1 Test Road',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        status,
        ...extra,
      },
    });
  const certificate = await prisma.mediaAsset.create({
    data: {
      organizationId,
      kind: 'REGISTRATION_CERTIFICATE',
      status: 'READY',
      storageKey: `org/${organizationId}/certificate/${key}.pdf`,
      contentType: 'application/pdf',
      byteSize: 10,
      fileName: 'certificate.pdf',
      uploadedByUserId: user.id,
    },
  });
  await branch('Alpha', 'INACTIVE');
  const beta = await branch('Beta', 'ACTIVE', {
    registrationNumber: 'MMC-TEST-0001',
    registrationAuthority: 'Test Municipal Corporation',
    registrationValidUntil: new Date('2028-03-31'),
    registrationCertificateId: certificate.id,
    translations: { mr: { name: 'बीटा' } },
    mapsUrl: 'https://maps.app.goo.gl/AbC123',
    weeklyHours: [
      [],
      ...Array.from({ length: 6 }, () => [{ open: '09:00', close: '20:00' }]),
    ],
  });
  await branch('Gamma');

  const service = (name, status = 'ACTIVE', translations) =>
    prisma.service.create({
      data: {
        organizationId,
        name,
        defaultDurationMinutes: 10,
        status,
        translations,
      },
    });
  const consult = await service('Consultation', 'ACTIVE', {
    mr: { name: 'सल्ला' },
  });
  const dressing = await service('Dressing');
  const followUp = await service('Follow-up');
  const retired = await service('Retired', 'INACTIVE');
  const hidden = await service('Hidden');
  const offer = (serviceId, data) =>
    prisma.branchService.create({
      data: { organizationId, branchId: beta.id, serviceId, ...data },
    });
  await offer(consult.id, {
    feePaise: 50000,
    feeNote: 'per visit',
    translations: { mr: { feeNote: 'प्रति भेट' } },
  });
  await offer(dressing.id, { feePaise: null });
  await offer(followUp.id, { feePaise: 0 });
  await offer(retired.id, { feePaise: 100 });
  await offer(hidden.id, { feePaise: 100, status: 'INACTIVE' });

  const photo = await prisma.mediaAsset.create({
    data: {
      organizationId,
      kind: 'PROVIDER_PHOTO',
      status: 'READY',
      storageKey: `org/${organizationId}/provider-photo/${key}.png`,
      contentType: 'image/png',
      byteSize: 10,
      fileName: 'photo.png',
      uploadedByUserId: user.id,
    },
  });
  const doctor = async (displayName, status = 'ACTIVE', extra = {}) =>
    prisma.serviceProvider.create({
      data: {
        organizationId,
        firstName: displayName,
        lastName: 'Test',
        displayName,
        status,
        ...extra,
      },
    });
  const senior = await doctor('Mira', 'ACTIVE', {
    qualifications: 'MBBS, MD',
    registrationCouncil: 'Maharashtra Medical Council',
    registrationNumber: 'MMC-TEST-1001',
    photoId: photo.id,
  });
  const regular = await doctor('Anil');
  const away = await doctor('Ravi', 'INACTIVE');
  const unassigned = await doctor('Sona');
  const assign = (providerId, serviceId, feePaise, status = 'ACTIVE') =>
    prisma.providerAssignment.create({
      data: {
        organizationId,
        providerId,
        branchId: beta.id,
        serviceId,
        feePaise,
        status,
      },
    });
  await assign(senior.id, consult.id, 80000);
  await assign(regular.id, consult.id, 50000);
  await assign(away.id, consult.id, 90000);
  await assign(unassigned.id, consult.id, 70000, 'INACTIVE');
  const weeklyHours = [
    [],
    ...Array.from({ length: 6 }, () => [{ open: '10:00', close: '13:00' }]),
  ];
  for (const branchId of [
    beta.id,
    (
      await prisma.branch.findFirst({
        where: { organizationId, name: 'Gamma' },
      })
    ).id,
  ])
    await prisma.providerBranchHours.create({
      data: {
        organizationId,
        providerId: senior.id,
        branchId,
        weeklyHours:
          branchId === beta.id ? weeklyHours : [...weeklyHours].reverse(),
      },
    });

  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1/public/organizations`;
  const get = async (slug, query = '') => {
    const response = await fetch(`${base}/${slug}/rate-card${query}`);
    return { status: response.status, body: await response.json() };
  };

  const { status, body } = await get(organization.slug);
  assert.equal(status, 200);
  assert.deepEqual(body.organization, {
    name: 'Rate Clinic',
    logoUrl: null,
    brandColor: null,
    translations: { mr: { name: 'दर क्लिनिक' } },
  });
  assert.equal(body.branch.slug, 'beta', 'first active branch by name');
  assert.deepEqual(
    body.branches.map(({ slug }) => slug),
    ['beta', 'gamma'],
  );
  assert.equal(body.branch.registrationNumber, 'MMC-TEST-0001');
  assert.equal(body.branch.registrationValidUntil, '2028-03-31');
  assert.equal(body.branch.mapsUrl, 'https://maps.app.goo.gl/AbC123');
  assert.deepEqual(body.branch.weeklyHours, beta.weeklyHours);
  assert.ok(!('providerHours' in body.branch) && !('settings' in body));
  assert.ok(
    !JSON.stringify(body).includes(certificate.id) &&
      !JSON.stringify(body).includes('certificate'),
    'never exposes the certificate',
  );
  assert.deepEqual(
    body.services.map(({ name, feePaise }) => [name, feePaise]),
    [
      ['Consultation', 50000],
      ['Dressing', null],
      ['Follow-up', 0],
    ],
  );
  const [consultation] = body.services;
  assert.deepEqual(consultation.providerFees, [
    { providerId: senior.id, feePaise: 80000 },
  ]);
  assert.deepEqual(consultation.translations, {
    mr: { name: 'सल्ला', feeNote: 'प्रति भेट' },
  });
  assert.deepEqual(
    body.providers.map(({ displayName }) => displayName),
    ['Anil', 'Mira'],
  );
  const mira = body.providers.find(({ id }) => id === senior.id);
  assert.equal(mira.registrationNumber, 'MMC-TEST-1001');
  assert.deepEqual(mira.weeklyHours, weeklyHours, 'only this branch');
  assert.equal(
    body.providers.find(({ id }) => id === regular.id).weeklyHours,
    null,
  );
  assert.equal(mira.photoUrl, null, 'photos are off by default');
  await prisma.businessSettings.update({
    where: { organizationId },
    data: { showDoctorPhotos: true },
  });
  assert.equal(
    (await get(organization.slug)).body.providers.find(
      ({ id }) => id === senior.id,
    ).photoUrl,
    `https://media.example.test/org/${organizationId}/provider-photo/${key}.png`,
  );
  assert.ok(!Number.isNaN(Date.parse(body.updatedAt)));

  assert.equal(body.bookingAvailable, false, 'no queue takes online bookings');
  await prisma.queue.create({
    data: {
      organizationId,
      branchId: beta.id,
      serviceId: consult.id,
      name: 'Consultation queue',
      tokenPrefix: 'C',
      allowPublicBooking: true,
    },
  });
  const gamma = await get(organization.slug, '?branch=gamma');
  assert.equal(gamma.body.bookingAvailable, true, 'any branch can take one');
  assert.equal(gamma.status, 200);
  assert.deepEqual([gamma.body.services, gamma.body.providers], [[], []]);
  assert.equal(gamma.body.branch.registrationValidUntil, null);
  assert.deepEqual(
    [gamma.body.branch.weeklyHours, gamma.body.branch.mapsUrl],
    [null, null],
  );

  for (const [slug, query] of [
    [`missing-${key}`, ''],
    [organization.slug, '?branch=alpha'],
    [organization.slug, '?branch=nowhere'],
  ])
    assert.equal((await get(slug, query)).status, 404, `${slug}${query}`);
  assert.equal(
    (await get(organization.slug, '?branch=beta&branch=gamma')).status,
    400,
  );

  await prisma.organization.update({
    where: { id: organizationId },
    data: { status: 'INACTIVE' },
  });
  assert.equal((await get(organization.slug)).status, 404);
});
