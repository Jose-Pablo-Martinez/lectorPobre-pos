/**
 * @file Pruebas unitarias para la lectura tipada de variables de entorno públicas.
 * @satisfies RF-05, RNF-01, RC-07
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  MAX_LOW_STOCK_THRESHOLD,
  MIN_LOW_STOCK_THRESHOLD,
  parseAppEnvironment,
  parseBooleanFlag,
  parseLowStockDefault,
  readEnvConfig,
} from '@/shared/utils/envConfig';

describe('envConfig — lectura y validación de entorno público', () => {
  describe('parseAppEnvironment', () => {
    it.each([
      { raw: 'development', expected: 'development' },
      { raw: '  PRODUCTION  ', expected: 'production' },
      { raw: 'Test', expected: 'test' },
      { raw: 'demo', expected: 'demo' },
      { raw: undefined, expected: 'development' },
      { raw: '', expected: 'development' },
      { raw: 'staging', expected: 'development' },
    ])('normaliza "$raw" hacia "$expected"', ({ raw, expected }) => {
      // Act
      const result = parseAppEnvironment(raw);

      // Assert
      expect(result).toBe(expected);
    });
  });

  describe('parseBooleanFlag', () => {
    it.each([
      { raw: 'true', expected: true },
      { raw: ' TRUE ', expected: true },
      { raw: '1', expected: true },
      { raw: 'false', expected: false },
      { raw: '0', expected: false },
      { raw: '', expected: false },
      { raw: undefined, expected: false },
      { raw: 'yes', expected: false },
    ])('interpreta "$raw" como $expected', ({ raw, expected }) => {
      // Act
      const result = parseBooleanFlag(raw);

      // Assert
      expect(result).toBe(expected);
    });
  });

  describe('parseLowStockDefault', () => {
    it.each([
      { raw: String(MIN_LOW_STOCK_THRESHOLD), expected: MIN_LOW_STOCK_THRESHOLD },
      { raw: '5', expected: 5 },
      { raw: String(MAX_LOW_STOCK_THRESHOLD), expected: MAX_LOW_STOCK_THRESHOLD },
      { raw: '  12 ', expected: 12 },
      { raw: undefined, expected: DEFAULT_LOW_STOCK_THRESHOLD },
      { raw: '   ', expected: DEFAULT_LOW_STOCK_THRESHOLD },
      { raw: '-1', expected: DEFAULT_LOW_STOCK_THRESHOLD },
      { raw: '1000', expected: DEFAULT_LOW_STOCK_THRESHOLD },
      { raw: '3.5', expected: DEFAULT_LOW_STOCK_THRESHOLD },
      { raw: 'abc', expected: DEFAULT_LOW_STOCK_THRESHOLD },
    ])('valida umbral "$raw" devolviendo $expected', ({ raw, expected }) => {
      // Act
      const result = parseLowStockDefault(raw);

      // Assert
      expect(result).toBe(expected);
    });
  });

  describe('readEnvConfig', () => {
    it('construye configuración inmutable con valores válidos de entorno', () => {
      // Arrange
      const rawEnv = {
        VITE_APP_ENV: 'demo',
        VITE_FORCE_DEMO_MODE: 'true',
        VITE_LOW_STOCK_DEFAULT: '7',
      };

      // Act
      const config = readEnvConfig(rawEnv);

      // Assert
      expect(config).toEqual({
        appEnv: 'demo',
        forceDemoMode: true,
        lowStockDefault: 7,
      });
    });

    it('usa valores predeterminados seguros ante import.meta.env por defecto', () => {
      // Act
      const config = readEnvConfig();

      // Assert
      expect(config.appEnv).toBe('development');
      expect(config.forceDemoMode).toBe(false);
      expect(config.lowStockDefault).toBe(DEFAULT_LOW_STOCK_THRESHOLD);
    });

    it('resuelve production cuando PROD=true y VITE_APP_ENV no está definido', () => {
      const config = readEnvConfig({ PROD: true });
      expect(config.appEnv).toBe('production');
      expect(parseAppEnvironment(undefined, 'production')).toBe('production');
    });
  });
});
