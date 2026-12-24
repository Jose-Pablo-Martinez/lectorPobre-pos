/**
 * @file Lectura y validación segura de variables de entorno públicas de Vite.
 * @description Normaliza el entorno de ejecución, bandera de Modo Demo (RC-07)
 * y umbral predeterminado de stock bajo sin depender de APIs nativas (RNF-10).
 */

/** Entornos soportados por el shell POS. */
export const APP_ENVIRONMENTS = ['development', 'production', 'test', 'demo'] as const;

export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];

/** Contrato inmutable de configuración pública de la aplicación. */
export interface AppEnvConfig {
  readonly appEnv: AppEnvironment;
  readonly forceDemoMode: boolean;
  readonly lowStockDefault: number;
}

export const DEFAULT_LOW_STOCK_THRESHOLD = 1;
export const MIN_LOW_STOCK_THRESHOLD = 0;
export const MAX_LOW_STOCK_THRESHOLD = 999;

type RawEnvSource = Readonly<{
  readonly VITE_APP_ENV?: string;
  readonly VITE_FORCE_DEMO_MODE?: string;
  readonly VITE_LOW_STOCK_DEFAULT?: string;
  readonly PROD?: boolean;
}>;

const ENV_SET: ReadonlySet<string> = new Set(APP_ENVIRONMENTS);

/**
 * Valida y normaliza el nombre del entorno de ejecución.
 * @param value Valor crudo recibido desde VITE_APP_ENV.
 * @param fallback Entorno de respaldo cuando el valor está ausente o no es reconocido.
 * @returns Entorno reconocido o el respaldo seguro (`'development'` por defecto).
 * @satisfies RNF-01
 */
export function parseAppEnvironment(
  value?: string,
  fallback: AppEnvironment = 'development',
): AppEnvironment {
  const normalized = value?.trim().toLowerCase() ?? '';
  if (ENV_SET.has(normalized)) {
    return normalized as AppEnvironment;
  }
  return fallback;
}

/**
 * Interpreta una bandera booleana textual de configuración.
 * @param value Valor crudo recibido desde variables VITE_*.
 * @returns true únicamente para 'true' o '1' (sin distinguir mayúsculas).
 * @satisfies RC-07
 */
export function parseBooleanFlag(value?: string): boolean {
  const normalized = value?.trim().toLowerCase() ?? '';
  return normalized === 'true' || normalized === '1';
}

/**
 * Parsea el umbral predeterminado de stock bajo acotado a un rango entero seguro.
 * @param value Valor crudo recibido desde VITE_LOW_STOCK_DEFAULT.
 * @returns Entero válido en [0, 999] o el valor predeterminado (1).
 * @satisfies RF-05
 */
export function parseLowStockDefault(value?: string): number {
  const trimmed = value?.trim() ?? '';
  if (trimmed.length === 0) {
    return DEFAULT_LOW_STOCK_THRESHOLD;
  }

  const parsed = Number(trimmed);
  if (
    !Number.isInteger(parsed) ||
    parsed < MIN_LOW_STOCK_THRESHOLD ||
    parsed > MAX_LOW_STOCK_THRESHOLD
  ) {
    return DEFAULT_LOW_STOCK_THRESHOLD;
  }

  return parsed;
}

/**
 * Construye la configuración tipada de arranque a partir de las variables Vite.
 * @param rawEnv Fuente opcional de variables para facilitar pruebas deterministas.
 * @returns Objeto inmutable AppEnvConfig listo para consumo en UI.
 * @satisfies RC-07
 */
export function readEnvConfig(rawEnv: RawEnvSource = import.meta.env): AppEnvConfig {
  const fallbackEnv: AppEnvironment = rawEnv.PROD === true ? 'production' : 'development';
  return {
    appEnv: parseAppEnvironment(rawEnv.VITE_APP_ENV, fallbackEnv),
    forceDemoMode: parseBooleanFlag(rawEnv.VITE_FORCE_DEMO_MODE),
    lowStockDefault: parseLowStockDefault(rawEnv.VITE_LOW_STOCK_DEFAULT),
  } satisfies AppEnvConfig;
}
