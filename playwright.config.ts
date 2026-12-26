/**
 * @file playwright.config.ts
 * @description Configuración E2E de Playwright (solo Chromium) contra el build de producción
 * servido con `pnpm preview` (`sql.js` en memoria/IndexedDB) en viewports `360×800` y `1024×768`.
 * @satisfies ST-01..ST-08, RC-01, RC-05
 */
import { defineConfig } from '@playwright/test';

const PREVIEW_PORT = 4173;
const PREVIEW_URL = `http://127.0.0.1:${PREVIEW_PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: PREVIEW_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    acceptDownloads: true,
  },
  webServer: {
    command: `pnpm build && pnpm preview --host 127.0.0.1 --port ${PREVIEW_PORT} --strictPort`,
    url: PREVIEW_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'mobile-360x800',
      use: {
        viewport: { width: 360, height: 800 },
        hasTouch: true,
        isMobile: true,
      },
      testMatch: [
        'st01-*.spec.ts',
        'st03-*.spec.ts',
        'st05-*.spec.ts',
        'st08-*.spec.ts',
        'st09-*.spec.ts',
      ],
    },
    {
      name: 'tablet-1024x768',
      use: {
        viewport: { width: 1024, height: 768 },
        hasTouch: true,
        isMobile: false,
      },
      testMatch: [
        'st02-*.spec.ts',
        'st04-*.spec.ts',
        'st06-*.spec.ts',
        'st07-*.spec.ts',
        'st08-*.spec.ts',
        'st09-*.spec.ts',
      ],
    },
  ],
});
