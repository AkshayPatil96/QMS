import { base, prettier } from '@qms/eslint-config';

export default [
  ...base,
  {
    files: ['prisma.config.ts'],
    languageOptions: {
      globals: { __dirname: 'readonly', process: 'readonly' },
    },
  },
  prettier,
];
