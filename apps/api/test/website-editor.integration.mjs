import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { PRISMA } from '../dist/infrastructure/infrastructure.module.js';
import { hashPassword } from '../dist/modules/auth/password.js';
import { fakeVercel } from './fake-vercel.mjs';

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
    APP_WEB_URL: 'https://app.example.org',
    VERCEL_TOKEN: 'test-token',
    VERCEL_PROJECT_ID: 'test-project',
    STORAGE_ENDPOINT: 'http://127.0.0.1:9',
    STORAGE_ACCESS_KEY_ID: 'unused',
    STORAGE_SECRET_ACCESS_KEY: 'unused',
    STORAGE_PUBLIC_BASE_URL: 'https://media.example.test',
  });
  const vercel = fakeVercel();
  t.after(vercel.restore);
  const { createApp } = await import('../dist/main.js');
  const { DomainCheckService } =
    await import('../dist/modules/websites/domain-check.service.js');
  const app = await createApp();
  const prisma = app.get(PRISMA);
  const domainChecks = app.get(DomainCheckService);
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
        prisma.websiteRequest.deleteMany({ where }),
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
        design: 'sunrise',
      },
    );

    const design = { design: 'sunrise' };
    const created = await Promise.all([
      send(asOwner, 'POST', at(clinic), design),
      send(asManager, 'POST', at(clinic), design),
    ]);
    assert.deepEqual(created.map(({ status }) => status).sort(), [201, 409]);
    const site = await read();
    assert.equal(site.address, slug);
    assert.equal(site.host, `${slug}.sites.example.test`);
    assert.equal(site.draft.design, 'sunrise');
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
      ['POST', '', { design: 'pulse' }],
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

  await t.test('a site saved with an old design name still opens', async () => {
    const { draft, updatedAt } = await read();
    const old = { ...draft, design: 'courtyard' };
    const site = await prisma.website.findUniqueOrThrow({
      where: { organizationId: clinic },
    });
    const saveOld = (content, published) =>
      prisma.$transaction([
        prisma.website.update({
          where: { organizationId: clinic },
          data: { draft: content, updatedAt },
        }),
        prisma.websiteVersion.update({
          where: { id: site.publishedVersionId },
          data: { content: published },
        }),
      ]);
    // The new name alone is not a change that waits to be published.
    await saveOld(draft, old);
    const now = await read();
    assert.deepEqual([now.draft.design, now.changed], ['sunrise', false]);
    assert.equal((await visit()).body.content.design, 'sunrise');
    await saveOld(old, old);
    assert.equal((await read()).draft.design, 'sunrise');
    await saveOld(draft, draft);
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
      { design: 'pulse' },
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
      'customSite',
      'domain',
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

  await t.test('the operator connects the clinic’s own domain', async () => {
    const path = `admin/organizations/${clinic}/website/domain`;
    const domain = `care-${key}.test`;
    const connect = (name, id = clinic) => [
      'PUT',
      `admin/organizations/${id}/website/domain`,
      { domain: name },
    ];
    const check = ['POST', `${path}/check`];
    const host = (name) => send(null, 'GET', `public/sites/${name}`);
    const free = `moved-${key}`;
    const { updatedAt } = await read();

    for (const [name, message] of [
      ['citycare', /such as citycare\.in/],
      ['192.0.2.1', /such as citycare\.in/],
      ['app.example.org', /is ours/],
      ['https://www.example.org', /is ours/],
      ['clinic.sites.example.test', /is ours/],
      ['our-project.vercel.app', /is ours/],
    ])
      await refused(400, message, asOperator, ...connect(name));
    await refused(404, /no website/, asOperator, ...connect(domain, unsold));
    await refused(404, /no domain/, asOperator, ...check);
    assert.equal(vercel.domains.size, 0);

    // Nothing is kept when the hosting company says no.
    vercel.foreign.add(domain);
    await refused(409, /another Vercel/, asOperator, ...connect(domain));
    vercel.foreign.clear();
    vercel.down = 400;
    await refused(422, /refused this: Broken/, asOperator, ...connect(domain));
    vercel.down = 500;
    await refused(503, /Unavailable/, asOperator, ...connect(domain));
    vercel.down = 0;
    assert.equal((await read()).domain, null);

    // Another account used the domain before, so it asks for a TXT record.
    vercel.unproven.add(domain);
    const added = await ok(
      asOperator,
      ...connect(` https://WWW.${domain}/about `),
    );
    assert.equal(added.domain.name, domain);
    assert.equal(added.domain.active, false);
    assert.deepEqual(
      // Some networks answer for names that don't exist, so "found" varies.
      added.domain.records.map(({ type, name, value, ok }) => [
        type,
        name,
        value,
        ok,
      ]),
      [
        ['A', '@', '192.0.2.1', false],
        ['TXT', '_vercel', `vc-domain-verify=${domain}`, false],
        ['CNAME', 'www', 'cname.example.test', false],
        ['TXT', '_vercel', `vc-domain-verify=www.${domain}`, false],
      ],
    );
    assert.deepEqual(vercel.domains.get(`www.${domain}`).redirect, domain);
    assert.deepEqual((await read()).domain, added.domain);
    assert.equal((await visit(free)).body.state, 'LIVE');

    await refused(
      409,
      new RegExp(`Remove ${domain} first`),
      asOperator,
      ...connect(`other-${domain}`),
    );
    await refused(409, /Another clinic/, asOperator, ...connect(domain, other));

    // The clinic adds the records; without www the domain already works.
    vercel.unproven.clear();
    vercel.pointed.add(domain);
    assert.equal((await visit(free)).body.state, 'LIVE');
    const { body: checked } = await send(
      asOwner,
      'POST',
      at(clinic, '/domain/check'),
    );
    assert.equal(checked.domain.active, true);
    assert.deepEqual(
      checked.domain.records.map(({ name, ok }) => [name, ok]),
      [
        ['@', true],
        ['www', false],
      ],
    );
    assert.equal(checked.updatedAt, updatedAt);
    for (const [cookie, id, status] of [
      [asDesk, clinic, 403],
      [asRival, clinic, 403],
      [asOwner, other, 403],
      [null, clinic, 401],
    ])
      assert.equal(
        (await send(cookie, 'POST', at(id, '/domain/check'))).status,
        status,
      );
    assert.equal((await send(asOwner, ...connect(domain))).status, 403);
    assert.equal((await send(asOwner, 'DELETE', path)).status, 403);

    const moved = { state: 'MOVED', domain };
    assert.equal((await host(domain)).body.state, 'LIVE');
    assert.equal((await host(domain.toUpperCase())).body.state, 'LIVE');
    assert.deepEqual((await host(`www.${domain}`)).body, moved);
    assert.deepEqual((await visit(free)).body, moved);

    // A failed check says nothing about the domain, so it changes nothing.
    vercel.down = 500;
    await refused(503, /Unavailable/, asOperator, ...check);
    vercel.down = 0;
    assert.equal((await read()).domain.active, true);

    // Nobody could check for a day, so the free address stays on its own site.
    const checkedAt = async (hours) =>
      prisma.website.update({
        where: { organizationId: clinic },
        data: {
          domainCheckedAt: new Date(Date.now() - hours * 3_600_000),
          updatedAt: new Date(updatedAt),
        },
      });
    await checkedAt(25);
    vercel.down = 500;
    await domainChecks.tick();
    assert.equal((await visit(free)).body.state, 'LIVE');
    assert.equal((await host(domain)).body.state, 'LIVE');
    vercel.down = 0;
    await domainChecks.tick();
    assert.deepEqual((await visit(free)).body, moved);

    // Someone else has the domain at Vercel, so the redirect stops at once.
    const ours = new Map(vercel.domains);
    vercel.domains.clear();
    vercel.foreign.add(domain);
    await checkedAt(2);
    await domainChecks.tick();
    assert.equal((await visit(free)).body.state, 'LIVE');
    const taken = (await read()).domain;
    assert.equal(taken.active, false);
    assert.ok(taken.records.every(({ ok }) => !ok));
    vercel.foreign.clear();
    for (const [name, value] of ours) vercel.domains.set(name, value);
    assert.equal((await ok(asOperator, ...check)).domain.active, true);

    // The domain ran out: the free address works again after the hourly check.
    vercel.pointed.clear();
    await domainChecks.tick();
    assert.deepEqual((await visit(free)).body, moved);
    await checkedAt(2);
    await domainChecks.tick();
    assert.equal((await visit(free)).body.state, 'LIVE');
    assert.equal((await read()).domain.active, false);

    vercel.down = 500;
    await refused(503, /Unavailable/, asOperator, 'DELETE', path);
    vercel.down = 0;
    assert.equal((await read()).domain.name, domain);
    for (let time = 0; time < 2; time++)
      assert.equal((await ok(asOperator, 'DELETE', path)).domain, null);
    assert.equal(vercel.domains.size, 0);
    assert.equal((await host(domain)).status, 404);
    assert.equal((await read()).updatedAt, updatedAt);
    for (const action of ['connected', 'removed']) {
      const entries = await audits(`website.domain_${action}`);
      assert.deepEqual(
        entries.map(({ metadata }) => metadata),
        [{ domain }],
      );
    }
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

  await t.test('a clinic asks for a website of its own', async () => {
    const path = at(clinic, '/request');
    const board = 'admin/website-requests';
    const offer = (cookie = asOwner) => ok(cookie, 'GET', path);
    const listed = async () =>
      (await ok(asOperator, 'GET', `${board}?limit=100`)).items.filter(
        ({ organization }) => organizationIds.includes(organization.id),
      );
    const ask = (more) => ({
      links: ['www.example.test/clinic', ' https://example.test/two '],
      wishes: '  Calm, with a lot of green  ',
      phone: '98 765-43210',
      ...more,
    });
    assert.equal((await offer()).request, null);

    for (const cookie of [asDesk, asRival, asOperator])
      for (const [method, body] of [['GET'], ['POST', ask()]])
        await refused(403, /./, cookie, method, path, body);
    await refused(401, /./, null, 'GET', board);
    await refused(403, /./, asOwner, 'GET', board);
    for (const [message, more] of [
      [/website address/, { links: ['javascript:alert(1)'] }],
      [/website address/, { links: ['https://user:pass@example.test'] }],
      [/website address/, { links: ['nothing'] }],
      [/links/, { links: Array(6).fill('example.test') }],
      [/links/, { links: undefined }],
      [/wishes/, { wishes: 'a'.repeat(2001) }],
      [/digits/, { phone: 'call me' }],
      [/tell us/, { links: [], wishes: '  ' }],
      [/note/, { note: 'not theirs to send' }],
    ])
      await refused(400, message, asOwner, 'POST', path, ask(more));
    await refused(
      409,
      /not part of your plan/,
      asRival,
      'POST',
      at(unsold, '/request'),
      ask(),
    );

    // Two at once: one request, and it belongs to this clinic only.
    const answers = await Promise.all(
      [asOwner, asManager].map((cookie) => send(cookie, 'POST', path, ask())),
    );
    assert.deepEqual(answers.map(({ status }) => status).sort(), [201, 409]);
    const { request } = await offer();
    assert.deepEqual(
      { ...request, createdAt: null },
      {
        state: 'ASKED',
        links: ['https://www.example.test/clinic', 'https://example.test/two'],
        wishes: 'Calm, with a lot of green',
        phone: '9876543210',
        pricePaise: null,
        createdAt: null,
      },
    );
    assert.equal(
      (await ok(asRival, 'GET', at(other, '/request'))).request,
      null,
    );

    // The operator agrees a price. Its note stays with the operator.
    const [{ id, ...item }] = await listed();
    assert.equal(item.organization.id, clinic);
    const change = (body) => ['PATCH', `${board}/${id}`, body];
    for (const body of [{ pricePaise: 0 }, { closed: false }, { state: 'X' }])
      await refused(400, /./, asOperator, ...change(body));
    await refused(403, /./, asOwner, ...change({ pricePaise: 1 }));
    await refused(
      404,
      /not found/,
      asOperator,
      'PATCH',
      `${board}/${randomUUID()}`,
      { note: 'x' },
    );
    const agreed = await ok(
      asOperator,
      ...change({ pricePaise: 2_500_000, note: 'Wants it by March' }),
    );
    assert.equal(agreed.state, 'MAKING');
    const later = await ok(asOperator, ...change({ note: null }));
    assert.deepEqual(
      [later.pricePaise, later.agreedAt, later.note],
      [2_500_000, agreed.agreedAt, null],
    );
    await ok(asOperator, ...change({ note: 'Wants it by March' }));
    const seen = JSON.stringify(await offer());
    assert.ok(seen.includes('2500000'));
    assert.ok(!seen.includes('March') && !seen.includes('"note"'));
    const taken = await ok(asOperator, ...change({ pricePaise: null }));
    assert.deepEqual([taken.state, taken.agreedAt], ['ASKED', null]);
    const entries = JSON.stringify(await audits('website.request_updated'));
    assert.ok(!entries.includes('March') && !entries.includes('9876543210'));

    // A dropped request makes room for a new one, and stays as it was.
    await ok(asOperator, ...change({ closed: true }));
    assert.deepEqual([(await offer()).request, await listed()], [null, []]);
    await refused(409, /closed/, asOperator, ...change({ note: 'x' }));
    await ok(asOwner, 'POST', path, ask({ links: [] }), 201);
  });

  await t.test('a design made for one clinic', async () => {
    const connect = (customSite, id = clinic) => [
      'PUT',
      `admin/organizations/${id}/website/custom-site`,
      { customSite },
    ];
    const plan = (websiteTier) =>
      prisma.subscriptionFeature.update({
        where: {
          organizationId_feature: {
            organizationId: clinic,
            feature: 'WEBSITE',
          },
        },
        data: { websiteTier },
      });
    const shown = async () =>
      (await visit(`moved-${key}`)).body.customSite ?? null;
    const tried = async () =>
      (await ok(asOwner, 'GET', at(clinic, '/preview'))).customSite;
    const { updatedAt } = await read();

    for (const name of ['nobody', '', undefined, 'toString'])
      await refused(400, /customSite/, asOperator, ...connect(name));
    await refused(403, /./, asOwner, ...connect('pearl-dental'));
    await refused(
      404,
      /no website/,
      asOperator,
      ...connect('pearl-dental', unsold),
    );
    const connected = await ok(asOperator, ...connect('pearl-dental'));
    assert.equal(connected.customSite, 'pearl-dental');
    await refused(
      409,
      /another clinic/,
      asOperator,
      ...connect('pearl-dental', other),
    );

    // The clinic has to pay for a custom website, and then publishes it itself.
    const asked = async () =>
      (await ok(asOwner, 'GET', at(clinic, '/request'))).request?.state;
    assert.deepEqual([await tried(), await shown()], [null, null]);
    assert.equal(await asked(), 'ASKED');
    await plan('CUSTOM');
    assert.deepEqual([await tried(), await shown()], ['pearl-dental', null]);
    assert.equal(await asked(), 'READY');
    const waiting = await read();
    assert.deepEqual(
      [waiting.customSite, waiting.changed, waiting.updatedAt],
      ['pearl-dental', true, updatedAt],
    );
    const live = await ok(asOwner, ...publish({ updatedAt, confirmed: true }));
    assert.equal(live.changed, false);
    assert.equal(await shown(), 'pearl-dental');
    // Visitors have it, so the request is done and there is a demo to show.
    assert.equal(await asked(), undefined);
    const { demos } = await ok(asRival, 'GET', at(other, '/request'));
    assert.deepEqual(
      demos.filter(({ host }) => host.includes(key)),
      [
        {
          name: 'pearl-dental',
          host: `moved-${key}.sites.example.test`,
        },
      ],
    );
    await refused(
      409,
      /already have a custom website/,
      asOwner,
      'POST',
      at(clinic, '/request'),
      { links: [], wishes: 'Another one', phone: '9876543210' },
    );

    // Taking the design or the plan away works at once.
    await plan('FULL');
    assert.deepEqual([await tried(), await shown()], [null, null]);
    await plan('CUSTOM');
    assert.equal((await ok(asOperator, ...connect(null))).customSite, null);
    assert.deepEqual([await tried(), await shown()], [null, null]);
    await ok(asOperator, ...connect(null));
    assert.deepEqual(
      (await audits('website.custom_site_changed')).map(
        ({ metadata }) => metadata,
      ),
      [
        { before: null, after: 'pearl-dental' },
        { before: 'pearl-dental', after: null },
      ],
    );
    await ok(asOperator, ...connect('pearl-dental', other));
  });
});
