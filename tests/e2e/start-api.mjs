import { randomBytes } from 'node:crypto';
import { createApp } from '../../apps/api/dist/main.js';
import { fakeVercel } from '../../apps/api/test/fake-vercel.mjs';

process.env.PUBLIC_TRACKING_KEYS ??= JSON.stringify({
  1: randomBytes(32).toString('hex'),
});

// The DNS of every domain becomes right after it was looked at once.
const { pointed } = fakeVercel();
const looked = new Set();
pointed.has = (name) => looked.has(name) || !looked.add(name);
Object.assign(process.env, {
  VERCEL_TOKEN: 'test-token',
  VERCEL_PROJECT_ID: 'test-project',
});

const app = await createApp();
await app.listen(4300, '127.0.0.1');
