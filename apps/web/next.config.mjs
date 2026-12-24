import { env } from 'node:process';

export default {
  // The app and clinic sites have separate root layouts, so addresses that
  // match no route need their own page: src/app/global-not-found.tsx.
  experimental: { globalNotFound: true },
  // Keep browser tests independent of a running development workspace.
  ...(env.QMS_WEB_E2E === 'true' && {
    distDir: '.next/e2e',
    allowedDevOrigins: ['127.0.0.1'],
    typescript: { tsconfigPath: 'tsconfig.e2e.json' },
  }),
};
