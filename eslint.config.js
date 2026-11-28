import tseslint from 'typescript-eslint';

export default [
  { ignores: ['dist/**', 'dev-dist/**', 'playwright-report/**', 'test-results/**', 'apps/mobile/.expo/**', 'apps/mobile/dist-*/**', 'apps/mobile/node_modules/**', 'apps/mobile/*.config.js'] },
  ...tseslint.configs.recommended,
];
