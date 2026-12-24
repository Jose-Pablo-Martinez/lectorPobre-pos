/**
 * @file ticketPdfBuilder.ts
 * @description Generador puro de comprobante digital PDF sencillo para tickets de venta
 * (folio, fecha/hora, variante congelada, descuentos/cortesías y pago único o mixto) (`RF-16`).
 * @satisfies RF-16, RF-34, RF-38
 */
import { AppError } from '../domain';
import type { TicketDetail } from '../domain';
import { formatMxnCents } from './money';
import {
  PDF_PAYMENT_METHOD_LABELS,
  buildPricedItemPdfLines,
  buildStandardDocumentPdf,
} from './pdfDocumentLayout';
import type { PdfTextLine } from './pdfPrimitives';

/** Leyenda legal mostrada al final de cada comprobante PDF de ticket (`RF-16`). */
export const TICKET_PDF_LEGAL_DISCLAIMER =
  'Este comprobante se emite únicamente como referencia y no constituye una factura electrónica (CFDI) conforme al Código Fiscal de la Federación.';

function buildTicketDiscountLines(detail: TicketDetail): readonly PdfTextLine[] {
  if (detail.discounts.length === 0) {
    return [];
  }
  const lines: PdfTextLine[] = [
    { text: 'Promociones y descuentos aplicados:', bold: true, spaceBefore: 6 },
  ];
  for (const discount of detail.discounts) {
    const reasonSuffix = discount.reason ? ` (${discount.reason})` : '';
    lines.push({
      text: `   - ${discount.labelSnapshot}${reasonSuffix}: -${formatMxnCents(discount.appliedAmountCents)}`,
    });
  }
  return lines;
}

function buildTicketPaymentLines(detail: TicketDetail): readonly PdfTextLine[] {
  if (detail.payments.length === 0) {
    return [{ text: 'Método de pago: Sin registro', spaceBefore: 4 }];
  }
  if (detail.payments.length === 1) {
    const leg = detail.payments[0]!;
    const methodName = PDF_PAYMENT_METHOD_LABELS[leg.paymentMethodCode];
    return [
      {
        text: `Método de pago: ${methodName} (${formatMxnCents(leg.amountCents)})`,
        spaceBefore: 4,
      },
    ];
  }
  const lines: PdfTextLine[] = [{ text: 'Pago Mixto:', bold: true, spaceBefore: 4 }];
  for (const leg of detail.payments) {
    const methodName = PDF_PAYMENT_METHOD_LABELS[leg.paymentMethodCode];
    lines.push({ text: `   - ${methodName}: ${formatMxnCents(leg.amountCents)}` });
  }
  return lines;
}

/**
 * Genera el comprobante PDF sencillo offline para un ticket de venta (`RF-16`).
 *
 * @param detail - Proyección completa del ticket (cabecera, renglones, descuentos, pagos y totales).
 * @returns Bytes binarios del documento `%PDF-1.4`.
 * @throws {AppError} `EMPTY_TICKET` si el ticket no contiene renglones activos.
 * @satisfies RF-16, RF-34, RF-38
 */
export function buildTicketPdf(detail: TicketDetail): Uint8Array {
  if (detail.items.length === 0) {
    throw new AppError('EMPTY_TICKET', 'No se puede generar un PDF para un ticket sin artículos.');
  }

  const metadata: string[] = [];
  if (detail.ticket.customerLabel) {
    metadata.push(`Cliente / Ref.: ${detail.ticket.customerLabel}`);
  }
  const timestamp = detail.ticket.confirmedAt ?? detail.ticket.createdAt;
  const itemLines = detail.items.flatMap((item) =>
    buildPricedItemPdfLines(
      item.quantity,
      item.productNameSnapshot,
      item.variantLabelSnapshot,
      item.unitPriceCentsSnapshot,
    ),
  );

  const summaryLines: PdfTextLine[] = [
    {
      text: '--------------------------------------------------------------------------',
      spaceBefore: 6,
    },
    { text: `Subtotal: ${formatMxnCents(detail.totals.subtotalCents)}`, spaceBefore: 2 },
    ...buildTicketDiscountLines(detail),
    {
      text: `TOTAL: ${formatMxnCents(detail.totals.grossTotalCents)}`,
      bold: true,
      size: 12,
      spaceBefore: 6,
    },
    ...buildTicketPaymentLines(detail),
    { text: TICKET_PDF_LEGAL_DISCLAIMER, size: 9, spaceBefore: 10 },
  ];

  return buildStandardDocumentPdf({
    documentTitle: `Ticket ${detail.ticket.folio}`,
    headerTitle: 'Ticket de Venta',
    folio: detail.ticket.folio,
    dateIso: timestamp,
    metadataLines: metadata,
    itemLines,
    summaryLines,
  });
}
