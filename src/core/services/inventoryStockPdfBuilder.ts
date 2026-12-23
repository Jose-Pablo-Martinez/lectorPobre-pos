/**
 * @file inventoryStockPdfBuilder.ts
 * @description Generador puro `%PDF-1.4` del reporte interno de inventario completo
 * (`web_sync` + `pos_only`), sin alterar el contrato CSV `P6.5-C` (`RF-39`, `UT-DOM-12`).
 * Reutiliza primitivas de `pdfPrimitives.ts`, `pdfDocumentLayout.ts`, `money.ts` y `stockRules.ts`.
 * @satisfies RF-39, RNF-01, RNF-06
 */
import { AppError } from '../domain';
import type { ProductScope, ProductVariant, ProductWithVariants, StockStatus } from '../domain';
import { formatMxnCents } from './money';
import { formatPdfUtcTimestamp } from './pdfDocumentLayout';
import {
  PDF_SUBTITLE_FONT_SIZE,
  PDF_STUDIO_HEADER,
  PDF_TITLE_FONT_SIZE,
  type PdfTextLine,
  buildSimplePdf,
} from './pdfPrimitives';
import { DEFAULT_LOW_STOCK_THRESHOLD, evaluateVariantStockStatus } from './stockRules';

const SEPARATOR_LINE =
  '--------------------------------------------------------------------------';

const STOCK_STATUS_PDF_LABELS: Readonly<Record<StockStatus, string>> = {
  available: 'Disponible',
  low_stock: 'Pocas piezas',
  out_of_stock: 'Agotado',
};

const SCOPE_PDF_LABELS: Readonly<Record<ProductScope, string>> = {
  web_sync: 'Web',
  pos_only: 'Solo POS',
};

/** Resumen opcional de filtros activos aplicado al generar el reporte PDF (`RF-39`). */
export interface InventoryStockPdfFiltersSummary {
  readonly scopeModeLabel?: string;
  readonly categoryLabel?: string;
  readonly subcategoryLabels?: readonly string[];
  readonly stockStatusLabel?: string;
  readonly productScopeLabel?: string;
  readonly searchQuery?: string;
}

/** Datos de entrada para construir el reporte PDF de inventario completo (`RF-39`). */
export interface InventoryStockPdfInput {
  readonly generatedAtIso: string;
  readonly products: readonly ProductWithVariants[];
  readonly categoryNamesById: Readonly<Record<string, string>>;
  readonly defaultLowStockThreshold?: number;
  readonly includeCosts?: boolean;
  readonly includeInactive?: boolean;
  readonly filtersSummary?: InventoryStockPdfFiltersSummary;
}

interface ReportVariantEntry {
  readonly product: ProductWithVariants;
  readonly variant: ProductVariant;
  readonly status: StockStatus;
  readonly categoryName: string;
}

function collectReportEntries(input: InventoryStockPdfInput): readonly ReportVariantEntry[] {
  const defaultThreshold = input.defaultLowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
  const includeInactive = input.includeInactive ?? false;
  const entries: ReportVariantEntry[] = [];

  for (const product of input.products) {
    if (!includeInactive && !product.isActive) {
      continue;
    }
    const categoryName = input.categoryNamesById[product.categoryId] ?? 'Sin categoría';
    for (const variant of product.variants) {
      if (!includeInactive && !variant.isActive) {
        continue;
      }
      const threshold = variant.lowStockThreshold ?? defaultThreshold;
      const status = evaluateVariantStockStatus(variant.stock, threshold);
      entries.push({ product, variant, status, categoryName });
    }
  }
  return entries;
}

function buildFilterLines(input: InventoryStockPdfInput): readonly string[] {
  const summary = input.filtersSummary;
  const lines: string[] = [];
  if (summary?.scopeModeLabel) {
    lines.push(`Alcance: ${summary.scopeModeLabel}`);
  }
  if (summary?.categoryLabel) {
    lines.push(`Categoría: ${summary.categoryLabel}`);
  }
  if (summary?.subcategoryLabels && summary.subcategoryLabels.length > 0) {
    lines.push(`Subcategorías: ${summary.subcategoryLabels.join(', ')}`);
  }
  if (summary?.stockStatusLabel) {
    lines.push(`Estado de stock: ${summary.stockStatusLabel}`);
  }
  if (summary?.productScopeLabel) {
    lines.push(`Origen: ${summary.productScopeLabel}`);
  }
  if (summary?.searchQuery && summary.searchQuery.trim().length > 0) {
    lines.push(`Búsqueda: ${summary.searchQuery.trim()}`);
  }
  lines.push(`Costos de producción: ${input.includeCosts ? 'Incluidos' : 'Ocultos'}`);
  return lines;
}

function formatEntryLines(entry: ReportVariantEntry, includeCosts: boolean): readonly PdfTextLine[] {
  const { product, variant, status, categoryName } = entry;
  const variantLabel = variant.label.trim();
  const showVariantLabel = variantLabel.length > 0 && !(variant.isDefault && product.variants.length === 1);
  const labelSuffix = showVariantLabel ? ` [${variantLabel}]` : '';
  const skuSuffix = variant.sku && variant.sku.trim().length > 0 ? ` (${variant.sku.trim()})` : '';
  const scopeLabel = SCOPE_PDF_LABELS[product.productScope];
  const inactiveSuffix = !product.isActive || !variant.isActive ? ' [Inactivo]' : '';

  const pricePart = `Precio: ${formatMxnCents(variant.priceCents)} MXN`;
  const costPart = includeCosts ? `   |   Costo: ${formatMxnCents(variant.costCents)} MXN` : '';

  return [
    {
      text: `${product.name}${labelSuffix}${skuSuffix}${inactiveSuffix}`,
      bold: true,
      spaceBefore: 5,
    },
    {
      text: `   ${categoryName}   |   Origen: ${scopeLabel}   |   Stock: ${variant.stock} pzas (${STOCK_STATUS_PDF_LABELS[status]})`,
    },
    {
      text: `   ${pricePart}${costPart}`,
    },
  ];
}

function buildSummaryLines(
  entries: readonly ReportVariantEntry[],
  includeCosts: boolean,
): readonly PdfTextLine[] {
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalRetailCents = 0;
  let totalCostCents = 0;

  for (const entry of entries) {
    totalUnits += entry.variant.stock;
    totalRetailCents += entry.variant.stock * entry.variant.priceCents;
    totalCostCents += entry.variant.stock * entry.variant.costCents;
    if (entry.status === 'low_stock') {
      lowStockCount += 1;
    } else if (entry.status === 'out_of_stock') {
      outOfStockCount += 1;
    }
  }

  const lines: PdfTextLine[] = [
    { text: SEPARATOR_LINE, spaceBefore: 8 },
    { text: 'Resumen del inventario', bold: true, size: PDF_SUBTITLE_FONT_SIZE, spaceBefore: 2 },
    { text: `Variantes incluidas: ${entries.length}   |   Piezas totales: ${totalUnits}` },
    { text: `Pocas piezas: ${lowStockCount}   |   Agotadas: ${outOfStockCount}` },
    {
      text: `Valorizado a venta: ${formatMxnCents(totalRetailCents)} MXN`,
      bold: true,
      spaceBefore: 3,
    },
  ];
  if (includeCosts) {
    lines.push({
      text: `Valorizado a costo: ${formatMxnCents(totalCostCents)} MXN`,
      bold: true,
    });
  }
  return lines;
}

/**
 * Construye el nombre estándar `inventario-stock-YYYYMMDD-HHmm.pdf` usando fecha UTC (`RF-39`).
 *
 * @param generatedAtIso - Marca temporal ISO-8601 UTC de generación.
 * @returns Nombre de archivo seguro para exportación offline.
 * @satisfies RF-39
 */
export function buildInventoryStockPdfFilename(generatedAtIso: string): string {
  const parsed = Date.parse(generatedAtIso);
  const date = Number.isNaN(parsed) ? new Date(0) : new Date(parsed);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `inventario-stock-${year}${month}${day}-${hours}${minutes}.pdf`;
}

/**
 * Genera el reporte PDF sencillo `%PDF-1.4` con el estado vigente del inventario completo
 * (`web_sync` y `pos_only`), filtros aplicados, semáforos y valorizado exacto en centavos MXN.
 *
 * @param input - Productos, nombres de categoría, fecha UTC y opciones de exportación.
 * @returns Bytes binarios del PDF listo para `IFileTransferAdapter.saveAndShareBinary`.
 * @throws {AppError} `EMPTY_INVENTORY_NOTE` cuando no hay variantes para reportar.
 * @satisfies RF-39, RNF-01, RNF-06
 */
export function buildInventoryStockPdf(input: InventoryStockPdfInput): Uint8Array {
  const entries = collectReportEntries(input);
  if (entries.length === 0) {
    throw new AppError(
      'EMPTY_INVENTORY_NOTE',
      'No hay artículos para incluir en el reporte PDF de inventario.',
    );
  }

  const includeCosts = input.includeCosts ?? false;
  const headerLines: PdfTextLine[] = [
    { text: PDF_STUDIO_HEADER, bold: true, size: PDF_TITLE_FONT_SIZE },
    { text: 'Reporte de Inventario Completo', bold: true, size: PDF_SUBTITLE_FONT_SIZE, spaceBefore: 4 },
    { text: `Generado: ${formatPdfUtcTimestamp(input.generatedAtIso)}`, spaceBefore: 4 },
    ...buildFilterLines(input).map((text) => ({ text })),
    { text: SEPARATOR_LINE, spaceBefore: 4 },
  ];

  const itemLines = entries.flatMap((entry) => formatEntryLines(entry, includeCosts));
  const summaryLines = buildSummaryLines(entries, includeCosts);

  return buildSimplePdf({
    documentTitle: 'Reporte de Inventario Completo',
    lines: [...headerLines, ...itemLines, ...summaryLines],
    footerText: null,
  });
}
