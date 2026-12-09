import { randomBytes } from 'node:crypto';
import { createApp } from '../../apps/api/dist/main.js';

process.env.PUBLIC_TRACKING_KEYS ??= JSON.stringify({
  1: randomBytes(32).toString('hex'),
});

const app = await createApp();
await app.listen(4300, '127.0.0.1');
