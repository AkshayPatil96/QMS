/// <reference types="node" />

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'prisma/config';

const envFile = resolve(__dirname, '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

// The API checks the server against the certificate in sslrootcert. Prisma's
// migration engine ignores that name and then checks nothing, so use its own names.
function migrationUrl() {
  const value = process.env.DATABASE_URL;
  if (!value?.includes('sslrootcert=')) return value;
  const url = new URL(value);
  url.searchParams.set('sslcert', url.searchParams.get('sslrootcert') ?? '');
  url.searchParams.set('sslmode', 'require');
  url.searchParams.set('sslaccept', 'strict');
  url.searchParams.delete('sslrootcert');
  return url.href;
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'node prisma/seed.mjs' },
  datasource: { url: migrationUrl() },
});
