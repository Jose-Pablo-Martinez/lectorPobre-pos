/**
 * @file csv.ts
 * @description Contratos tipados para importación CSV v2 (`set` y `delta` con Dry-Run)
 * y exportación compatible con el Panel Web `P6.5-C`.
 * @satisfies RF-03, RF-04, RNF-08
 */
import type { VariantAttribute } from './product';

/** Modalidades soportadas en la importación CSV de inventario (`RF-03`). */
export const CSV_IMPORT_MODES = ['set', 'delta'] as const;

export type CsvImportMode = (typeof CSV_IMPORT_MODES)[number];

/** Acciones calculadas por el plan Dry-Run antes de escribir en SQLite. */
export const CSV_IMPORT_ACTIONS = ['create_web_sync', 'update', 'unchanged', 'error'] as const;

export type CsvImportAction = (typeof CSV_IMPORT_ACTIONS)[number];

/** Fila normalizada de plantilla completa `P6.5-C` v2 en modo `set`. */
export interface CsvStockRow {
  readonly rowNumber: number;
  readonly sanityId: string;
  readonly variantKey: string | null;
  readonly sku: string | null;
  readonly slug: string | null;
  readonly name: string;
  readonly variantLabel: string | null;
  readonly attributes: readonly Pick<VariantAttribute, 'attrName' | 'attrValue'>[];
  readonly categoryName: string | null;
  readonly subcategoryNames: readonly string[];
  readonly stock: number;
  readonly priceCents: number;
  readonly isActive: boolean;
  readonly remoteImageUrl: string | null;
  readonly variantRemoteImageUrl: string | null;
  readonly keywords: readonly string[];
}

/** Fila normalizada de plantilla ligera de ajuste rápido en modo `delta`. */
export interface CsvDeltaRow {
  readonly rowNumber: number;
  readonly sanityId: string | null;
  readonly variantKey: string | null;
  readonly sku: string | null;
  readonly delta: number;
  readonly reason: string | null;
}

/** Banderas de presencia de columnas opcionales en un archivo CSV `set`. */
export interface CsvSetColumnFlags {
  readonly hasCategory: boolean;
  readonly hasSubcategories: boolean;
  readonly hasKeywords: boolean;
  readonly hasParentImage: boolean;
  readonly hasVariantImage: boolean;
  readonly hasSlug: boolean;
  readonly hasAttributes: boolean;
  readonly hasActive: boolean;
}

/** Elemento de vista previa por fila evaluada durante el Dry-Run de importación. */
export interface CsvPreviewRow {
  readonly rowNumber: number;
  readonly action: CsvImportAction;
  readonly matchedVariantId: string | null;
  readonly sanityId: string | null;
  readonly variantKey: string | null;
  readonly sku: string | null;
  readonly displayName: string;
  readonly currentStock: number | null;
  readonly nextStock: number | null;
  readonly reuseParentImage: boolean;
  readonly message: string;
  readonly changedFields?: readonly string[];
}

/** Plan completo resultante del análisis Dry-Run de un archivo CSV entrante. */
export interface CsvImportPlan {
  readonly mode: CsvImportMode;
  readonly totalRows: number;
  readonly createCount: number;
  readonly updateCount: number;
  readonly unchangedCount: number;
  readonly errorCount: number;
  readonly hasPositiveEntries: boolean;
  readonly previewRows: readonly CsvPreviewRow[];
  readonly setRows: readonly CsvStockRow[];
  readonly deltaRows: readonly CsvDeltaRow[];
  readonly setColumnFlags?: CsvSetColumnFlags;
  readonly hasCategoryChanges?: boolean;
}

/** Proyección por variante filtrada exclusivamente a `web_sync` para exportar `P6.5-C` v2. */
export interface CsvExportVariantRow {
  readonly sanityId: string;
  readonly variantKey: string | null;
  readonly sku: string | null;
  readonly slug: string | null;
  readonly stock: number;
  readonly priceCents: number;
  readonly isActive: boolean;
  readonly updatedAt: string;
  readonly reason: string;
}
