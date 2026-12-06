import { env } from 'node:process';

// Keep browser tests independent of a running development workspace.
export default env.QMS_WEB_E2E === 'true'
  ? { distDir: '.next/e2e', typescript: { tsconfigPath: 'tsconfig.e2e.json' } }
  : {};
