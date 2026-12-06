import { createApp } from '../../apps/api/dist/main.js';

const app = await createApp();
await app.listen(4300, '127.0.0.1');
