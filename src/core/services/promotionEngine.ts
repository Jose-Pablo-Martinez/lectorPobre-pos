/**
 * @file promotionEngine.ts
 * @description Orquestador puro de promociones automáticas en borradores y cálculo de
 * descuentos manuales de la casa / cortesías (`RF-32`..`RF-34`).
 * @satisfies RF-32, RF-33, RF-34, RNF-06
 */
import { AppError } from '../domain';
import type {
  EvaluatedPromoDiscount,
  ManualDiscountInput,
  PromotionWithTargets,
  TicketDiscount,
} from '../domain';
import { assertBpsRange, assertNonNegativeInt, assertPositiveInt, roundBpsCents } from './money';
import {
  type PromoCartLine,
  computeRawPromoDiscount,
  mapPromoToDiscountKind,
} from './promotionEvaluators';
import { isPromotionActiveAt } from './promotionValidator';

export { isPromotionActiveAt };
export { validatePromotionRule } from './promotionValidator';
export type { PromoCartLine };

/** Entrada completa del evaluador determinista de promociones automáticas. */
export interface EvaluatePromotionsInput {
  readonly lines: readonly PromoCartLine[];
  readonly promotions: readonly PromotionWithTargets[];
  readonly nowIso: string;
  readonly existingManualDiscountCents?: number;
}

function computeCartSubtotalCents(lines: readonly PromoCartLine[]): number {
  let subtotalCents = 0;
  for (const line of lines) {
    assertNonNegativeInt(line.unitPriceCents, 'El precio unitario');
    assertPositiveInt(line.quantity, 'La cantidad del artículo');
    subtotalCents += line.unitPriceCents * line.quantity;
  }
  return subtotalCents;
}

function selectActiveAutoPromotions(
  promotions: readonly PromotionWithTargets[],
  nowIso: string,
): readonly PromotionWithTargets[] {
  return promotions
    .filter((promo) => promo.isAutoApply && isPromotionActiveAt(promo, nowIso))
    .toSorted((left, right) => left.priority - right.priority || left.id.localeCompare(right.id));
}

function canConsiderAutoPromo(
  promo: PromotionWithTargets,
  appliedCount: number,
  cartSubtotalCents: number,
): boolean {
  if (!promo.isStackable && appliedCount > 0) {
    return false;
  }
  return cartSubtotalCents >= promo.minSubtotalCents;
}

function buildEvaluatedDiscount(
  promo: PromotionWithTargets,
  appliedAmountCents: number,
): EvaluatedPromoDiscount {
  return {
    promotionId: promo.id,
    sourceType: 'auto_promo',
    discountKind: mapPromoToDiscountKind(promo.promoType),
    labelSnapshot: promo.name,
    discountBps: promo.promoType === 'percent_off' ? promo.discountBps : null,
    appliedAmountCents,
    ticketItemId: null,
  };
}

/**
 * Evalúa deterministamente las promociones automáticas activas sobre el carrito actual
 * respetando prioridad ascendente, exclusividad (`isStackable`) y tope de subtotal (`RF-33`).
 *
 * @param input - Líneas del borrador, catálogo de promos, reloj UTC y descuentos manuales previos.
 * @returns Lista ordenada de descuentos automáticos listos para guardar en `ticket_discounts`.
 * @throws {AppError} `INVALID_AMOUNT` si los montos del carrito son inválidos.
 * @satisfies RF-33, RF-34, RNF-06
 */
export function evaluateAutoPromotions(
  input: EvaluatePromotionsInput,
): readonly EvaluatedPromoDiscount[] {
  const manualDiscountCents = input.existingManualDiscountCents ?? 0;
  assertNonNegativeInt(manualDiscountCents, 'El descuento manual acumulado');
  if (input.lines.length === 0) {
    return [];
  }

  const cartSubtotalCents = computeCartSubtotalCents(input.lines);
  let remainingSubtotalCents = Math.max(0, cartSubtotalCents - manualDiscountCents);
  if (remainingSubtotalCents === 0) {
    return [];
  }

  const orderedPromos = selectActiveAutoPromotions(input.promotions, input.nowIso);
  const applied: EvaluatedPromoDiscount[] = [];

  for (const promo of orderedPromos) {
    if (!canConsiderAutoPromo(promo, applied.length, cartSubtotalCents)) {
      continue;
    }
    const rawDiscountCents = computeRawPromoDiscount(promo, input.lines);
    const appliedAmountCents = Math.min(rawDiscountCents, remainingSubtotalCents);
    if (appliedAmountCents <= 0) {
      continue;
    }

    applied.push(buildEvaluatedDiscount(promo, appliedAmountCents));
    remainingSubtotalCents -= appliedAmountCents;
    if (!promo.isStackable || remainingSubtotalCents === 0) {
      break;
    }
  }

  return applied;
}

/**
 * Calcula el monto de descuento manual de la casa o cortesía 100 % validando límites (`RF-33`).
 *
 * @param input - Modalidad (`fixed_cents`, `percent_bps` o `courtesy`), valor y base imponible.
 * @returns Descuento calculado en centavos enteros MXN.
 * @throws {AppError} `INVALID_AMOUNT` si el valor excede la base o es inválido.
 * @satisfies RF-33, RNF-06
 */
export function calculateManualDiscountCents(input: ManualDiscountInput): number {
  assertNonNegativeInt(input.baseAmountCents, 'El monto base del descuento');
  if (input.mode === 'courtesy') {
    return input.baseAmountCents;
  }
  if (input.mode === 'percent_bps') {
    assertBpsRange(input.value, 'El porcentaje de descuento');
    if (input.value === 0) {
      throw new AppError('INVALID_AMOUNT', 'El porcentaje de descuento debe ser mayor a 0.');
    }
    return roundBpsCents(input.baseAmountCents, input.value);
  }
  assertPositiveInt(input.value, 'El monto fijo de descuento');
  if (input.value > input.baseAmountCents) {
    throw new AppError(
      'INVALID_AMOUNT',
      'El descuento fijo no puede superar el subtotal aplicable.',
    );
  }
  return input.value;
}

/**
 * Verifica antes de confirmar que los descuentos aplicados no superen el subtotal del ticket (`RF-12`, `RF-33`).
 *
 * @param subtotalCents - Subtotal bruto del ticket en centavos.
 * @param discounts - Lista de descuentos registrados en `ticket_discounts`.
 * @returns Suma total de descuentos aplicados en centavos.
 * @throws {AppError} `INVALID_AMOUNT` si algún descuento es negativo o la suma excede `subtotalCents`.
 * @satisfies RF-12, RF-33, RNF-06
 */
export function assertDiscountsWithinSubtotal(
  subtotalCents: number,
  discounts: readonly Pick<TicketDiscount, 'appliedAmountCents'>[],
): number {
  assertNonNegativeInt(subtotalCents, 'El subtotal del ticket');
  let totalDiscountCents = 0;
  for (const discount of discounts) {
    assertNonNegativeInt(discount.appliedAmountCents, 'El monto del descuento');
    totalDiscountCents += discount.appliedAmountCents;
  }
  if (totalDiscountCents > subtotalCents) {
    throw new AppError(
      'INVALID_AMOUNT',
      'La suma de promociones y descuentos supera el subtotal del ticket.',
    );
  }
  return totalDiscountCents;
}
