import tseslint from 'typescript-eslint';

export default [
  { ignores: ['dist/**', 'dev-dist/**', 'playwright-report/**', 'test-results/**'] },
  ...tseslint.configs.recommended,
];
