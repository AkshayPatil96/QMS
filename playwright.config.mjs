import { randomBytes } from 'node:crypto';
import { env } from 'node:process';
import { URL } from 'node:url';
import { defineConfig } from '@playwright/test';

const loopback = ['127.0.0.1', 'localhost', '[::1]'];
const db = URL.parse(env.QMS_E2E_DATABASE_URL ?? '');
const redis = URL.parse(env.QMS_E2E_REDIS_URL ?? '');
// http://<access key>:<secret>@127.0.0.1:<port>, set up with pnpm storage:setup.
const storage = URL.parse(env.QMS_E2E_STORAGE_URL ?? '');
if (
  !db ||
  !['postgres:', 'postgresql:'].includes(db.protocol) ||
  !loopback.includes(db.hostname) ||
  db.pathname !== '/qms_e2e'
) {
  throw new Error(
    'Set QMS_E2E_DATABASE_URL to a dedicated local qms_e2e database.',
  );
}
if (
  !redis ||
  redis.protocol !== 'redis:' ||
  !loopback.includes(redis.hostname)
) {
  throw new Error(
    'Set QMS_E2E_REDIS_URL to a dedicated local Redis instance or test namespace.',
  );
}
if (!storage?.username || !loopback.includes(storage.hostname)) {
  throw new Error(
    'Set QMS_E2E_STORAGE_URL to the local storage container with its keys.',
  );
}
if (
  !env.SEED_ADMIN_EMAIL ||
  !env.SEED_ADMIN_PASSWORD ||
  !env.SEED_DEMO_PASSWORD
) {
  throw new Error(
    'Set SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD and SEED_DEMO_PASSWORD to the values used for db:seed.',
  );
}

const web = 'http://127.0.0.1:3300';
const api = 'http://127.0.0.1:4300/api/v1';

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!env.CI,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL: web,
    browserName: 'chromium',
    channel: env.QMS_E2E_BROWSER_CHANNEL,
  },
  webServer: [
    {
      command: 'node tests/e2e/start-api.mjs',
      url: `${api}/health/ready`,
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'test',
        DATABASE_URL: db.href,
        REDIS_URL: redis.href,
        CORS_ORIGINS: web,
        JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
        JWT_ACCESS_TTL_SECONDS: '900',
        REFRESH_SESSION_TTL_SECONDS: '3600',
        AUTH_COOKIE_SAME_SITE: 'lax',
        AUTH_COOKIE_DOMAIN: '',
        SWAGGER_ENABLED: 'false',
        STORAGE_ENDPOINT: storage.origin,
        STORAGE_REGION: 'us-east-1',
        STORAGE_ACCESS_KEY_ID: decodeURIComponent(storage.username),
        STORAGE_SECRET_ACCESS_KEY: decodeURIComponent(storage.password),
        STORAGE_PUBLIC_BUCKET: 'qms-public',
        STORAGE_PRIVATE_BUCKET: 'qms-private',
        STORAGE_PUBLIC_BASE_URL: `${storage.origin}/qms-public`,
      },
    },
    {
      // With --hostname 127.0.0.1 Next.js treats a rewrite on a clinic address
      // as another server and loses the address.
      command: 'pnpm --filter @qms/web exec next dev --port 3300',
      url: `${web}/login`,
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'development',
        NEXT_PUBLIC_API_URL: api,
        APP_WEB_URL: web,
        QMS_WEB_E2E: 'true',
      },
    },
  ],
});
