/**
 * @file Preparación segura de variables de entorno locales (.env.local) desde .env.example.
 * @description Copia únicamente variables públicas no sensibles sin sobrescribir .env.local,
 * detecta claves vacías/faltantes y valida la disponibilidad de ANDROID_HOME (SEC-01).
 * @satisfies RNF-01, SEC-01
 */
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENV_EXAMPLE_PATH = path.join(ROOT_DIR, '.env.example');
const ENV_LOCAL_PATH = path.join(ROOT_DIR, '.env.local');
const FORBIDDEN_KEY_WORDS = [
  'SECRET',
  'TOKEN',
  'PASSWORD',
  'PASSWD',
  'CREDENTIAL',
  'PRIVATE',
  'KEYSTORE',
  'API_KEY',
];

/**
 * Parsea un archivo .env en un mapa clave -> valor sin imprimir ni exponer secretos.
 * @param {string} content Contenido textual del archivo .env.
 * @returns {Map<string, string>} Pares clave-valor detectados.
 */
function parseEnvEntries(content) {
  const entries = new Map();
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.length === 0 || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex <= 0) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();
    entries.set(key, stripOptionalQuotes(value));
  }

  return entries;
}

/**
 * Retira comillas simples o dobles envolventes si el valor viene entrecomillado.
 * @param {string} value Valor crudo de la línea .env.
 * @returns {string} Valor sin comillas externas.
 */
function stripOptionalQuotes(value) {
  if (value.length < 2) {
    return value;
  }
  const first = value.at(0);
  const last = value.at(-1);
  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return value.slice(1, -1);
  }
  return value;
}

/**
 * Verifica que las claves de plantilla no representen secretos o credenciales privadas (SEC-01).
 * @param {Iterable<string>} keys Nombres de variables declaradas.
 * @returns {string[]} Lista de claves potencialmente sensibles.
 */
function findSensitiveKeys(keys) {
  const flagged = [];
  for (const key of keys) {
    const upperKey = key.toUpperCase();
    if (FORBIDDEN_KEY_WORDS.some((word) => upperKey.includes(word))) {
      flagged.push(key);
    }
  }
  return flagged;
}

/**
 * Revisa el estado de ANDROID_HOME sin modificar la configuración del usuario.
 */
function reportAndroidHomeStatus() {
  const androidHome = process.env.ANDROID_HOME?.trim() ?? '';
  if (androidHome.length === 0) {
    console.log('[WARN] ANDROID_HOME no está definido (necesario solo en Fase 2 para .apk).');
    return;
  }

  if (existsSync(androidHome)) {
    console.log(`[OK] ANDROID_HOME detectado: ${androidHome}`);
    return;
  }

  console.log(`[WARN] ANDROID_HOME apunta a una ruta inexistente: ${androidHome}`);
}

/**
 * Flujo principal de preparación de entorno local.
 */
function main() {
  if (!existsSync(ENV_EXAMPLE_PATH)) {
    console.error(
      '[ERROR] No se encontró .env.example en la raíz del proyecto. Créalo antes de ejecutar setup.',
    );
    process.exitCode = 1;
    return;
  }

  const exampleEntries = parseEnvEntries(readFileSync(ENV_EXAMPLE_PATH, 'utf8'));
  const sensitiveKeys = findSensitiveKeys(exampleEntries.keys());
  if (sensitiveKeys.length > 0) {
    console.error(
      `[ERROR] SEC-01: .env.example contiene claves prohibidas para POS offline: ${sensitiveKeys.join(', ')}`,
    );
    process.exitCode = 1;
    return;
  }

  // Nunca sobrescribe .env.local si el desarrollador ya tiene configuración local
  if (!existsSync(ENV_LOCAL_PATH)) {
    copyFileSync(ENV_EXAMPLE_PATH, ENV_LOCAL_PATH);
    console.log('[OK] Archivo .env.local creado desde .env.example (solo variables públicas).');
  } else {
    console.log('[OK] Archivo .env.local ya existe; se conserva sin sobrescribir.');
  }

  const localEntries = parseEnvEntries(readFileSync(ENV_LOCAL_PATH, 'utf8'));
  const localSensitiveKeys = findSensitiveKeys(localEntries.keys());
  if (localSensitiveKeys.length > 0) {
    console.error(
      `[ERROR] SEC-01: .env.local contiene claves prohibidas para POS offline: ${localSensitiveKeys.join(', ')}`,
    );
    process.exitCode = 1;
    return;
  }

  const missingKeys = [];
  const emptyKeys = [];

  for (const key of exampleEntries.keys()) {
    if (!localEntries.has(key)) {
      missingKeys.push(key);
    } else if ((localEntries.get(key) ?? '').length === 0) {
      emptyKeys.push(key);
    }
  }

  if (missingKeys.length > 0) {
    console.log(`[WARN] Variables faltantes en .env.local: ${missingKeys.join(', ')}`);
  }
  if (emptyKeys.length > 0) {
    console.log(`[WARN] Variables vacías en .env.local: ${emptyKeys.join(', ')}`);
  }
  if (missingKeys.length === 0 && emptyKeys.length === 0) {
    console.log('[OK] Todas las variables esperadas están definidas en .env.local.');
  }

  reportAndroidHomeStatus();

  console.log('\nSiguientes pasos recomendados:');
  console.log('  1. pnpm install');
  console.log('  2. pnpm run android:doctor');
  console.log('  3. pnpm run db:verify');
}

main();
