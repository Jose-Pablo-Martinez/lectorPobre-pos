/**
 * @file csvSyncHelpers.spec.ts
 * @description Pruebas unitarias puras de `csvSyncFormatters.ts`: detección de modo `set`/`delta`,
 * nombre canónico `stock_actualizado_YYYYMMDD.csv` y formateo legible de tamaño.
 * @satisfies RF-03, RF-04, RNF-08
 */
import { describe, expect, it } from 'vitest';
import {
  CSV_ACTION_LABELS,
  CSV_MODE_OPTIONS,
  SYNC_DIRECTION_LABELS,
  SYNC_MODE_LABELS,
  buildP65cExportFilename,
  detectCsvModeFromHeaders,
  formatFileSizeKb,
  formatSyncLogSummary,
} from '@/modules/csv-sync/utils/csvSyncFormatters';

describe('csvSyncFormatters', () => {
  it('cubre constantes, detección de modo, resúmenes de sync_logs, nombre P6.5-C y formateo de bytes', () => {
    expect(CSV_MODE_OPTIONS).toEqual([
      { value: 'set', label: 'Catálogo web completo' },
      { value: 'delta', label: 'Sumar o restar piezas (+N / -N)' },
    ]);
    expect(SYNC_MODE_LABELS).toEqual({
      set: 'Catálogo web',
      delta: 'Ajuste +/-',
      bootstrap_upsert: 'Carga inicial',
    });
    expect(Object.keys(CSV_ACTION_LABELS)).toHaveLength(4);
    expect(SYNC_DIRECTION_LABELS.import).toBe('Importación');

    expect(
      formatSyncLogSummary({
        id: 'l1',
        direction: 'export',
        mode: 'set',
        fileName: 'exp.csv',
        fileSha256: null,
        idempotencyKey: null,
        rowsTotal: 1,
        rowsCreated: 0,
        rowsUpdated: 1,
        rowsSkipped: 0,
        rowsFailed: 0,
        status: 'success',
        summaryJson: null,
        createdAt: '2026-12-23T18:00:00.000Z',
      }),
    ).toBe('1 variante exportada');
    expect(
      formatSyncLogSummary({
        id: 'l2',
        direction: 'export',
        mode: 'set',
        fileName: 'exp2.csv',
        fileSha256: null,
        idempotencyKey: null,
        rowsTotal: 5,
        rowsCreated: 0,
        rowsUpdated: 5,
        rowsSkipped: 0,
        rowsFailed: 0,
        status: 'success',
        summaryJson: null,
        createdAt: '2026-12-23T18:00:00.000Z',
      }),
    ).toBe('5 variantes exportadas');
    expect(
      formatSyncLogSummary({
        id: 'l3',
        direction: 'import',
        mode: 'set',
        fileName: 'imp.csv',
        fileSha256: null,
        idempotencyKey: null,
        rowsTotal: 4,
        rowsCreated: 1,
        rowsUpdated: 2,
        rowsSkipped: 1,
        rowsFailed: 0,
        status: 'success',
        summaryJson: null,
        createdAt: '2026-12-23T18:00:00.000Z',
      }),
    ).toBe('4 filas · 1 nuevos · 2 act.');
    expect(
      formatSyncLogSummary({
        id: 'l4',
        direction: 'import',
        mode: 'delta',
        fileName: 'imp-err.csv',
        fileSha256: null,
        idempotencyKey: null,
        rowsTotal: 4,
        rowsCreated: 0,
        rowsUpdated: 2,
        rowsSkipped: 0,
        rowsFailed: 2,
        status: 'partial',
        summaryJson: null,
        createdAt: '2026-12-23T18:00:00.000Z',
      }),
    ).toBe('4 filas · 0 nuevos · 2 act. · 2 errores');

    expect(detectCsvModeFromHeaders(['sku', 'delta', 'motivo'])).toBe('delta');
    expect(detectCsvModeFromHeaders(['sanity_id', 'stock', 'precio'])).toBe('set');
    expect(detectCsvModeFromHeaders(['sanity_id', 'stock', 'delta'])).toBe('set');

    expect(buildP65cExportFilename('2026-12-23T18:00:00.000Z')).toBe(
      'stock_actualizado_20261223.csv',
    );
    expect(buildP65cExportFilename('fecha-invalida')).toBe('stock_actualizado_export.csv');

    expect(formatFileSizeKb(0)).toBe('0 KB');
    expect(formatFileSizeKb(512)).toBe('0.5 KB');
    expect(formatFileSizeKb(20_480)).toBe('20 KB');
  });
});
