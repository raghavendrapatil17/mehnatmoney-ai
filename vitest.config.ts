import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: {
    '@core': fileURLToPath(new URL('./packages/core/src', import.meta.url)),
    '@': fileURLToPath(new URL('./src', import.meta.url)),
  } },
  test: {
    include: ['tests/**/*.test.{mjs,ts}'],
    // The schema test runs under node --test (npm run test:db); browser tests run under Playwright.
    exclude: ['tests/schema.test.mjs', 'tests/e2e/**', 'node_modules/**'],
    environment: 'node',
  },
});
