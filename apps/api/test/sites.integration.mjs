import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { starterSite } from '@qms/validation/site-template';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';

test('a clinic site shows published text with current facts', async (t) => {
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
  // A site only builds public URLs, so storage is never contacted.
  Object.assign(env, {
    NODE_ENV: 'test',
    DATABASE_URL: database.href,
    REDIS_URL: redis.href,
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    CORS_ORIGINS: 'http://localhost:3000',
    SITES_DOMAIN: 'sites.example.test',
    STORAGE_ENDPOINT: 'http://127.0.0.1:9',
    STORAGE_ACCESS_KEY_ID: 'unused',
    STORAGE_SECRET_ACCESS_KEY: 'unused',
    STORAGE_PUBLIC_BASE_URL: 'https://media.example.test',
  });
  const { createApp } = await import('../dist/main.js');
  const app = await createApp();
  const prisma = app.get(PRISMA);
  const key = randomUUID();
  const address = `clinic-${key}`;
  const clinic = (name, slug) =>
    prisma.organization.create({
      data: {
        name,
        slug,
        businessCategory: 'HEALTHCARE',
        email: 'private@example.test',
        phone: '0000000000',
        settings: { create: {} },
        subscription: {
          create: {
            note: 'private note',
            features: {
              create: [
                { feature: 'TOKENS' },
                { feature: 'WEBSITE', websiteTier: 'FULL' },
              ],
            },
          },
        },
      },
    });
  const { id: organizationId } = await clinic('Site Clinic', address);
  const other = await clinic('Other Clinic', `other-${key}`);
  const user = await prisma.user.create({
    data: {
      firstName: 'Private',
      lastName: 'Owner',
      email: `site-${key}@example.test`,
      passwordHash: 'unused',
    },
  });
  t.after(async () => {
    const where = { organizationId: { in: [organizationId, other.id] } };
    try {
      await prisma.$transaction([
        prisma.website.deleteMany({ where }),
        prisma.websiteVersion.deleteMany({ where }),
        prisma.queue.deleteMany({ where }),
        prisma.providerAssignment.deleteMany({ where }),
        prisma.branchService.deleteMany({ where }),
        prisma.serviceProvider.deleteMany({ where }),
        prisma.service.deleteMany({ where }),
        prisma.branch.deleteMany({ where }),
        prisma.mediaAsset.deleteMany({ where }),
        prisma.businessSettings.deleteMany({ where }),
        prisma.subscription.deleteMany({ where }),
        prisma.organization.deleteMany({
          where: { id: { in: [organizationId, other.id] } },
        }),
        prisma.user.deleteMany({ where: { id: user.id } }),
      ]);
    } finally {
      await app.close();
    }
  });

  const branch = (name, status = 'ACTIVE') =>
    prisma.branch.create({
      data: {
        organizationId,
        name,
        slug: name.toLowerCase(),
        addressLine1: '1 Test Road',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        registrationValidUntil: new Date('2028-03-31'),
        status,
      },
    });
  const [alpha, beta, closed] = [
    await branch('Alpha'),
    await branch('Beta'),
    await branch('Closed', 'INACTIVE'),
  ];
  const service = await prisma.service.create({
    data: { organizationId, name: 'Consultation', defaultDurationMinutes: 10 },
  });
  for (const [{ id: branchId }, feePaise] of [
    [alpha, 40000],
    [beta, 50000],
    [closed, 60000],
  ])
    await prisma.branchService.create({
      data: { organizationId, branchId, serviceId: service.id, feePaise },
    });
  const file = (owner, kind, name) =>
    prisma.mediaAsset.create({
      data: {
        organizationId: owner,
        kind,
        status: 'READY',
        storageKey: `org/${owner}/${name}-${key}.jpg`,
        contentType: 'image/jpeg',
        byteSize: 10,
        fileName: `${name}.jpg`,
        uploadedByUserId: user.id,
      },
    });
  const face = await file(organizationId, 'PROVIDER_PHOTO', 'face');
  const week = [[], ...Array(6).fill([{ open: '09:00', close: '13:00' }])];
  const doctor = (displayName, createdAt, extra) =>
    prisma.serviceProvider.create({
      data: {
        organizationId,
        firstName: 'Asha',
        lastName: 'Rao',
        displayName,
        createdAt: new Date(createdAt),
        ...extra,
      },
    });
  const newer = await doctor('Dr. Asha Rao', '2026-02-01');
  const older = await doctor('Dr. Asha Rao', '2026-01-01', {
    photoId: face.id,
    branchHours: { create: { branchId: alpha.id, weeklyHours: week } },
  });
  // Works only at the closed branch, so visitors never see this doctor.
  const away = await doctor('Dr. Away', '2026-01-01');
  for (const [providerId, branchId, feePaise] of [
    [older.id, alpha.id, 45000],
    [older.id, beta.id, 50000],
    [newer.id, alpha.id, null],
    [away.id, closed.id, null],
  ])
    await prisma.providerAssignment.create({
      data: {
        organizationId,
        providerId,
        branchId,
        serviceId: service.id,
        feePaise,
      },
    });

  const room = await file(organizationId, 'SITE_PHOTO', 'room');
  const stolen = await file(other.id, 'SITE_PHOTO', 'stolen');
  const content = starterSite({
    design: 'signboard',
    languages: ['en', 'mr'],
    name: { en: 'Site Clinic' },
    city: { en: 'Pune' },
  });
  const page = (id) => content.pages.find((item) => item.id === id);
  Object.assign(page('gallery'), {
    hidden: false,
    sections: [
      {
        id: 's1',
        type: 'photos',
        photos: [room, stolen, face].map(({ id }) => ({ id })),
      },
    ],
  });
  Object.assign(page('about'), { hidden: true });
  page('about').sections[0].text = { en: 'hidden page text' };
  const version = await prisma.websiteVersion.create({
    data: { organizationId, number: 1, content, publishedByUserId: user.id },
  });
  await prisma.website.create({
    data: { organizationId, address, draft: { secret: 'draft text' } },
  });

  await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${app.getHttpServer().address().port}/api/v1/public/sites`;
  const get = async (host = `${address}.sites.example.test`) => {
    const response = await globalThis.fetch(`${base}/${host}`);
    return { status: response.status, body: await response.json() };
  };
  const live = async () => {
    const { status, body } = await get();
    assert.equal(status, 200);
    return body;
  };
  const gone = async (why) => {
    const { status, body } = await get();
    assert.equal(status, 404, why);
    assert.equal(body.message, 'This website is not available');
  };
  const terms = (data) =>
    prisma.subscription.update({ where: { organizationId }, data });
  const feature = (data) =>
    prisma.subscriptionFeature.update({
      where: {
        organizationId_feature: { organizationId, feature: 'WEBSITE' },
      },
      data,
    });

  await gone('nothing is published yet');
  await assert.rejects(
    prisma.website.create({
      data: {
        organizationId: other.id,
        address: `other-${key}`,
        draft: {},
        publishedVersionId: version.id,
      },
    }),
    'another clinic cannot publish this version',
  );
  await prisma.website.update({
    where: { organizationId },
    data: { publishedVersionId: version.id },
  });

  const site = await live();
  assert.equal(site.state, 'LIVE');
  assert.equal(site.tier, 'FULL');
  assert.equal(site.bookingAvailable, false);
  assert.deepEqual(
    site.branches.map(({ slug }) => slug),
    ['alpha', 'beta'],
  );
  assert.equal(site.branches[0].registrationValidUntil, '2028-03-31');
  assert.deepEqual(
    site.doctors.map(({ id, slug, photoUrl, hours }) => ({
      id,
      slug,
      photoUrl,
      hours,
    })),
    [
      {
        id: older.id,
        slug: 'dr-asha-rao',
        photoUrl: null,
        hours: [{ branch: 'alpha', weeklyHours: week }],
      },
      { id: newer.id, slug: 'dr-asha-rao-2', photoUrl: null, hours: [] },
    ].sort(
      (a, b) =>
        site.doctors.findIndex(({ id }) => id === a.id) -
        site.doctors.findIndex(({ id }) => id === b.id),
    ),
  );
  assert.deepEqual(
    site.services[0].offers.map(({ branch, feePaise, doctors }) => ({
      branch,
      feePaise,
      // The override equal to the branch fee is not listed as a different fee.
      older: doctors.find(({ id }) => id === older.id)?.feePaise,
    })),
    [
      { branch: 'alpha', feePaise: 40000, older: 45000 },
      { branch: 'beta', feePaise: 50000, older: null },
    ],
  );
  assert.deepEqual(site.photos, {
    [room.id]: `https://media.example.test/${room.storageKey}`,
  });
  const text = JSON.stringify(site);
  for (const secret of [
    'draft text',
    'hidden page text',
    'private',
    'Private',
    'Dr. Away',
  ])
    assert.ok(!text.includes(secret), secret);

  // Facts are current without publishing again.
  await prisma.branchService.updateMany({
    where: { organizationId, branchId: alpha.id },
    data: { feePaise: 42500 },
  });
  await prisma.businessSettings.update({
    where: { organizationId },
    data: { showDoctorPhotos: true },
  });
  await prisma.queue.create({
    data: {
      organizationId,
      branchId: alpha.id,
      serviceId: service.id,
      name: 'Consultation',
      tokenPrefix: 'C',
      allowPublicBooking: true,
    },
  });
  await prisma.serviceProvider.update({
    where: { id: newer.id },
    data: { status: 'INACTIVE' },
  });
  const changed = await live();
  assert.equal(changed.services[0].offers[0].feePaise, 42500);
  assert.equal(changed.bookingAvailable, true);
  assert.deepEqual(
    changed.doctors.map(({ photoUrl }) => photoUrl),
    [`https://media.example.test/${face.storageKey}`],
  );

  await feature({ websiteTier: 'HOME' });
  const home = await live();
  assert.equal(home.tier, 'HOME');
  assert.deepEqual(
    home.content.pages.map(({ id }) => id),
    ['home', 'terms', 'privacy'],
  );
  assert.deepEqual(home.photos, {});

  // Late but in the grace period, then paused.
  const daysAgo = (days) => new Date(Date.now() - days * 86_400_000);
  await terms({ activeUntil: daysAgo(3) });
  assert.equal((await live()).state, 'LIVE');
  await terms({ activeUntil: daysAgo(30) });
  const paused = await live();
  assert.deepEqual(Object.keys(paused).sort(), [
    'branches',
    'organization',
    'state',
  ]);
  assert.equal(paused.state, 'PAUSED');
  // Prices and payment terms stay out of what visitors get.
  assert.doesNotMatch(JSON.stringify(paused), /subscription|pricePaise|grace/i);
  await terms({ activeUntil: null });

  await feature({ endsOn: daysAgo(3) });
  await gone('the trial ended');
  await feature({ endsOn: null });
  await prisma.organization.update({
    where: { id: organizationId },
    data: { status: 'INACTIVE' },
  });
  await gone('the clinic is deactivated');

  for (const host of [
    address,
    `${address}.example.test`,
    `www.${address}.sites.example.test`,
    'www.sites.example.test',
    'sites.example.test',
  ])
    assert.equal((await get(host)).status, 404, host);
});
