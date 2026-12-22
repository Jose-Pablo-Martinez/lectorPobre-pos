/**
 * @file inventoryFormatters.ts
 * @description Etiquetas legibles en español y opciones táctiles para el módulo de Inventario:
 * los 10 tipos de movimiento Kardex, alcances (`Web` / `Solo POS`), filtros y nombres PDF.
 * @satisfies RF-01, RF-02, RF-05, RF-28, RF-31, RF-39
 */
import type { MovementType, ProductScope } from '@/core/domain';
import type { TouchSelectOption } from '@/shared/components/TouchSelect.vue';

/** Etiquetas descriptivas en español para los 10 tipos oficiales de `inventory_movements`. */
export const MOVEMENT_TYPE_LABELS: Readonly<Record<MovementType, string>> = {
  ticket_sale: 'Venta confirmada',
  ticket_cancel_restore: 'Cancelación con devolución',
  ticket_cancel_no_restore: 'Cancelación sin devolución',
  restock: 'Reposición de existencias',
  manual_adjust: 'Ajuste manual',
  csv_import: 'Importación CSV',
  initial_load: 'Carga inicial',
  partner_consignment_out: 'Salida a consignación',
  partner_consignment_return: 'Devolución de consignación',
  partner_wholesale_out: 'Venta en firme a aliado',
};

/** Etiquetas cortas de origen del producto padre para badges y reportes. */
export const PRODUCT_SCOPE_LABELS: Readonly<Record<ProductScope, string>> = {
  web_sync: 'Web',
  pos_only: 'Solo POS',
};

/** Opciones del filtro de estado de existencias en `InventoryFiltersBar`. */
export const STOCK_FILTER_OPTIONS: readonly TouchSelectOption[] = [
  { value: 'all', label: 'Todos los estados' },
  { value: 'available', label: 'Disponible' },
  { value: 'low_stock', label: 'Pocas piezas' },
  { value: 'out_of_stock', label: 'Agotado' },
];

/** Opciones del filtro de origen del catálogo en `InventoryFiltersBar`. */
export const SCOPE_FILTER_OPTIONS: readonly TouchSelectOption[] = [
  { value: 'all', label: 'Todos los orígenes' },
  { value: 'web_sync', label: 'Web (sincronizable)' },
  { value: 'pos_only', label: 'Solo POS' },
];

/** Opciones del filtro de origen de notas de entrada en `InventoryNotesReportView`. */
export const NOTE_SOURCE_FILTER_OPTIONS: readonly TouchSelectOption[] = [
  { value: 'all', label: 'Todos los orígenes' },
  { value: 'manual', label: 'Captura manual' },
  { value: 'csv_delta', label: 'Importación CSV delta' },
];

/**
 * Formatea una variación numérica de stock con signo explícito (`+5`, `-2`, `0`).
 *
 * @param delta - Variación entera de unidades.
 * @returns Cadena con signo tabular lista para el Kardex.
 * @satisfies RF-02
 */
export function formatSignedDelta(delta: number): string {
  if (delta > 0) {
    return `+${delta}`;
  }
  return String(delta);
}

/**
 * Construye un nombre de archivo seguro para compartir el PDF de una nota `ENT-...`.
 *
 * @param folio - Folio monotónico de la nota (ej. `ENT-2026-0001`).
 * @returns Nombre de archivo PDF en minúsculas sin caracteres peligrosos.
 * @satisfies RF-28
 */
export function buildEntryNotePdfFilename(folio: string): string {
  const safeFolio = folio
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9-]+/g, '-')
    .split('-')
    .filter((segment) => segment.length > 0)
    .join('-');
  return `entrada-${safeFolio || 'nota'}.pdf`;
}

/**
 * Convierte un rango de fechas `YYYY-MM-DD` (local) a límites ISO-8601 UTC inclusivos.
 *
 * @param startDate - Fecha inicial opcional (`YYYY-MM-DD`).
 * @param endDate - Fecha final opcional (`YYYY-MM-DD`).
 * @returns Objeto con `fromIso` y `toIso` listos para consultar `listInventoryNotes`.
 * @satisfies RF-31
 */
export function buildUtcDayRangeFromLocalDates(
  startDate: string,
  endDate: string,
): { readonly fromIso?: string; readonly toIso?: string } {
  const result: { fromIso?: string; toIso?: string } = {};
  if (startDate.trim().length > 0) {
    const start = new Date(`${startDate.trim()}T00:00:00`);
    if (!Number.isNaN(start.getTime())) {
      result.fromIso = start.toISOString();
    }
  }
  if (endDate.trim().length > 0) {
    const end = new Date(`${endDate.trim()}T23:59:59.999`);
    if (!Number.isNaN(end.getTime())) {
      result.toIso = end.toISOString();
    }
  }
  return result;
}
