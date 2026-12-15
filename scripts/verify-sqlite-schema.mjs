/**
 * @file Verificación programática del esquema SQLite 3 (3FN) contra better-sqlite3 real.
 * @description Valida orden de pragmas (auto_vacuum = INCREMENTAL antes de WAL y fuera de
 * transacción), foreign_keys = ON, exactamente 25 tablas, 3 vistas, 3 triggers,
 * user_version >= 1 y PRAGMA integrity_check.
 * @satisfies RNF-03, RNF-07
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const CURRENT_FILE = fileURLToPath(import.meta.url);
const ROOT_DIR = path.resolve(path.dirname(CURRENT_FILE), '..');
const DEFAULT_SCHEMA_PATH = path.join(
  ROOT_DIR,
  'src',
  'database',
  'migrations',
  '001_initial_schema.sql',
);

export const EXPECTED_TABLES = Object.freeze([
  'categories',
  'subcategories',
  'products',
  'product_variants',
  'variant_attributes',
  'product_subcategories',
  'product_keywords',
  'payment_methods',
  'work_sessions',
  'tickets',
  'ticket_items',
  'ticket_payments',
  'promotions',
  'promotion_targets',
  'ticket_discounts',
  'session_cuts',
  'session_cut_breakdowns',
  'inventory_movements',
  'sync_logs',
  'partner_locations',
  'inventory_notes',
  'inventory_note_items',
  'partner_settlements',
  'partner_settlement_items',
  'app_settings',
]);

export const EXPECTED_VIEWS = Object.freeze([
  'v_variant_available_stock',
  'v_ticket_totals',
  'v_partner_consignment_stock',
]);

export const EXPECTED_TRIGGERS = Object.freeze([
  'trg_validate_product_subcategory_parent',
  'trg_validate_product_subcategory_parent_upd',
  'trg_cleanup_subcategories_on_category_change',
]);

const AUTO_VACUUM_INCREMENTAL = 2;

/**
 * Compara la lista esperada contra los objetos realmente creados en sqlite_master.
 * @param {string} kind Tipo de objeto SQLite ('table' | 'view' | 'trigger').
 * @param {readonly string[]} expected Nombres exactos esperados según 3FN.
 * @param {readonly string[]} actual Nombres encontrados en sqlite_master.
 * @returns {string[]} Lista de errores descriptivos si hay faltantes o extras.
 */
function diffObjectSet(kind, expected, actual) {
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  const errors = [];

  for (const name of expected) {
    if (!actualSet.has(name)) {
      errors.push(`Falta ${kind} esperada: ${name}`);
    }
  }
  for (const name of actual) {
    if (!expectedSet.has(name)) {
      errors.push(`${kind} inesperada fuera de especificación: ${name}`);
    }
  }

  return errors;
}

/**
 * Formatea un resultado de PRAGMA de forma segura sin exponer `[object Object]`.
 * @param {unknown} value Valor devuelto por better-sqlite3 pragma().
 * @returns {string} Representación textual legible.
 */
function formatPragmaValue(value) {
  if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value) ?? 'undefined';
}

/**
 * Ejecuta la verificación completa del DDL SQLite en una base :memory: aislada.
 * @param {string} sqlContent Contenido SQL completo de 001_initial_schema.sql.
 * @returns {{ ok: boolean; errors: string[]; summary: Record<string, number> }}
 */
export function verifySchemaSql(sqlContent) {
  const db = new Database(':memory:');
  const errors = [];

  try {
    // Regla crítica SQLite: auto_vacuum = INCREMENTAL va ANTES de WAL y fuera de transacción
    db.pragma('auto_vacuum = INCREMENTAL');
    db.pragma('foreign_keys = ON');
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
    db.pragma('busy_timeout = 5000');

    const autoVacuum = db.pragma('auto_vacuum', { simple: true });
    if (autoVacuum !== AUTO_VACUUM_INCREMENTAL) {
      errors.push(
        `PRAGMA auto_vacuum esperado=2 (INCREMENTAL), obtenido=${formatPragmaValue(autoVacuum)}`,
      );
    }

    const foreignKeys = db.pragma('foreign_keys', { simple: true });
    if (foreignKeys !== 1) {
      errors.push(
        `PRAGMA foreign_keys esperado=1 (ON), obtenido=${formatPragmaValue(foreignKeys)}`,
      );
    }

    try {
      db.exec(sqlContent);
    } catch (error) {
      const detail = error instanceof Error ? error.message : formatPragmaValue(error);
      errors.push(`Error al ejecutar DDL SQLite: ${detail}`);
      return {
        ok: false,
        errors,
        summary: {
          tables: 0,
          views: 0,
          triggers: 0,
          userVersion: 0,
        },
      };
    }

    const rows = db
      .prepare(
        "SELECT name, type FROM sqlite_master WHERE type IN ('table', 'view', 'trigger') AND name NOT LIKE 'sqlite_%'",
      )
      .all();

    const tables = rows.filter((row) => row.type === 'table').map((row) => row.name);
    const views = rows.filter((row) => row.type === 'view').map((row) => row.name);
    const triggers = rows.filter((row) => row.type === 'trigger').map((row) => row.name);

    errors.push(
      ...diffObjectSet('tabla', EXPECTED_TABLES, tables),
      ...diffObjectSet('vista', EXPECTED_VIEWS, views),
      ...diffObjectSet('trigger', EXPECTED_TRIGGERS, triggers),
    );

    const userVersion = db.pragma('user_version', { simple: true });
    if (typeof userVersion !== 'number' || userVersion < 1) {
      errors.push(`PRAGMA user_version esperado >= 1, obtenido=${formatPragmaValue(userVersion)}`);
    }

    const integrity = db.pragma('integrity_check', { simple: true });
    if (integrity !== 'ok') {
      errors.push(`PRAGMA integrity_check falló: ${formatPragmaValue(integrity)}`);
    }

    return {
      ok: errors.length === 0,
      errors,
      summary: {
        tables: tables.length,
        views: views.length,
        triggers: triggers.length,
        userVersion: typeof userVersion === 'number' ? userVersion : 0,
      },
    };
  } finally {
    db.close();
  }
}

/**
 * Punto de entrada CLI para `pnpm run db:verify`.
 */
function main() {
  const strictMode = process.argv.includes('--strict');

  if (!existsSync(DEFAULT_SCHEMA_PATH)) {
    const pendingMsg =
      'Migración 001_initial_schema.sql aún no creada (se implementa en Fase 3.2). Esquema pendiente.';
    if (strictMode) {
      console.error(`[ERROR] ${pendingMsg}`);
      process.exitCode = 1;
      return;
    }
    console.log(`[AVISO] ${pendingMsg}`);
    return;
  }

  const sqlContent = readFileSync(DEFAULT_SCHEMA_PATH, 'utf8');
  const result = verifySchemaSql(sqlContent);

  if (!result.ok) {
    console.error('[ERROR] Falló la verificación del esquema SQLite 3FN:');
    for (const issue of result.errors) {
      console.error(`  - ${issue}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `[OK] Esquema SQLite 3FN validado: ${result.summary.tables} tablas, ${result.summary.views} vistas, ${result.summary.triggers} triggers, user_version=${result.summary.userVersion}, integrity_check=ok.`,
  );
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === path.resolve(CURRENT_FILE)) {
  main();
}
