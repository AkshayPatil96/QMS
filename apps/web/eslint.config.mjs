import { base, prettier } from '@qms/eslint-config';
import next from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  ...base,
  next.configs['core-web-vitals'],
  reactHooks.configs.flat.recommended,
  prettier,
];
