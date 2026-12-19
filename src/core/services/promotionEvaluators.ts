/**
 * @file promotionEvaluators.ts
 * @description Evaluadores puros por modalidad promocional (`bundle_price`, `buy_x_get_y`,
 * `percent_off`, `fixed_amount_off` y `combo`) sin mutar colecciones de entrada (`RF-33`).
 * @satisfies RF-32, RF-33, RNF-06
 */
import type {
  DiscountKind,
  PromoTargetType,
  Promotion,
  PromotionTarget,
  PromotionWithTargets,
} from '../domain';
import { assertNonNegativeInt, assertPositiveInt, roundBpsCents } from './money';

const TARGET_SPECIFICITY: Readonly<Record<PromoTargetType, number>> = {
  variant: 0,
  product: 1,
  subcategory: 2,
  category: 3,
};

/** Línea normalizada de un borrador enriquecida con metadatos del catálogo para evaluar reglas. */
export interface PromoCartLine {
  readonly ticketItemId: string;
  readonly variantId: string;
  readonly productId: string;
  readonly categoryId: string;
  readonly subcategoryIds: readonly string[];
  readonly unitPriceCents: number;
  readonly quantity: number;
}

interface UnitSlot {
  readonly unitPriceCents: number;
  readonly line: PromoCartLine;
}

interface ComboPoolUnit extends UnitSlot {
  used: boolean;
  readonly slotIndex: number;
}

/**
 * Comprueba si una línea del carrito coincide con un objetivo explícito en `promotion_targets`.
 *
 * @param line - Línea enriquecida del ticket en borrador.
 * @param target - Objetivo de promoción en 3FN.
 * @returns `true` cuando la línea cumple la referencia del objetivo.
 * @satisfies RF-32, RF-33
 */
export function lineMatchesTarget(line: PromoCartLine, target: PromotionTarget): boolean {
  if (target.targetType === 'variant') {
    return line.variantId === target.variantId;
  }
  if (target.targetType === 'product') {
    return line.productId === target.productId;
  }
  if (target.targetType === 'subcategory') {
    return target.subcategoryId !== null && line.subcategoryIds.includes(target.subcategoryId);
  }
  return line.categoryId === target.categoryId;
}

/**
 * Filtra las líneas del carrito elegibles según el alcance de la promoción.
 *
 * @param promo - Regla promocional acompañada de sus objetivos.
 * @param lines - Líneas del carrito actual.
 * @returns Líneas que participan en el cálculo del descuento.
 * @satisfies RF-33
 */
export function filterEligibleLines(
  promo: PromotionWithTargets,
  lines: readonly PromoCartLine[],
): readonly PromoCartLine[] {
  if (promo.scopeType === 'all') {
    return lines;
  }
  return lines.filter((line) => promo.targets.some((target) => lineMatchesTarget(line, target)));
}

/**
 * Expande las líneas elegibles en unidades individuales ordenadas ascendentemente por precio.
 *
 * @param lines - Líneas elegibles para la promoción.
 * @returns Unidades ordenadas de menor a mayor `unitPriceCents`.
 * @satisfies RF-33, RNF-06
 */
export function expandSortedUnitSlots(lines: readonly PromoCartLine[]): readonly UnitSlot[] {
  const units: UnitSlot[] = [];
  for (const line of lines) {
    assertNonNegativeInt(line.unitPriceCents, 'El precio unitario de la línea');
    assertPositiveInt(line.quantity, 'La cantidad de la línea');
    for (let index = 0; index < line.quantity; index += 1) {
      units.push({ unitPriceCents: line.unitPriceCents, line });
    }
  }
  return units.toSorted((left, right) => left.unitPriceCents - right.unitPriceCents);
}

/**
 * Evalúa paquetes de precio fijo (`bundle_price`, ej. 3 stickers por $50) en múltiplos completos.
 *
 * @param promo - Regla `bundle_price`.
 * @param units - Unidades elegibles ordenadas por precio ascendente.
 * @returns Descuento calculado en centavos MXN (`>= 0`).
 * @satisfies RF-32, RF-33
 */
export function evaluateBundleDiscount(promo: Promotion, units: readonly UnitSlot[]): number {
  const minQty = promo.minQty ?? 0;
  const bundlePriceCents = promo.bundlePriceCents ?? 0;
  if (minQty <= 0 || units.length < minQty) {
    return 0;
  }
  const groups = Math.floor(units.length / minQty);
  const groupedCount = groups * minQty;
  let groupedOriginalCents = 0;
  for (let index = 0; index < groupedCount; index += 1) {
    groupedOriginalCents += units[index]?.unitPriceCents ?? 0;
  }
  return Math.max(0, groupedOriginalCents - groups * bundlePriceCents);
}

/**
 * Evalúa promociones `buy_x_get_y` (ej. 3x2 / 2x1) bonificando siempre las piezas más económicas.
 *
 * @param promo - Regla `buy_x_get_y`.
 * @param units - Unidades elegibles ordenadas por precio ascendente.
 * @returns Descuento calculado en centavos MXN (`>= 0`).
 * @satisfies RF-32, RF-33
 */
export function evaluateBuyXGetYDiscount(promo: Promotion, units: readonly UnitSlot[]): number {
  const buyQty = promo.buyQty ?? 0;
  const payQty = promo.payQty ?? 0;
  if (buyQty <= 0 || payQty >= buyQty || units.length < buyQty) {
    return 0;
  }
  const groups = Math.floor(units.length / buyQty);
  const freeUnitsCount = groups * (buyQty - payQty);
  let discountCents = 0;
  for (let index = 0; index < freeUnitsCount; index += 1) {
    discountCents += units[index]?.unitPriceCents ?? 0;
  }
  return discountCents;
}

function computeComboDiscountFromPool(promo: Promotion, poolOriginalCents: number): number {
  if (promo.bundlePriceCents !== null) {
    return Math.max(0, poolOriginalCents - promo.bundlePriceCents);
  }
  if (promo.discountCents !== null) {
    return Math.min(poolOriginalCents, promo.discountCents);
  }
  if (promo.discountBps !== null) {
    return roundBpsCents(poolOriginalCents, promo.discountBps);
  }
  return 0;
}

function tryPickTargetUnits(
  target: PromotionTarget,
  availableUnits: readonly ComboPoolUnit[],
  pickedIndices: number[],
): number {
  let remaining = target.requiredQty;
  let targetOriginalCents = 0;

  for (const unit of availableUnits) {
    const canPick =
      !unit.used && !pickedIndices.includes(unit.slotIndex) && lineMatchesTarget(unit.line, target);
    if (!canPick) {
      continue;
    }
    pickedIndices.push(unit.slotIndex);
    targetOriginalCents += unit.unitPriceCents;
    remaining -= 1;
    if (remaining === 0) {
      return targetOriginalCents;
    }
  }
  return -1;
}

function matchSingleComboRound(
  orderedTargets: readonly PromotionTarget[],
  availableUnits: readonly ComboPoolUnit[],
): number | null {
  const pickedIndices: number[] = [];
  let comboOriginalCents = 0;

  for (const target of orderedTargets) {
    const groupCents = tryPickTargetUnits(target, availableUnits, pickedIndices);
    if (groupCents < 0) {
      return null;
    }
    comboOriginalCents += groupCents;
  }
  for (const index of pickedIndices) {
    availableUnits[index]!.used = true;
  }
  return comboOriginalCents;
}

/**
 * Evalúa combos mixtos asignando cada pieza física a lo sumo una vez por combinación completa.
 *
 * @param promo - Regla `combo` con objetivos en `promotion_targets`.
 * @param lines - Líneas del carrito completo.
 * @returns Descuento acumulado de todas las combinaciones válidas encontradas.
 * @satisfies RF-32, RF-33
 */
export function evaluateComboDiscount(
  promo: PromotionWithTargets,
  lines: readonly PromoCartLine[],
): number {
  if (promo.targets.length === 0) {
    return 0;
  }
  // Ordena objetivos más específicos primero (variante -> producto -> subcategoría -> categoría).
  const orderedTargets = promo.targets.toSorted(
    (left, right) => TARGET_SPECIFICITY[left.targetType] - TARGET_SPECIFICITY[right.targetType],
  );
  const availableUnits: ComboPoolUnit[] = expandSortedUnitSlots(lines).map((slot, index) => ({
    ...slot,
    used: false,
    slotIndex: index,
  }));

  let totalDiscount = 0;
  let matchedOriginalCents = matchSingleComboRound(orderedTargets, availableUnits);
  while (matchedOriginalCents !== null) {
    totalDiscount += computeComboDiscountFromPool(promo, matchedOriginalCents);
    matchedOriginalCents = matchSingleComboRound(orderedTargets, availableUnits);
  }
  return totalDiscount;
}

/**
 * Calcula el descuento bruto de una promoción antes de acotarlo al subtotal remanente.
 *
 * @param promo - Promoción evaluada con sus objetivos.
 * @param lines - Líneas actuales del borrador.
 * @returns Descuento bruto en centavos MXN (`>= 0`).
 * @satisfies RF-33
 */
export function computeRawPromoDiscount(
  promo: PromotionWithTargets,
  lines: readonly PromoCartLine[],
): number {
  if (promo.promoType === 'combo') {
    return evaluateComboDiscount(promo, lines);
  }
  const eligibleLines = filterEligibleLines(promo, lines);
  if (eligibleLines.length === 0) {
    return 0;
  }
  const units = expandSortedUnitSlots(eligibleLines);
  const eligibleSubtotalCents = units.reduce((sum, unit) => sum + unit.unitPriceCents, 0);

  if (promo.promoType === 'bundle_price') {
    return evaluateBundleDiscount(promo, units);
  }
  if (promo.promoType === 'buy_x_get_y') {
    return evaluateBuyXGetYDiscount(promo, units);
  }
  if (promo.minQty !== null && units.length < promo.minQty) {
    return 0;
  }
  if (promo.promoType === 'percent_off' && promo.discountBps !== null) {
    return roundBpsCents(eligibleSubtotalCents, promo.discountBps);
  }
  if (promo.promoType === 'fixed_amount_off' && promo.discountCents !== null) {
    return Math.min(eligibleSubtotalCents, promo.discountCents);
  }
  return 0;
}

/**
 * Traduce el tipo de regla en `promotions` al campo `discount_kind` persistido en `ticket_discounts`.
 *
 * @param promoType - Tipo de mecánica de la promoción.
 * @returns Discriminador correspondiente en `ticket_discounts`.
 * @satisfies RF-34
 */
export function mapPromoToDiscountKind(promoType: Promotion['promoType']): DiscountKind {
  if (promoType === 'percent_off') {
    return 'percent_bps';
  }
  if (promoType === 'fixed_amount_off') {
    return 'fixed_cents';
  }
  return promoType;
}
