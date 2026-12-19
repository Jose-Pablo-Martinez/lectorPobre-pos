/**
 * @file promotionValidator.ts
 * @description Validación estructural de reglas promocionales en 3FN y evaluación de
 * vigencias temporales contra reloj UTC (`RF-32`, `RF-33`).
 * @satisfies RF-32, RF-33
 */
import { AppError } from '../domain';
import type { PromoTargetType, PromoType, Promotion, PromotionTarget } from '../domain';
import { MAX_BPS } from './money';

function isValidPositiveInt(value: number | null): boolean {
  return value !== null && Number.isSafeInteger(value) && value > 0;
}

function isValidNonNegativeInt(value: number | null): boolean {
  return value !== null && Number.isSafeInteger(value) && value >= 0;
}

function isValidPositiveBps(value: number | null): boolean {
  return value !== null && Number.isSafeInteger(value) && value >= 1 && value <= MAX_BPS;
}

function validateBundlePriceParams(promo: Promotion): void {
  if (!isValidPositiveInt(promo.minQty) || !isValidNonNegativeInt(promo.bundlePriceCents)) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'El paquete requiere cantidad mínima y precio de paquete.',
    );
  }
}

function validateBuyXGetYParams(promo: Promotion): void {
  const valid =
    isValidPositiveInt(promo.buyQty) &&
    isValidPositiveInt(promo.payQty) &&
    (promo.payQty as number) < (promo.buyQty as number);
  if (!valid) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'En compra X paga Y debe cumplirse 0 < pay_qty < buy_qty.',
    );
  }
}

function validatePercentOffParams(promo: Promotion): void {
  if (!isValidPositiveBps(promo.discountBps)) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      `El descuento porcentual requiere bps entre 1 y ${MAX_BPS}.`,
    );
  }
}

function validateFixedAmountParams(promo: Promotion): void {
  if (!isValidPositiveInt(promo.discountCents)) {
    throw new AppError('INVALID_PROMOTION_RULE', 'El descuento fijo requiere un monto positivo.');
  }
}

function validateComboParams(promo: Promotion): void {
  const hasComboBenefit =
    isValidNonNegativeInt(promo.bundlePriceCents) ||
    isValidPositiveInt(promo.discountCents) ||
    isValidPositiveBps(promo.discountBps);
  if (promo.scopeType !== 'combo' || !hasComboBenefit) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'Un combo requiere scope "combo" y precio o rebaja válida.',
    );
  }
}

const PROMO_PARAM_VALIDATORS: Readonly<Record<PromoType, (promo: Promotion) => void>> = {
  bundle_price: validateBundlePriceParams,
  buy_x_get_y: validateBuyXGetYParams,
  percent_off: validatePercentOffParams,
  fixed_amount_off: validateFixedAmountParams,
  combo: validateComboParams,
};

function validateTargetRow(target: PromotionTarget): void {
  if (!isValidPositiveInt(target.requiredQty)) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'La cantidad requerida del objetivo debe ser > 0.',
    );
  }
  const refs = [target.categoryId, target.subcategoryId, target.productId, target.variantId];
  const nonNullCount = refs.filter((ref) => ref !== null && ref.trim().length > 0).length;
  const targetFieldMap: Record<PromoTargetType, string | null> = {
    category: target.categoryId,
    subcategory: target.subcategoryId,
    product: target.productId,
    variant: target.variantId,
  };
  const expectedRef = targetFieldMap[target.targetType];
  if (nonNullCount !== 1 || expectedRef === null || expectedRef.trim().length === 0) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'Cada objetivo de promoción debe referenciar exactamente una entidad válida.',
    );
  }
}

function validatePromoDates(startsAt: string | null, endsAt: string | null): void {
  const startMs = startsAt !== null ? Date.parse(startsAt) : null;
  const endMs = endsAt !== null ? Date.parse(endsAt) : null;
  if ((startMs !== null && Number.isNaN(startMs)) || (endMs !== null && Number.isNaN(endMs))) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'Las fechas de vigencia de la promoción son inválidas.',
    );
  }
  if (startMs !== null && endMs !== null && endMs < startMs) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'La fecha de fin no puede ser anterior al inicio.',
    );
  }
}

/**
 * Valida la integridad estructural de una regla promocional y sus objetivos antes de persistirla (`RF-32`).
 *
 * @param promo - Regla promocional candidata.
 * @param targets - Objetivos asociados en `promotion_targets`.
 * @throws {AppError} `INVALID_PROMOTION_RULE` ante parámetros incoherentes o vigencia invertida.
 * @satisfies RF-32
 */
export function validatePromotionRule(promo: Promotion, targets: readonly PromotionTarget[]): void {
  if (promo.name.trim().length === 0) {
    throw new AppError('INVALID_PROMOTION_RULE', 'El nombre de la promoción es obligatorio.');
  }
  if (!isValidNonNegativeInt(promo.minSubtotalCents)) {
    throw new AppError('INVALID_PROMOTION_RULE', 'El subtotal mínimo de la promoción es inválido.');
  }
  validatePromoDates(promo.startsAt, promo.endsAt);
  PROMO_PARAM_VALIDATORS[promo.promoType](promo);

  if (promo.scopeType !== 'all' && targets.length === 0) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'Las promociones acotadas o combos requieren objetivos.',
    );
  }
  for (const target of targets) {
    validateTargetRow(target);
  }
}

/**
 * Determina si una promoción está activa y vigente en el instante `nowIso` (`IClock`).
 *
 * @param promo - Regla promocional.
 * @param nowIso - Fecha/hora UTC actual.
 * @returns `true` si `isActive` es verdadero y `nowIso` cae dentro de `[startsAt, endsAt]`.
 * @satisfies RF-32, RF-33
 */
export function isPromotionActiveAt(promo: Promotion, nowIso: string): boolean {
  if (!promo.isActive) {
    return false;
  }
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(nowMs)) {
    return false;
  }
  if (promo.startsAt !== null && nowMs < Date.parse(promo.startsAt)) {
    return false;
  }
  if (promo.endsAt !== null && nowMs > Date.parse(promo.endsAt)) {
    return false;
  }
  return true;
}
