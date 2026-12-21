/**
 * @file ticketPromoHelpers.ts
 * @description Helpers puros para preparar líneas promocionables del carrito, construir cargas
 * de descuentos manuales/cortesías/promociones manuales y nombrar comprobantes PDF (`RF-16`, `RF-33`).
 * @satisfies RF-16, RF-32, RF-33, RF-34, RNF-06
 */
import { AppError } from '@/core/domain';
import type { PromotionWithTargets, TicketDiscount, TicketItem } from '@/core/domain';
import { calculateManualDiscountCents } from '@/core/services/promotionEngine';
import {
  type PromoCartLine,
  computeRawPromoDiscount,
  mapPromoToDiscountKind,
} from '@/core/services/promotionEvaluators';
import type { AddTicketDiscountInput } from '@/database/repositories/ticketRepository';
import { formatBpsPercent, formatMoney } from '@/shared/utils/formatMoney';
import type { CatalogVariantSnapshot } from '../store/catalogStore';

/** Entrada de descuento de la casa capturada desde el panel táctil en caja. */
export interface HouseDiscountRequest {
  readonly ticketId: string;
  readonly mode: 'fixed_cents' | 'percent_bps';
  readonly value: number;
  readonly baseAmountCents: number;
  readonly ticketItemId?: string | null;
  readonly reason?: string | null;
}

/**
 * Enriquecer los renglones de un borrador con categoría/subcategorías del catálogo activo
 * para alimentar el motor puro de promociones (`promotionEngine.ts`).
 *
 * @param items - Renglones actuales del borrador.
 * @param lookup - Buscador en memoria de variante/producto en `catalogStore`.
 * @returns Líneas normalizadas compatibles con `PromoCartLine`.
 * @satisfies RF-33
 */
export function buildPromoCartLines(
  items: readonly TicketItem[],
  lookup: (variantId: string) => CatalogVariantSnapshot | null,
): readonly PromoCartLine[] {
  const lines: PromoCartLine[] = [];
  for (const item of items) {
    const snapshot = lookup(item.variantId);
    if (!snapshot) {
      continue;
    }
    lines.push({
      ticketItemId: item.id,
      variantId: item.variantId,
      productId: snapshot.product.id,
      categoryId: snapshot.product.categoryId,
      subcategoryIds: snapshot.product.subcategoryIds,
      unitPriceCents: item.unitPriceCentsSnapshot,
      quantity: item.quantity,
    });
  }
  return lines;
}

/**
 * Suma únicamente los descuentos aplicados de forma manual (`manual_promo`, `house_discount`, `courtesy`).
 *
 * @param discounts - Lista completa de descuentos persistidos en el ticket.
 * @returns Importe acumulado en centavos enteros MXN.
 * @satisfies RF-33, RF-34
 */
export function computeManualDiscountsCents(discounts: readonly TicketDiscount[]): number {
  return discounts
    .filter((discount) => discount.sourceType !== 'auto_promo')
    .reduce((sum, discount) => sum + discount.appliedAmountCents, 0);
}

/**
 * Construye el payload validado para aplicar un descuento de la casa (`%` o `$ MXN`).
 *
 * @param input - Modalidad, valor y base imponible del descuento.
 * @returns Objeto listo para `ticketRepository.addManualDiscount`.
 * @throws {AppError} `INVALID_AMOUNT` si el valor es inválido o excede la base.
 * @satisfies RF-33, RNF-06
 */
export function buildHouseDiscountPayload(input: HouseDiscountRequest): AddTicketDiscountInput {
  const appliedAmountCents = calculateManualDiscountCents({
    mode: input.mode,
    value: input.value,
    baseAmountCents: input.baseAmountCents,
    reason: input.reason,
  });
  const labelSnapshot =
    input.mode === 'percent_bps'
      ? `Descuento ${formatBpsPercent(input.value)}`
      : `Descuento ${formatMoney(input.value)}`;
  const cleanReason = input.reason?.trim() ?? '';

  return {
    ticketId: input.ticketId,
    ticketItemId: input.ticketItemId ?? null,
    promotionId: null,
    sourceType: 'house_discount',
    discountKind: input.mode,
    labelSnapshot,
    discountBps: input.mode === 'percent_bps' ? input.value : null,
    appliedAmountCents,
    reason: cleanReason.length > 0 ? cleanReason : null,
  };
}

/**
 * Construye el payload de cortesía 100 % cubriendo exactamente el saldo remanente del borrador.
 *
 * @param ticketId - Identificador del ticket borrador.
 * @param remainingCents - Saldo actual por cubrir en centavos MXN.
 * @param reason - Motivo opcional capturado por el operador.
 * @returns Objeto listo para `ticketRepository.addManualDiscount`.
 * @throws {AppError} `INVALID_AMOUNT` si el saldo ya es `$0.00`.
 * @satisfies RF-33, RNF-06
 */
export function buildCourtesyDiscountPayload(
  ticketId: string,
  remainingCents: number,
  reason?: string | null,
): AddTicketDiscountInput {
  if (remainingCents <= 0) {
    throw new AppError('INVALID_AMOUNT', 'El ticket ya no tiene saldo pendiente por descontar');
  }
  const cleanReason = reason?.trim() ?? '';
  return {
    ticketId,
    ticketItemId: null,
    promotionId: null,
    sourceType: 'courtesy',
    discountKind: 'percent_bps',
    labelSnapshot: 'Cortesía 100 %',
    discountBps: 10_000,
    appliedAmountCents: remainingCents,
    reason: cleanReason.length > 0 ? cleanReason : null,
  };
}

/**
 * Evalúa y construye el payload de una promoción manual seleccionada en caja.
 *
 * @param ticketId - Identificador del ticket borrador.
 * @param promo - Regla promocional manual (`isAutoApply === false`).
 * @param lines - Líneas enriquecidas del carrito actual.
 * @param remainingCents - Subtotal remanente antes de aplicar la promoción.
 * @returns Objeto listo para `ticketRepository.addManualDiscount`.
 * @throws {AppError} `INVALID_AMOUNT` si la promoción no aplica a las piezas del ticket.
 * @satisfies RF-32, RF-33, RF-34
 */
export function buildManualPromotionPayload(
  ticketId: string,
  promo: PromotionWithTargets,
  lines: readonly PromoCartLine[],
  remainingCents: number,
): AddTicketDiscountInput {
  const rawCents = computeRawPromoDiscount(promo, lines);
  const appliedAmountCents = Math.min(rawCents, remainingCents);
  if (appliedAmountCents <= 0) {
    throw new AppError('INVALID_AMOUNT', 'La promoción no aplica a los artículos actuales');
  }
  return {
    ticketId,
    ticketItemId: null,
    promotionId: promo.id,
    sourceType: 'manual_promo',
    discountKind: mapPromoToDiscountKind(promo.promoType),
    labelSnapshot: promo.name,
    discountBps: promo.promoType === 'percent_off' ? promo.discountBps : null,
    appliedAmountCents,
    reason: null,
  };
}

/**
 * Genera el nombre canónico en minúsculas del comprobante PDF de un ticket (`RF-16`).
 *
 * @param folio - Folio monotónico del ticket (ej. `LP-20261221-0001`).
 * @returns Nombre de archivo seguro con extensión `.pdf`.
 * @satisfies RF-16
 */
export function buildTicketPdfFilename(folio: string): string {
  return `ticket-${folio.trim().toLowerCase()}.pdf`;
}
