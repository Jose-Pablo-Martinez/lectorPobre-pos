/**
 * @file promotionValidator.ts
 * @description Validación estructural de reglas promocionales en 3FN, límites máximos de
 * longitud/magnitud y evaluación de vigencias temporales contra reloj UTC (`RF-32`, `RF-33`).
 * @satisfies RF-32, RF-33
 */
import { AppError } from '../domain';
import type {
  PromoScopeType,
  PromoTargetType,
  PromoType,
  Promotion,
  PromotionTarget,
} from '../domain';
import { MAX_BPS } from './money';

/** Longitud máxima permitida para `promotions.name`. */
export const MAX_PROMOTION_NAME_LENGTH = 60;

/** Longitud máxima permitida para `promotions.description`. */
export const MAX_PROMOTION_DESCRIPTION_LENGTH = 160;

/** Importe máximo permitido en centavos MXN (`$999,999.00 MXN`). */
export const MAX_PROMOTION_AMOUNT_CENTS = 99_999_900;

/** Cantidad máxima permitida para reglas `minQty`, `buyQty`, `payQty` y `requiredQty`. */
export const MAX_PROMOTION_QTY = 9_999;

/** Prioridad máxima permitida para ordenar promociones (`0..9999`). */
export const MAX_PROMOTION_PRIORITY = 9_999;

const MISSING_TARGET_MESSAGES: Readonly<Record<Exclude<PromoScopeType, 'all'>, string>> = {
  category: 'Falta seleccionar la categoría objetivo',
  subcategory: 'Falta seleccionar la subcategoría objetivo',
  product: 'Falta seleccionar el producto objetivo',
  variant: 'Falta seleccionar la variante objetivo',
  combo: 'Falta agregar al menos un objetivo al combo',
};

function isValidBoundedInt(value: number | null, min: number, max: number): boolean {
  return value !== null && Number.isSafeInteger(value) && value >= min && value <= max;
}

function isValidPositiveBps(value: number | null): boolean {
  return isValidBoundedInt(value, 1, MAX_BPS);
}

function validateBundlePriceParams(promo: Promotion): void {
  if (promo.minQty === null) {
    throw new AppError('INVALID_PROMOTION_RULE', 'Falta capturar Cantidad (N)');
  }
  if (!isValidBoundedInt(promo.minQty, 1, MAX_PROMOTION_QTY)) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'La Cantidad (N) debe ser un entero entre 1 y 9,999',
    );
  }
  if (promo.bundlePriceCents === null) {
    throw new AppError('INVALID_PROMOTION_RULE', 'Falta capturar Precio paquete ($ MXN)');
  }
  if (!isValidBoundedInt(promo.bundlePriceCents, 0, MAX_PROMOTION_AMOUNT_CENTS)) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'El Precio paquete ($ MXN) excede el límite permitido',
    );
  }
}

function validateBuyXGetYParams(promo: Promotion): void {
  if (promo.buyQty === null) {
    throw new AppError('INVALID_PROMOTION_RULE', 'Falta capturar Lleva (X)');
  }
  if (promo.payQty === null) {
    throw new AppError('INVALID_PROMOTION_RULE', 'Falta capturar Paga (Y)');
  }
  if (!isValidBoundedInt(promo.buyQty, 1, MAX_PROMOTION_QTY)) {
    throw new AppError('INVALID_PROMOTION_RULE', 'Lleva (X) debe ser un entero entre 1 y 9,999');
  }
  if (!isValidBoundedInt(promo.payQty, 1, MAX_PROMOTION_QTY)) {
    throw new AppError('INVALID_PROMOTION_RULE', 'Paga (Y) debe ser un entero entre 1 y 9,999');
  }
  if (promo.payQty >= promo.buyQty) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'En Compra X paga Y la cantidad a pagar (Y) debe ser menor que la cantidad llevada (X)',
    );
  }
}

function validatePercentOffParams(promo: Promotion): void {
  if (promo.discountBps === null) {
    throw new AppError('INVALID_PROMOTION_RULE', 'Falta capturar Porcentaje (%)');
  }
  if (!isValidPositiveBps(promo.discountBps)) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'El porcentaje de descuento debe estar entre 0.01 % y 100 %',
    );
  }
}

function validateFixedAmountParams(promo: Promotion): void {
  if (promo.discountCents === null) {
    throw new AppError('INVALID_PROMOTION_RULE', 'Falta capturar Descuento ($ MXN)');
  }
  if (!isValidBoundedInt(promo.discountCents, 1, MAX_PROMOTION_AMOUNT_CENTS)) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'El descuento fijo debe ser mayor a $0.00 MXN y no exceder el límite permitido',
    );
  }
  if (promo.minSubtotalCents > 0 && promo.discountCents > promo.minSubtotalCents) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'El descuento fijo no puede superar el subtotal mínimo',
    );
  }
}

function validateComboParams(promo: Promotion): void {
  if (promo.scopeType !== 'combo') {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'Las promociones de tipo combo deben usar alcance combo',
    );
  }
  const hasComboBenefit =
    isValidBoundedInt(promo.bundlePriceCents, 0, MAX_PROMOTION_AMOUNT_CENTS) ||
    isValidBoundedInt(promo.discountCents, 1, MAX_PROMOTION_AMOUNT_CENTS) ||
    isValidPositiveBps(promo.discountBps);
  if (!hasComboBenefit) {
    throw new AppError('INVALID_PROMOTION_RULE', 'Falta capturar Precio combo ($ MXN)');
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
  if (!isValidBoundedInt(target.requiredQty, 1, MAX_PROMOTION_QTY)) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'La cantidad requerida del objetivo debe estar entre 1 y 9,999',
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
      'Cada objetivo de promoción debe referenciar una única entidad válida',
    );
  }
}

function validatePromoDates(startsAt: string | null, endsAt: string | null): void {
  const startMs = startsAt !== null ? Date.parse(startsAt) : null;
  const endMs = endsAt !== null ? Date.parse(endsAt) : null;
  if ((startMs !== null && Number.isNaN(startMs)) || (endMs !== null && Number.isNaN(endMs))) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'Las fechas de vigencia de la promoción son inválidas',
    );
  }
  if (startMs !== null && endMs !== null && endMs < startMs) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      'La fecha de fin no puede ser anterior al inicio',
    );
  }
}

function validatePromoMetadata(promo: Promotion): void {
  const trimmedName = promo.name.trim();
  if (trimmedName.length === 0) {
    throw new AppError('INVALID_PROMOTION_RULE', 'Falta capturar Nombre');
  }
  if (trimmedName.length > MAX_PROMOTION_NAME_LENGTH) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      `El nombre de la promoción no puede superar ${MAX_PROMOTION_NAME_LENGTH} caracteres`,
    );
  }
  if (
    promo.description !== null &&
    promo.description.trim().length > MAX_PROMOTION_DESCRIPTION_LENGTH
  ) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      `La descripción no puede superar ${MAX_PROMOTION_DESCRIPTION_LENGTH} caracteres`,
    );
  }
  if (!isValidBoundedInt(promo.priority, 0, MAX_PROMOTION_PRIORITY)) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      `La prioridad debe ser un número entero entre 0 y ${MAX_PROMOTION_PRIORITY}`,
    );
  }
  if (!isValidBoundedInt(promo.minSubtotalCents, 0, MAX_PROMOTION_AMOUNT_CENTS)) {
    throw new AppError('INVALID_PROMOTION_RULE', 'El subtotal mínimo de la promoción es inválido');
  }
}

/**
 * Valida la integridad estructural de una regla promocional y sus objetivos antes de persistirla (`RF-32`).
 *
 * @param promo - Regla promocional candidata.
 * @param targets - Objetivos asociados en `promotion_targets`.
 * @throws {AppError} `INVALID_PROMOTION_RULE` ante parámetros incoherentes, límites excedidos o vigencia invertida.
 * @satisfies RF-32
 */
export function validatePromotionRule(promo: Promotion, targets: readonly PromotionTarget[]): void {
  validatePromoMetadata(promo);
  validatePromoDates(promo.startsAt, promo.endsAt);
  PROMO_PARAM_VALIDATORS[promo.promoType](promo);

  if (promo.scopeType !== 'all' && targets.length === 0) {
    throw new AppError('INVALID_PROMOTION_RULE', MISSING_TARGET_MESSAGES[promo.scopeType]);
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
