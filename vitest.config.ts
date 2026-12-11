import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

/**
 * Configuración de Vitest 4 separando proyectos por entorno:
 * - unit: DOM simulado con happy-dom para dominio, stores y componentes Vue.
 * - integration: entorno Node real para pruebas SQLite con better-sqlite3.
 */
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      exclude: ['tests/e2e/**', 'node_modules/**', 'dist/**'],
      projects: [
        {
          extends: true,
          test: {
            name: 'unit',
            include: ['tests/unit/**/*.spec.ts'],
            environment: 'happy-dom',
          },
        },
        {
          extends: true,
          test: {
            name: 'integration',
            include: ['tests/integration/**/*.spec.ts'],
            environment: 'node',
          },
        },
      ],
      coverage: {
        provider: 'v8',
        reporter: ['text', 'lcov'],
        reportsDirectory: 'coverage',
        include: ['src/**/*.{ts,vue}'],
        exclude: [
          'src/main.ts',
          'src/env.d.ts',
          'src/router/**',
          'src/database/seeds/**',
          'src/platform/web/**',
          'src/**/*.d.ts',
        ],
        thresholds: {
          lines: 75,
          functions: 75,
          branches: 75,
          statements: 75,
        },
      },
    },
  }),
);
