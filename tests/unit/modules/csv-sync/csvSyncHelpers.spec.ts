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
  buildP65cExportFilename,
  detectCsvModeFromHeaders,
  formatFileSizeKb,
} from '@/modules/csv-sync/utils/csvSyncFormatters';

describe('csvSyncFormatters', () => {
  it('cubre constantes, detección de modo, nombre P6.5-C y formateo de bytes', () => {
    expect(CSV_MODE_OPTIONS).toHaveLength(2);
    expect(Object.keys(CSV_ACTION_LABELS)).toHaveLength(4);
    expect(SYNC_DIRECTION_LABELS.import).toBe('Importación');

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
