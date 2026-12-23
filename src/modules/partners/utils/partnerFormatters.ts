/**
 * @file partnerFormatters.ts
 * @description Etiquetas en español, opciones táctiles, conversión de porcentajes a basis points
 * (`bps`), parseo opcional de precio mayoreo MXN y nombres PDF seguros para el módulo de Aliados.
 * @satisfies RF-29, RF-30, RF-31, RNF-06
 */
import type {
  InventoryNoteType,
  PartnerBusinessModel,
  PaymentMethodCode,
  WholesalePaymentStatus,
} from '@/core/domain';
import type { TouchSelectOption } from '@/shared/components/TouchSelect.vue';
import { buildSafeDocumentFilename } from '@/shared/utils/formatDate';

const BPS_PER_PERCENT = 100;
const MAX_COMMISSION_BPS = 10_000;
const MAX_WHOLESALE_PRICE_CENTS = 99_999_900;
const PERCENT_REGEX = /^\d{1,3}(?:\.\d{1,2})?$/;
const DECIMAL_MXN_REGEX = /^\d{1,7}(?:\.\d{1,2})?$/;

/** Tipo de filtro unificado para el reporte cronológico independiente (`RF-31`). */
export type ChronologicalDocTypeFilter = 'all' | InventoryNoteType | 'settlement';

/** Etiquetas cortas de modelo comercial para tarjetas, filtros y encabezados. */
export const PARTNER_MODEL_LABELS: Readonly<Record<PartnerBusinessModel, string>> = {
  consignment: 'Consignación',
  wholesale: 'Confirmar compra',
  both: 'Ambos modelos',
};

/** Opciones táctiles del selector de modelo comercial en `PartnerFormSheet`. */
export const PARTNER_MODEL_OPTIONS: readonly TouchSelectOption[] = [
  { value: 'consignment', label: 'Consignación' },
  { value: 'wholesale', label: 'Confirmar compra' },
  { value: 'both', label: 'Consignación y confirmar compra' },
];

/** Etiquetas descriptivas de los 4 tipos de nota cronológica (`inventory_notes`). */
export const PARTNER_NOTE_TYPE_LABELS: Readonly<Record<InventoryNoteType, string>> = {
  entry: 'Entrada de mercancía',
  partner_consignment_out: 'Salida a consignación',
  partner_consignment_return: 'Devolución de consignación',
  partner_wholesale_out: 'Confirmar compra',
};

/** Opciones del filtro de tipo documental en `PartnersChronologicalReport`. */
export const CHRONOLOGICAL_TYPE_FILTER_OPTIONS: readonly TouchSelectOption[] = [
  { value: 'all', label: 'Todos los documentos' },
  { value: 'entry', label: 'Entradas de mercancía' },
  { value: 'partner_consignment_out', label: 'Salidas a consignación' },
  { value: 'partner_consignment_return', label: 'Devoluciones de consignación' },
  { value: 'partner_wholesale_out', label: 'Confirmar compra' },
  { value: 'settlement', label: 'Liquidaciones (LIQ-)' },
];

/** Etiquetas del estado de cobro en compras en firme. */
export const WHOLESALE_PAYMENT_STATUS_LABELS: Readonly<Record<WholesalePaymentStatus, string>> = {
  not_applicable: 'No aplica',
  pending: 'Pendiente de cobro',
  paid: 'Pagada',
};

/** Etiquetas de métodos de cobro contables para liquidaciones y compras en firme. */
export const PARTNER_PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethodCode, string>> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  terminal: 'Terminal',
};

/** Opciones táctiles de método de cobro (`cash`, `transfer`, `terminal`). */
export const PARTNER_PAYMENT_METHOD_OPTIONS: readonly TouchSelectOption[] = [
  { value: 'transfer', label: 'Transferencia' },
  { value: 'cash', label: 'Efectivo' },
  { value: 'terminal', label: 'Terminal' },
];

/** Indica si el aliado admite remisiones, devoluciones y liquidaciones en consignación. */
export function canPartnerUseConsignment(model: PartnerBusinessModel): boolean {
  return model === 'consignment' || model === 'both';
}

/** Indica si el aliado admite envíos y cobros de compra en firme. */
export function canPartnerUseWholesale(model: PartnerBusinessModel): boolean {
  return model === 'wholesale' || model === 'both';
}

/** Convierte basis points enteros a cadena editable sin `%` (`2000` → `'20'`, `2550` → `'25.5'`). */
export function formatBpsForPercentInput(bps: number): string {
  if (!Number.isSafeInteger(bps) || bps < 0) {
    return '0';
  }
  const whole = Math.floor(bps / BPS_PER_PERCENT);
  const remainder = bps % BPS_PER_PERCENT;
  if (remainder === 0) {
    return String(whole);
  }
  const decimals = String(remainder).padStart(2, '0').replace(/0$/, '');
  return `${whole}.${decimals}`;
}

/**
 * Convierte un porcentaje textual (`"20"` o `"25.50"`) a basis points enteros (`0..10000`).
 *
 * @param raw - Porcentaje capturado por el operador.
 * @returns Entero en basis points o `null` si el formato es inválido o supera `100 %`.
 */
export function parsePercentToBps(raw: string): number | null {
  const clean = raw.trim();
  if (!PERCENT_REGEX.test(clean)) {
    return null;
  }
  const [wholePart = '0', fracPart = ''] = clean.split('.');
  const bps = Number(wholePart) * BPS_PER_PERCENT + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > MAX_COMMISSION_BPS) {
    return null;
  }
  return bps;
}

/**
 * Parsea un precio unitario especial opcional en MXN para compras en firme (`""` → `undefined`).
 *
 * @param raw - Precio unitario opcional capturado en el formulario.
 * @returns `{ ok: true, value }` en centavos enteros o `{ ok: false }` si es inválido.
 */
export function parseOptionalWholesalePriceCents(
  raw: string,
): { readonly ok: true; readonly value: number | undefined } | { readonly ok: false } {
  const clean = raw.trim().replaceAll(',', '');
  if (clean.length === 0) {
    return { ok: true, value: undefined };
  }
  if (!DECIMAL_MXN_REGEX.test(clean)) {
    return { ok: false };
  }
  const [wholePart = '0', fracPart = ''] = clean.split('.');
  const cents = Number(wholePart) * BPS_PER_PERCENT + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 0 || cents > MAX_WHOLESALE_PRICE_CENTS) {
    return { ok: false };
  }
  return { ok: true, value: cents };
}

/** Genera nombre de archivo PDF seguro para remisiones y devoluciones (`REM-...`). */
export function buildRemissionPdfFilename(folio: string): string {
  return buildSafeDocumentFilename('remision', folio, 'nota');
}

/** Genera nombre de archivo PDF seguro para comprobantes de liquidación (`LIQ-...`). */
export function buildSettlementPdfFilename(folio: string): string {
  return buildSafeDocumentFilename('liquidacion', folio, 'comprobante');
}
