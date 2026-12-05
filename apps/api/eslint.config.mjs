import { base, prettier } from '@qms/eslint-config';

export default [
  ...base,
  {
    files: ['test/**/*.mjs'],
    languageOptions: { globals: { fetch: 'readonly' } },
  },
  prettier,
];
