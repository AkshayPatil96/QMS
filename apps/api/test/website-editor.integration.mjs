import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { hashPassword } from '../dist/modules/auth/password.js';

test('a clinic edits, publishes and restores its own website only', async (t) => {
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
  // A site only builds public URLs, so storage is never contacted.
  Object.assign(env, {
    NODE_ENV: 'test',
    DATABASE_URL: database.href,
    REDIS_URL: redis.href,
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    CORS_ORIGINS: origin,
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
  const organizationIds = [];
  const userIds = [];
  t.after(async () => {
    const where = { organizationId: { in: organizationIds } };
    const users = { in: userIds };
    try {
      await prisma.$transaction([
        prisma.auditLog.deleteMany({
          where: { OR: [where, { actorUserId: users }] },
        }),
        prisma.refreshSession.deleteMany({ where: { userId: users } }),
        prisma.website.deleteMany({ where }),
        prisma.websiteVersion.deleteMany({ where }),
        prisma.providerAssignment.deleteMany({ where }),
        prisma.serviceProvider.deleteMany({ where }),
        prisma.branchService.deleteMany({ where }),
        prisma.service.deleteMany({ where }),
        prisma.branch.deleteMany({ where }),
        prisma.mediaAsset.deleteMany({ where }),
        prisma.membership.deleteMany({ where }),
        prisma.subscription.deleteMany({ where }),
        prisma.organization.deleteMany({
          where: { id: where.organizationId },
        }),
        prisma.user.deleteMany({ where: { id: users } }),
      ]);
    } finally {
      await app.close();
    }
  });

  const password = randomBytes(18).toString('hex');
  const passwordHash = await hashPassword(password);
  const makeUser = async (name, more) => {
    const user = await prisma.user.create({
      data: {
        firstName: 'Test',
        lastName: name,
        email: `${name}-${key}@example.test`,
        passwordHash,
        ...more,
      },
    });
    userIds.push(user.id);
    return user;
  };
  const website = { feature: 'WEBSITE', websiteTier: 'FULL' };
  const makeClinic = async (slug, owner, features = [website]) => {
    const { id } = await prisma.organization.create({
      data: {
        name: 'City Care',
        slug,
        businessCategory: 'HEALTHCARE',
        email: 'clinic@example.test',
        phone: '0000000000',
        translations: { mr: { name: 'सिटी केअर' } },
        memberships: { create: { userId: owner.id, role: 'OWNER' } },
        subscription: { create: { features: { create: features } } },
        branches: {
          create: {
            name: 'Main',
            slug: 'main',
            addressLine1: '1 Main Road',
            city: 'Pune',
            state: 'Maharashtra',
            postalCode: '411001',
            translations: { mr: { city: 'पुणे' } },
          },
        },
      },
    });
    organizationIds.push(id);
    return id;
  };
  const owner = await makeUser('owner');
  const manager = await makeUser('manager');
  const desk = await makeUser('desk');
  const rival = await makeUser('rival');
  const operator = await makeUser('operator', { platformRole: 'SUPER_ADMIN' });
  const slug = `care-${key}`;
  const clinic = await makeClinic(slug, owner);
  const other = await makeClinic(`other-${key}`, rival);
  const unsold = await makeClinic(`unsold-${key}`, rival, []);
  for (const [{ id: userId }, role] of [
    [manager, 'ADMIN'],
    [desk, 'RECEPTIONIST'],
  ])
    await prisma.membership.create({
      data: { organizationId: clinic, userId, role },
    });

  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const send = async (cookie, method, path, body) => {
    const response = await fetch(`${base}/${path}`, {
      method,
      headers: {
        Origin: origin,
        ...(cookie && { Cookie: cookie }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  const signIn = async ({ email }) => {
    const response = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(response.status, 204);
    return response.headers
      .getSetCookie()
      .find((value) => value.startsWith('qms_access='))
      .split(';', 1)[0];
  };
  const [asOwner, asManager, asDesk, asRival, asOperator] = await Promise.all(
    [owner, manager, desk, rival, operator].map(signIn),
  );
  const at = (id, path = '') => `organizations/${id}/website${path}`;
  const ok = async (cookie, method, path, body, status = 200) => {
    const response = await send(cookie, method, path, body);
    assert.equal(
      response.status,
      status,
      `${method} ${path} ${JSON.stringify(response.body)}`,
    );
    return response.body;
  };
  const refused = async (status, message, cookie, method, path, body) => {
    const response = await send(cookie, method, path, body);
    assert.equal(response.status, status, `${method} ${path}`);
    assert.match(String(response.body.message), message);
  };
  const read = async () => (await ok(asOwner, 'GET', at(clinic))).website;
  const visit = (address = slug) =>
    send(null, 'GET', `public/sites/${address}.sites.example.test`);
  const audits = (action) =>
    prisma.auditLog.findMany({
      where: { organizationId: clinic, action },
      orderBy: { createdAt: 'asc' },
    });
  // Saves a changed copy of the draft and returns the new state.
  const edit = async (change, cookie = asOwner) => {
    const { draft: content, updatedAt } = await read();
    change(Object.fromEntries(content.pages.map((page) => [page.id, page])));
    return ok(cookie, 'PUT', at(clinic, '/draft'), { content, updatedAt });
  };

  await t.test('the first draft is made from the clinic’s data', async () => {
    assert.equal(await read(), null);
    const { state, tier, content } = await ok(
      asOwner,
      'GET',
      at(clinic, '/preview'),
    );
    assert.deepEqual([state, tier], ['LIVE', 'FULL']);
    assert.deepEqual(content.languages, ['en', 'mr']);
    await refused(400, /design/, asOwner, 'POST', at(clinic), { design: 'x' });
    await refused(
      409,
      /does not include a website/,
      asRival,
      'POST',
      at(unsold),
      {
        design: 'courtyard',
      },
    );

    const design = { design: 'courtyard' };
    const created = await Promise.all([
      send(asOwner, 'POST', at(clinic), design),
      send(asManager, 'POST', at(clinic), design),
    ]);
    assert.deepEqual(created.map(({ status }) => status).sort(), [201, 409]);
    const site = await read();
    assert.equal(site.address, slug);
    assert.equal(site.host, `${slug}.sites.example.test`);
    assert.equal(site.draft.design, 'courtyard');
    assert.equal(site.draft.pages[0].sections[0].text.mr, 'पुणे येथील क्लिनिक');
    assert.deepEqual(
      [site.published, site.legalApproved, site.changed],
      [null, false, true],
    );
    assert.equal((await visit()).status, 404);
    assert.equal((await audits('website.created')).length, 1);
  });

  await t.test('only its owners and admins reach a website', async () => {
    const { draft: content, updatedAt } = await read();
    const requests = [
      ['GET', ''],
      ['POST', '', { design: 'signboard' }],
      ['PUT', '/draft', { content, updatedAt }],
      ['GET', '/preview'],
      ['GET', '/checks'],
      ['POST', '/publish', { updatedAt, confirmed: true, approveLegal: true }],
      ['POST', '/unpublish'],
      ['GET', '/versions'],
      ['POST', `/versions/${randomUUID()}/restore`, { updatedAt }],
    ];
    for (const [method, path, body] of requests)
      for (const [cookie, status] of [
        [null, 401],
        [asDesk, 403],
        [asRival, 403],
      ]) {
        const response = await send(cookie, method, at(clinic, path), body);
        assert.equal(response.status, status, `${method} ${path}`);
      }
    for (const [method, path, body] of [
      ['GET', ''],
      ['PUT', '/address', { address: 'taken-over' }],
    ])
      assert.equal(
        (
          await send(
            asOwner,
            method,
            `admin/organizations/${clinic}/website${path}`,
            body,
          )
        ).status,
        403,
      );
    assert.equal((await read()).updatedAt, updatedAt);
  });

  await t.test(
    'a draft is checked and never saved over a newer one',
    async () => {
      const before = await read();
      const saved = await edit(({ about }) => {
        about.sections[0].text = { en: ' New text ', mr: ' ' };
      }, asManager);
      assert.deepEqual(saved.draft.pages[1].sections[0].text, {
        en: 'New text',
      });
      assert.notEqual(saved.updatedAt, before.updatedAt);
      await refused(
        409,
        /Someone changed/,
        asOwner,
        'PUT',
        at(clinic, '/draft'),
        {
          content: before.draft,
          updatedAt: before.updatedAt,
        },
      );

      const { updatedAt } = saved;
      const put = (content) =>
        send(asOwner, 'PUT', at(clinic, '/draft'), { content, updatedAt });
      assert.equal((await put({ ...saved.draft, script: 'x' })).status, 400);
      assert.equal((await put({ ...saved.draft, pages: [] })).status, 400);
      assert.equal((await put('text')).status, 400);
      assert.deepEqual(await read(), saved);

      // Larger than the 100 KB that other routes accept.
      const long = await edit(({ about }) => {
        about.sections = Array.from({ length: 20 }, (_, index) => ({
          id: `s${index}`,
          type: 'text',
          text: { en: 'x'.repeat(5000), mr: 'x'.repeat(5000) },
          photo: null,
        }));
      });
      assert.ok(JSON.stringify(long.draft).length > 200_000);
      const { status } = await send(asOwner, 'POST', at(clinic, '/publish'), {
        updatedAt,
        confirmed: 'x'.repeat(150_000),
      });
      assert.notEqual(status, 200);
      await edit(({ about }) => {
        about.sections = saved.draft.pages[1].sections;
      });
    },
  );

  await t.test('photos must be the clinic’s own finished uploads', async () => {
    const photo = (organizationId, name, more) =>
      prisma.mediaAsset.create({
        data: {
          organizationId,
          kind: 'SITE_PHOTO',
          status: 'READY',
          storageKey: `org/${organizationId}/${name}-${key}.jpg`,
          contentType: 'image/jpeg',
          byteSize: 10,
          fileName: `${name}.jpg`,
          uploadedByUserId: owner.id,
          ...more,
        },
      });
    const own = await photo(clinic, 'room');
    const { draft, updatedAt } = await read();
    const withPhoto = (id) => {
      const content = globalThis.structuredClone(draft);
      content.pages[0].sections[0].photo = { id };
      return { content, updatedAt };
    };
    for (const { id } of [
      await photo(other, 'stolen'),
      await photo(clinic, 'logo', { kind: 'LOGO' }),
      await photo(clinic, 'pending', { status: 'PENDING' }),
      { id: randomUUID() },
    ])
      await refused(
        422,
        /photo/,
        asOwner,
        'PUT',
        at(clinic, '/draft'),
        withPhoto(id),
      );
    await ok(asOwner, 'PUT', at(clinic, '/draft'), withPhoto(own.id));
    const { photos } = await ok(asOwner, 'GET', at(clinic, '/preview'));
    assert.deepEqual(photos, {
      [own.id]: `https://media.example.test/${own.storageKey}`,
    });
  });

  const publish = (body) => ['POST', at(clinic, '/publish'), body];
  await t.test('publishing needs the warnings and Terms read', async () => {
    const { updatedAt } = await edit(({ home }) => {
      home.sections[0].text.en = 'The best clinic in Pune';
    });
    const findings = await ok(asOwner, 'GET', at(clinic, '/checks'));
    assert.ok(
      findings.some(
        ({ kind, pageId, message }) =>
          kind === 'WORDS' && pageId === 'home' && message.includes('“best”'),
      ),
    );
    await refused(
      409,
      /warnings/,
      asOwner,
      ...publish({ updatedAt, approveLegal: true }),
    );
    await refused(
      409,
      /Terms and Privacy/,
      asOwner,
      ...publish({ updatedAt, confirmed: true }),
    );
    assert.equal((await visit()).status, 404);

    const live = await ok(
      asOwner,
      ...publish({ updatedAt, confirmed: true, approveLegal: true }),
    );
    assert.equal(live.published.number, 1);
    assert.deepEqual(live.published.publishedBy, {
      firstName: 'Test',
      lastName: 'owner',
    });
    assert.deepEqual([live.changed, live.legalApproved], [false, true]);
    // An editor that was already open can still save.
    assert.equal(live.updatedAt, updatedAt);
    const [entry] = await audits('website.published');
    assert.equal(entry.metadata.version, 1);
    assert.ok(entry.metadata.warnings.some((text) => text.includes('“best”')));
    const { status, body } = await visit();
    assert.equal(status, 200);
    assert.equal(
      body.content.pages[0].sections[0].text.en,
      'The best clinic in Pune',
    );
    assert.ok(!JSON.stringify(body).includes('lastName'));
  });

  await t.test('a draft stays private until it is published', async () => {
    const { updatedAt, changed } = await edit(({ home }) => {
      home.sections[0].text.en = 'Second text';
    });
    assert.equal(changed, true);
    assert.ok(!JSON.stringify((await visit()).body).includes('Second text'));
    await refused(
      409,
      /Someone changed/,
      asOwner,
      ...publish({ updatedAt: new Date(0).toISOString(), confirmed: true }),
    );
    // Terms were approved once, so they are not asked for again.
    const live = await ok(
      asManager,
      ...publish({ updatedAt, confirmed: true }),
    );
    assert.equal(live.published.number, 2);
    assert.ok(JSON.stringify((await visit()).body).includes('Second text'));
  });

  await t.test('restoring changes only the draft', async () => {
    const { items, total } = await ok(asOwner, 'GET', at(clinic, '/versions'));
    assert.equal(total, 2);
    assert.deepEqual(
      items.map(({ number, publishedBy }) => [number, publishedBy.lastName]),
      [
        [2, 'manager'],
        [1, 'owner'],
      ],
    );
    assert.ok(!('content' in items[0]));
    const [, first] = items;
    const { updatedAt } = await read();
    await refused(
      409,
      /Someone changed/,
      asOwner,
      'POST',
      at(clinic, `/versions/${first.id}/restore`),
      { updatedAt: new Date(0).toISOString() },
    );
    const site = await ok(
      asOwner,
      'POST',
      at(clinic, `/versions/${first.id}/restore`),
      { updatedAt },
    );
    assert.equal(
      site.draft.pages[0].sections[0].text.en,
      'The best clinic in Pune',
    );
    assert.deepEqual([site.published.number, site.changed], [2, true]);
    assert.ok(JSON.stringify((await visit()).body).includes('Second text'));

    // Another clinic's history is out of reach.
    const { updatedAt: theirs } = await ok(
      asRival,
      'POST',
      at(other),
      { design: 'signboard' },
      201,
    );
    await refused(
      404,
      /Version not found/,
      asRival,
      'POST',
      at(other, `/versions/${first.id}/restore`),
      { updatedAt: theirs },
    );
  });

  await t.test('a paused clinic can edit but not publish', async () => {
    const pause = (pausedAt) =>
      prisma.subscription.update({
        where: { organizationId: clinic },
        data: { pausedAt },
      });
    await pause(new Date());
    const { updatedAt } = await edit(({ home }) => {
      home.sections[0].text.en = 'Written while paused';
    });
    const { state } = await ok(asOwner, 'GET', at(clinic, '/preview'));
    assert.equal(state, 'LIVE');
    await refused(
      409,
      /paused/,
      asOwner,
      ...publish({ updatedAt, confirmed: true }),
    );
    assert.equal((await visit()).body.state, 'PAUSED');
    await pause(null);
    assert.equal((await visit()).body.state, 'LIVE');
  });

  await t.test('the operator changes the free address', async () => {
    const path = `admin/organizations/${clinic}/website`;
    const { website: site } = await ok(asOperator, 'GET', path);
    assert.deepEqual(Object.keys(site).sort(), [
      'address',
      'host',
      'published',
    ]);
    assert.equal(site.published.number, 2);
    const change = (address) => ['PUT', `${path}/address`, { address }];
    for (const address of ['www', 'ab', 'City Care', 'a.b'])
      await refused(400, /letters/, asOperator, ...change(address));
    await refused(
      409,
      new RegExp(`other-${key}-2 is free`),
      asOperator,
      ...change(`other-${key}`),
    );
    const { updatedAt } = await read();
    const moved = await ok(asOperator, ...change(`moved-${key}`));
    assert.equal(moved.host, `moved-${key}.sites.example.test`);
    assert.equal((await visit()).status, 404);
    assert.equal((await visit(`moved-${key}`)).status, 200);
    assert.equal((await read()).updatedAt, updatedAt);
    const [entry] = await audits('website.address_changed');
    assert.deepEqual(entry.metadata, { before: slug, after: `moved-${key}` });
    await refused(
      404,
      /no website/,
      asOperator,
      'PUT',
      `admin/organizations/${unsold}/website/address`,
      { address: `unsold-${key}` },
    );
  });

  await t.test('a site can be taken offline and published again', async () => {
    const offline = await ok(asOwner, 'POST', at(clinic, '/unpublish'));
    assert.equal(offline.published, null);
    assert.equal((await visit(`moved-${key}`)).status, 404);
    await ok(asOwner, 'POST', at(clinic, '/unpublish'));
    assert.equal((await audits('website.unpublished')).length, 1);
    const live = await ok(
      asOwner,
      ...publish({ updatedAt: offline.updatedAt, confirmed: true }),
    );
    assert.equal(live.published.number, 3);
  });
});
