/**
 * @file pdfDocumentLayout.ts
 * @description Ayudantes de maquetación y ensamble compartidos por los comprobantes PDF
 * de ventas (`LP-`), entradas (`ENT-`), remisiones (`REM-`) y liquidaciones (`LIQ-`).
 * @satisfies RF-08, RF-16, RF-28, RF-29, RF-30
 */
import type { PaymentMethodCode } from '../domain';
import { formatMxnCents } from './money';
import {
  PDF_STUDIO_HEADER,
  PDF_SUBTITLE_FONT_SIZE,
  PDF_TITLE_FONT_SIZE,
  type PdfTextLine,
  buildSimplePdf,
} from './pdfPrimitives';

/** Etiquetas legibles en español para métodos de pago en PDFs de venta y terceros. */
export const PDF_PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethodCode, string>> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  terminal: 'Terminal (Tarjeta)',
};

/**
 * Convierte una marca ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SS.sssZ`) a lectura clara (`DD/MM/YYYY HH:MM UTC`).
 *
 * @param iso - Timestamp almacenado en SQLite.
 * @returns Fecha y hora legible para el comprobante PDF.
 * @satisfies RF-08, RF-16, RF-28
 */
export function formatPdfUtcTimestamp(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  const date = new Date(parsed);
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = date.getUTCFullYear();
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes} UTC`;
}

/**
 * Construye el encabezado estándar compartido por comprobantes de venta, entradas y terceros.
 *
 * @param title - Título del documento (ej. `"Ticket de Venta"`, `"Nota de Entrada"`).
 * @param folio - Folio monotónico (`LP-...`, `ENT-...`, `REM-...`, `LIQ-...`).
 * @param dateIso - Marca temporal ISO-8601 UTC del comprobante.
 * @param metadataLines - Renglones contextuales opcionales (cliente, aliado, origen).
 * @returns Lista de líneas PDF con jerarquía tipográfica consistente.
 * @satisfies RF-16, RF-28, RF-29, RF-30
 */
export function buildDocumentHeaderLines(
  title: string,
  folio: string,
  dateIso: string,
  metadataLines: readonly string[] = [],
): readonly PdfTextLine[] {
  const lines: PdfTextLine[] = [
    { text: PDF_STUDIO_HEADER, bold: true, size: PDF_TITLE_FONT_SIZE },
    { text: title, bold: true, size: PDF_SUBTITLE_FONT_SIZE, spaceBefore: 4 },
    { text: `Folio: ${folio}   ·   Fecha: ${formatPdfUtcTimestamp(dateIso)}`, spaceBefore: 4 },
  ];
  for (const meta of metadataLines) {
    lines.push({ text: meta });
  }
  lines.push({
    text: '--------------------------------------------------------------------------',
    spaceBefore: 4,
  });
  return lines;
}

/**
 * Formatea un renglón de artículo con cantidad, nombre, etiqueta de variante, unitario y subtotal.
 *
 * @param quantity - Cantidad entera vendida o movida.
 * @param productName - Nombre congelado del producto padre.
 * @param variantLabel - Etiqueta de variante (`''` si es simple o `'Estándar'`).
 * @param unitPriceCents - Precio unitario en centavos MXN.
 * @param extraInfo - Dato adicional opcional (ej. SKU).
 * @returns Líneas listas para renderizar en PDF.
 * @satisfies RF-16, RF-28, RF-29, RF-30
 */
export function buildPricedItemPdfLines(
  quantity: number,
  productName: string,
  variantLabel: string,
  unitPriceCents: number,
  extraInfo?: string,
): readonly PdfTextLine[] {
  const labelSuffix = variantLabel.trim().length > 0 ? ` [${variantLabel.trim()}]` : '';
  const skuSuffix = extraInfo && extraInfo.trim().length > 0 ? ` (${extraInfo.trim()})` : '';
  const lineTotalCents = unitPriceCents * quantity;
  return [
    {
      text: `${quantity} x ${productName}${labelSuffix}${skuSuffix}`,
      bold: true,
      spaceBefore: 4,
    },
    {
      text: `   Unitario: ${formatMxnCents(unitPriceCents)}   |   Importe: ${formatMxnCents(lineTotalCents)}`,
    },
  ];
}

/**
 * Ensambla un comprobante completo combinando encabezado estándar, renglones y resumen final.
 *
 * @param params - Parámetros estructurados del comprobante a construir.
 * @returns Bytes binarios del documento `%PDF-1.4`.
 * @satisfies RF-16, RF-28, RF-29, RF-30
 */
export function buildStandardDocumentPdf(params: {
  readonly documentTitle: string;
  readonly headerTitle: string;
  readonly folio: string;
  readonly dateIso: string;
  readonly metadataLines?: readonly string[];
  readonly itemLines: readonly PdfTextLine[];
  readonly summaryLines: readonly PdfTextLine[];
}): Uint8Array {
  return buildSimplePdf({
    documentTitle: params.documentTitle,
    lines: [
      ...buildDocumentHeaderLines(
        params.headerTitle,
        params.folio,
        params.dateIso,
        params.metadataLines,
      ),
      ...params.itemLines,
      ...params.summaryLines,
    ],
  });
}
