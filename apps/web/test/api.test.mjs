import assert from 'node:assert/strict';
import { test } from 'node:test';
import { URL } from 'node:url';
import { api, ApiError, changeSession } from '../src/lib/api.ts';

const { Response } = globalThis;
const unauthorized = () =>
  Response.json({ message: 'Unauthorized' }, { status: 401 });

test('parallel requests refresh the cookie session once and retry', async (t) => {
  let refreshed = false;
  let refreshes = 0;
  const seen = new Map();
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.credentials, 'include');
    const path = new URL(url).pathname;
    const resource = path.split('/').at(-1);
    seen.set(resource, (seen.get(resource) ?? 0) + 1);
    if (path.endsWith('/auth/refresh')) {
      assert.equal(options.method, 'POST');
      refreshes += 1;
      refreshed = true;
      return new Response(null, { status: 204 });
    }
    return refreshed ? Response.json({ ok: true }) : unauthorized();
  });

  const results = await Promise.all([
    api('/resource-a'),
    api('/resource-b'),
    api('/resource-c'),
  ]);
  assert.deepEqual(results, [{ ok: true }, { ok: true }, { ok: true }]);
  assert.equal(refreshes, 1);
  for (const name of ['a', 'b', 'c'])
    assert.equal(seen.get(`resource-${name}`), 2);
});

test('denied permissions do not trigger a refresh', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ message: 'Forbidden' }, { status: 403 }),
  );
  await assert.rejects(
    api('/protected'),
    (error) => error instanceof ApiError && error.status === 403,
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test('a request started before sign-out cannot replay after the session changes', async (t) => {
  const deferred = Promise.withResolvers();
  const fetch = t.mock.method(globalThis, 'fetch', async (url) => {
    if (new URL(url).pathname.endsWith('/auth/logout'))
      return new Response(null, { status: 204 });
    return deferred.promise;
  });
  const staleRequest = api('/protected', {
    method: 'PATCH',
    body: { name: 'Changed' },
  });
  await changeSession('/auth/logout');
  deferred.resolve(unauthorized());
  await assert.rejects(staleRequest, {
    status: 401,
    message: 'Your session has changed.',
  });
  assert.equal(fetch.mock.callCount(), 2);
});
