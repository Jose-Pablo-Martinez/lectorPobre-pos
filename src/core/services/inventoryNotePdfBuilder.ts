/**
 * @file inventoryNotePdfBuilder.ts
 * @description Generador puro de documentos PDF sencillos para Notas de Entrada (`ENT-`),
 * Remisiones/Devoluciones/Compra en Firme (`REM-`) y Liquidaciones de Consignación (`LIQ-`),
 * reutilizando primitivas de `pdfPrimitives.ts` y `pdfDocumentLayout.ts` (`< 1 %` CPD).
 * @satisfies RF-28, RF-29, RF-30
 */
import { AppError } from '../domain';
import type {
  InventoryNote,
  InventoryNoteItem,
  InventoryNoteType,
  PartnerLocation,
  PartnerSettlement,
  PartnerSettlementItem,
} from '../domain';
import { formatMxnCents } from './money';
import {
  PDF_PAYMENT_METHOD_LABELS,
  buildPricedItemPdfLines,
  buildStandardDocumentPdf,
  formatPdfUtcTimestamp,
} from './pdfDocumentLayout';
import type { PdfTextLine } from './pdfPrimitives';

const NOTE_TYPE_TITLES: Readonly<Record<InventoryNoteType, string>> = {
  entry: 'Nota de Entrada de Mercancía',
  partner_consignment_out: 'Nota de Remisión — Consignación',
  partner_consignment_return: 'Nota de Devolución desde Consignación',
  partner_wholesale_out: 'Nota de Venta — Compra en Firme',
};

const WHOLESALE_STATUS_LABELS: Readonly<Record<InventoryNote['paymentStatus'], string>> = {
  not_applicable: 'No aplica',
  pending: 'Pendiente de cobro',
  paid: 'Pagada',
};

/** Proyección completa de una nota cronológica de entrada o movimiento con aliado. */
export interface InventoryNotePdfDetail {
  readonly note: InventoryNote;
  readonly partner?: Pick<PartnerLocation, 'name' | 'businessModel'> | null;
  readonly items: readonly InventoryNoteItem[];
}

/** Proyección completa de una liquidación de consignación con detalle vendido. */
export interface PartnerSettlementPdfDetail {
  readonly settlement: PartnerSettlement;
  readonly partner: Pick<PartnerLocation, 'name'>;
  readonly items: readonly PartnerSettlementItem[];
}

function buildNoteMetadataLines(detail: InventoryNotePdfDetail): readonly string[] {
  const { note, partner } = detail;
  const meta: string[] = [
    `Origen: ${note.source === 'csv_delta' ? 'Importación CSV delta' : 'Captura manual'}`,
  ];
  if (partner) {
    meta.push(`Aliado comercial: ${partner.name}`);
  }
  if (note.noteType === 'partner_wholesale_out') {
    const statusLabel = WHOLESALE_STATUS_LABELS[note.paymentStatus];
    const methodSuffix = note.paymentMethodCode
      ? ` (${PDF_PAYMENT_METHOD_LABELS[note.paymentMethodCode]})`
      : '';
    meta.push(`Estado de cobro: ${statusLabel}${methodSuffix}`);
  }
  if (note.notes) {
    meta.push(`Notas: ${note.notes}`);
  }
  return meta;
}

/**
 * Genera el PDF sencillo de una Nota de Entrada (`ENT-`) o movimiento con tercero (`REM-`) (`RF-28`, `RF-29`).
 *
 * @param detail - Nota cronológica, aliado opcional y renglones congelados.
 * @returns Bytes binarios del documento `%PDF-1.4`.
 * @throws {AppError} `EMPTY_INVENTORY_NOTE` si no contiene renglones activos.
 * @satisfies RF-28, RF-29
 */
export function buildInventoryNotePdf(detail: InventoryNotePdfDetail): Uint8Array {
  if (detail.items.length === 0) {
    throw new AppError(
      'EMPTY_INVENTORY_NOTE',
      'No se puede generar un PDF para una nota de inventario sin artículos.',
    );
  }

  let totalUnits = 0;
  let totalValueCents = 0;
  const itemLines = detail.items.flatMap((item) => {
    totalUnits += item.quantity;
    totalValueCents += item.quantity * item.unitPriceCentsSnapshot;
    return buildPricedItemPdfLines(
      item.quantity,
      item.productNameSnapshot,
      item.variantLabelSnapshot,
      item.unitPriceCentsSnapshot,
      item.skuSnapshot ?? undefined,
    );
  });

  const summaryLines: PdfTextLine[] = [
    {
      text: '--------------------------------------------------------------------------',
      spaceBefore: 6,
    },
    { text: `Total de piezas: ${totalUnits}`, bold: true, spaceBefore: 2 },
    { text: `Valor comercial ref.: ${formatMxnCents(totalValueCents)}`, bold: true, size: 11 },
  ];

  return buildStandardDocumentPdf({
    documentTitle: `Nota ${detail.note.folio}`,
    headerTitle: NOTE_TYPE_TITLES[detail.note.noteType],
    folio: detail.note.folio,
    dateIso: detail.note.createdAt,
    metadataLines: buildNoteMetadataLines(detail),
    itemLines,
    summaryLines,
  });
}

function buildSettlementMetadata(detail: PartnerSettlementPdfDetail): readonly string[] {
  const { settlement, partner } = detail;
  const meta: string[] = [
    `Aliado comercial: ${partner.name}`,
    `Método de cobro: ${PDF_PAYMENT_METHOD_LABELS[settlement.paymentMethodCode]}`,
  ];
  if (settlement.periodStartAt || settlement.periodEndAt) {
    const from = settlement.periodStartAt
      ? formatPdfUtcTimestamp(settlement.periodStartAt)
      : 'Inicio';
    const to = settlement.periodEndAt ? formatPdfUtcTimestamp(settlement.periodEndAt) : 'Cierre';
    meta.push(`Periodo liquidado: ${from} - ${to}`);
  }
  if (settlement.notes) {
    meta.push(`Notas: ${settlement.notes}`);
  }
  return meta;
}

/**
 * Genera el Comprobante de Liquidación de Consignación (`LIQ-`) en PDF sencillo (`RF-30`).
 *
 * @param detail - Liquidación inmutable, aliado comercial y detalle de piezas vendidas.
 * @returns Bytes binarios del documento `%PDF-1.4`.
 * @throws {AppError} `EMPTY_INVENTORY_NOTE` si no contiene piezas vendidas.
 * @satisfies RF-30
 */
export function buildPartnerSettlementPdf(detail: PartnerSettlementPdfDetail): Uint8Array {
  if (detail.items.length === 0) {
    throw new AppError(
      'EMPTY_INVENTORY_NOTE',
      'No se puede generar comprobante PDF de una liquidación sin piezas vendidas.',
    );
  }

  const { settlement } = detail;
  const commissionPct = (settlement.appliedPartnerCommissionBps / 100).toFixed(2);
  const itemLines = detail.items.flatMap((item) =>
    buildPricedItemPdfLines(
      item.quantitySold,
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
    {
      text: `Venta bruta reportada: ${formatMxnCents(settlement.grossSalesCents)}`,
      spaceBefore: 2,
    },
    {
      text: `Comisión aliado (${commissionPct} %): -${formatMxnCents(settlement.partnerCommissionCents)}`,
    },
    {
      text: `Pago neto recibido: ${formatMxnCents(settlement.netPayoutCents)}`,
      bold: true,
      size: 12,
      spaceBefore: 4,
    },
    { text: `Costo de producción: ${formatMxnCents(settlement.totalProductionCostCents)}` },
    { text: `Ganancia neta real: ${formatMxnCents(settlement.netProfitCents)}`, bold: true },
  ];

  return buildStandardDocumentPdf({
    documentTitle: `Liquidación ${settlement.folio}`,
    headerTitle: 'Comprobante de Liquidación — Consignación',
    folio: settlement.folio,
    dateIso: settlement.settledAt,
    metadataLines: buildSettlementMetadata(detail),
    itemLines,
    summaryLines,
  });
}
