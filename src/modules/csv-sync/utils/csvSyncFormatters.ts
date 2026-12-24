/**
 * @file csvSyncFormatters.ts
 * @description Constantes y helpers puros de presentación, detección de modo (`set` vs `delta`),
 * formateo de tamaño de archivo y nombre seguro `stock_actualizado_YYYYMMDD.csv` (`P6.5-C`).
 * @satisfies RF-03, RF-04, RNF-08
 */
import type { CsvImportAction, CsvImportMode } from '@/core/domain';
import type { SyncLogMode } from '@/database/repositories/syncRowMappers';
import type { SyncLogRecord } from '@/database/repositories/syncRepository';
import type { TouchSelectOption } from '@/shared/components/TouchSelect.vue';

const BYTES_PER_KB = 1024;
const ISO_DATE_PREFIX_LENGTH = 10;

/** Opciones del selector de modalidad de importación CSV v2. */
export const CSV_MODE_OPTIONS: readonly TouchSelectOption[] = [
  { value: 'set', label: 'Catálogo web completo' },
  { value: 'delta', label: 'Sumar o restar piezas (+N / -N)' },
];

/** Etiquetas cortas y comprensibles para los modos en el historial `sync_logs`. */
export const SYNC_MODE_LABELS: Readonly<Record<SyncLogMode, string>> = {
  set: 'Catálogo web',
  delta: 'Ajuste +/-',
  bootstrap_upsert: 'Carga inicial',
};

/** Etiquetas legibles en español para las acciones del plan Dry-Run. */
export const CSV_ACTION_LABELS: Readonly<Record<CsvImportAction, string>> = {
  create_web_sync: 'Nuevo web',
  update: 'Actualizar',
  unchanged: 'Sin cambios',
  error: 'Error',
};

/** Clases semánticas de badge por acción del Dry-Run (claro y oscuro). */
export const CSV_ACTION_BADGE_CLASSES: Readonly<Record<CsvImportAction, string>> = {
  create_web_sync: 'border-brand-primary/40 bg-brand-primary/10 text-brand-primary',
  update: 'border-status-ok/40 bg-status-ok/10 text-status-ok',
  unchanged: 'border-border-subtle/60 bg-surface-input text-ink-muted',
  error: 'border-status-danger/45 bg-status-danger/10 text-status-danger',
};

/** Etiquetas cortas de dirección de sincronización para `sync_logs`. */
export const SYNC_DIRECTION_LABELS: Readonly<Record<'import' | 'export', string>> = {
  import: 'Importación',
  export: 'Exportación',
};

/**
 * Resume un registro de `sync_logs` diferenciando exportación vs importación sin ruido (`Err.: 0`).
 *
 * @param log - Registro histórico de sincronización CSV.
 * @returns Cadena legible para el operador.
 * @satisfies RF-03, RF-04
 */
export function formatSyncLogSummary(log: SyncLogRecord): string {
  if (log.direction === 'export') {
    return log.rowsTotal === 1
      ? '1 variante exportada'
      : `${log.rowsTotal} variantes exportadas`;
  }
  const parts = [
    `${log.rowsTotal} filas`,
    `${log.rowsCreated} nuevos`,
    `${log.rowsUpdated} act.`,
  ];
  if (log.rowsFailed > 0) {
    parts.push(`${log.rowsFailed} errores`);
  }
  return parts.join(' · ');
}

/**
 * Infiere el modo inicial (`delta` vs `set`) inspeccionando las cabeceras normalizadas del CSV.
 *
 * @param headers - Cabeceras en minúsculas devueltas por `parseIncomingCsv`.
 * @returns `'delta'` si contiene columna `delta` sin `stock`; de lo contrario `'set'`.
 * @satisfies RF-03
 */
export function detectCsvModeFromHeaders(headers: readonly string[]): CsvImportMode {
  if (headers.includes('delta') && !headers.includes('stock')) {
    return 'delta';
  }
  return 'set';
}

/**
 * Genera el nombre canónico `stock_actualizado_YYYYMMDD.csv` sin regexes complejos.
 *
 * @param nowIso - Fecha/hora UTC proveniente de `IClock`.
 * @returns Nombre de archivo listo para compartir por hoja nativa Share.
 * @satisfies RF-04
 */
export function buildP65cExportFilename(nowIso: string): string {
  const datePart = nowIso.slice(0, ISO_DATE_PREFIX_LENGTH).replaceAll('-', '');
  const cleanDigits = datePart.length === 8 && /^\d{8}$/.test(datePart) ? datePart : 'export';
  return `stock_actualizado_${cleanDigits}.csv`;
}

/**
 * Formatea un tamaño en bytes a KB legible (`tabular-nums`).
 *
 * @param bytes - Tamaño en bytes (`>= 0`).
 * @returns Cadena como `"12.4 KB"` o `"0.5 KB"`.
 */
export function formatFileSizeKb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 KB';
  }
  const kb = bytes / BYTES_PER_KB;
  return kb < 10 ? `${kb.toFixed(1)} KB` : `${Math.round(kb)} KB`;
}
