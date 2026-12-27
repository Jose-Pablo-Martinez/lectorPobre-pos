/**
 * @file playwright.demo.config.ts
 * @description Configuración E2E aislada para validar el build estático de la Demo Web
 * desplegada bajo `/lectorPobre-pos/` con `VITE_ROUTER_MODE=hash` y `VITE_FORCE_DEMO_MODE=true`.
 * No altera `playwright.config.ts` ni el build normal `dist/` de producción o Android.
 * @satisfies ST-10, RC-01, RC-07, SEC-07
 */
import { defineConfig } from '@playwright/test';

const DEMO_PREVIEW_PORT = 4174;
const DEMO_BASE_PATH = '/lectorPobre-pos/';
const DEMO_PREVIEW_URL = `http://127.0.0.1:${DEMO_PREVIEW_PORT}${DEMO_BASE_PATH}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: DEMO_PREVIEW_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    acceptDownloads: true,
  },
  webServer: {
    command: `pnpm exec vite build --base=${DEMO_BASE_PATH} && pnpm exec vite preview --base=${DEMO_BASE_PATH} --host 127.0.0.1 --port ${DEMO_PREVIEW_PORT} --strictPort`,
    env: {
      VITE_APP_ENV: 'demo',
      VITE_FORCE_DEMO_MODE: 'true',
      VITE_ROUTER_MODE: 'hash',
    },
    url: DEMO_PREVIEW_URL,
    reuseExistingServer: false,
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
      testMatch: ['st10-*.spec.ts'],
    },
    {
      name: 'tablet-1024x768',
      use: {
        viewport: { width: 1024, height: 768 },
        hasTouch: true,
        isMobile: false,
      },
      testMatch: ['st10-*.spec.ts'],
    },
  ],
});
