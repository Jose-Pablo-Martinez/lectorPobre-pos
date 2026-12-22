/**
 * @file promotionFormHelpers.ts
 * @description Helpers puros para formatear resúmenes legibles de promociones y construir
 * payloads validados `SavePromotionInput` desde `PromotionFormSheet.vue` (`RF-32`).
 * @satisfies RF-32, RNF-06
 */
import { AppError } from '@/core/domain';
import type {
  Category,
  ProductWithVariants,
  PromoScopeType,
  PromoTargetType,
  PromoType,
  Promotion,
  PromotionTarget,
  PromotionWithTargets,
  Subcategory,
} from '@/core/domain';
import { parseMxnInputToCents } from '@/core/services/money';
import {
  MAX_PROMOTION_PRIORITY,
  validatePromotionRule,
} from '@/core/services/promotionValidator';
import type {
  PromotionTargetInput,
  SavePromotionInput,
} from '@/database/repositories/promotionRepository';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { formatBpsPercent, formatMoney } from '@/shared/utils/formatMoney';

/** Opción seleccionable de categoría, subcategoría, producto o variante para reglas promocionales. */
export interface PromoTargetOption {
  readonly id: string;
  readonly label: string;
}

/** Campos de texto editables para parámetros cuantitativos de cada modalidad promocional. */
export type PromotionRuleFieldKey =
  | 'minQty'
  | 'buyQty'
  | 'payQty'
  | 'bundlePriceMxn'
  | 'discountPercent'
  | 'discountAmountMxn';

/**
 * Construye la lista de entidades seleccionables según el tipo de objetivo promocional.
 *
 * @param targetType - Tipo de entidad (`category`, `subcategory`, `product`, `variant`).
 * @param categories - Categorías del catálogo local.
 * @param subcategories - Subcategorías del catálogo local.
 * @param products - Productos con sus variantes vendibles.
 * @returns Arreglo de opciones `{ id, label }` listas para `<select>`.
 * @satisfies RF-32
 */
export function resolvePromoTargetOptions(
  targetType: PromoTargetType,
  categories: readonly Category[],
  subcategories: readonly Subcategory[],
  products: readonly ProductWithVariants[],
): readonly PromoTargetOption[] {
  if (targetType === 'category') {
    return categories.map((item) => ({ id: item.id, label: item.name }));
  }
  if (targetType === 'subcategory') {
    return subcategories.map((item) => ({ id: item.id, label: item.name }));
  }
  if (targetType === 'product') {
    return products.map((item) => ({ id: item.id, label: item.name }));
  }
  return products.flatMap((product) =>
    product.variants.map((variant) => ({
      id: variant.id,
      label: `${product.name} · ${variant.label}`,
    })),
  );
}

/** Etiquetas en español para las 5 modalidades promocionales soportadas localmente. */
export const PROMO_TYPE_LABELS: Readonly<Record<PromoType, string>> = {
  bundle_price: 'Paquete precio fijo',
  buy_x_get_y: 'Compra X paga Y',
  percent_off: 'Porcentaje de descuento',
  fixed_amount_off: 'Descuento fijo ($ MXN)',
  combo: 'Combo mixto',
};

/** Etiquetas en español para los alcances de `promotions.scope_type`. */
export const PROMO_SCOPE_LABELS: Readonly<Record<PromoScopeType, string>> = {
  all: 'Todo el catálogo',
  category: 'Categoría',
  subcategory: 'Subcategoría',
  product: 'Producto',
  variant: 'Variante',
  combo: 'Combo personalizado',
};

/** Estado mutable controlado por el formulario táctil de promociones. */
export interface PromotionFormDraft {
  readonly id?: string;
  readonly name: string;
  readonly description: string;
  readonly promoType: PromoType;
  readonly scopeType: PromoScopeType;
  readonly minQty: string;
  readonly buyQty: string;
  readonly payQty: string;
  readonly bundlePriceMxn: string;
  readonly discountPercent: string;
  readonly discountAmountMxn: string;
  readonly minSubtotalMxn: string;
  readonly priority: string;
  readonly isStackable: boolean;
  readonly isAutoApply: boolean;
  readonly isActive: boolean;
  readonly startsDate: string;
  readonly endsDate: string;
  readonly targetType: PromoTargetType;
  readonly targetId: string;
  readonly comboTargets: readonly PromotionTargetInput[];
}

/**
 * Resume una regla promocional en una línea compacta legible para listas y tarjetas.
 *
 * @param promo - Promoción persistida con objetivos.
 * @returns Descripción breve con cifras en formato MXN / porcentaje.
 * @satisfies RF-32
 */
export function formatPromotionRuleSummary(promo: PromotionWithTargets): string {
  if (promo.promoType === 'bundle_price') {
    return `${promo.minQty ?? 0} × ${formatMoney(promo.bundlePriceCents ?? 0)}`;
  }
  if (promo.promoType === 'buy_x_get_y') {
    return `Compra ${promo.buyQty ?? 0}, paga ${promo.payQty ?? 0}`;
  }
  if (promo.promoType === 'percent_off') {
    return `${formatBpsPercent(promo.discountBps ?? 0)} de descuento`;
  }
  if (promo.promoType === 'fixed_amount_off') {
    return `-${formatMoney(promo.discountCents ?? 0)}`;
  }
  if (promo.bundlePriceCents !== null) {
    return `Combo · ${formatMoney(promo.bundlePriceCents)}`;
  }
  if (promo.discountCents !== null) {
    return `Combo · -${formatMoney(promo.discountCents)}`;
  }
  return `Combo · ${formatBpsPercent(promo.discountBps ?? 0)}`;
}

function parseStrictOptionalInt(raw: string, label: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (!/^\d+$/.test(trimmed)) {
    throw new AppError('INVALID_PROMOTION_RULE', UI_VALIDATION_MESSAGES.invalidInteger(label));
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) {
    throw new AppError('INVALID_PROMOTION_RULE', UI_VALIDATION_MESSAGES.invalidInteger(label));
  }
  return parsed;
}

/**
 * Convierte un porcentaje decimal escrito por el usuario (ej. `"12.5"`) a basis points enteros.
 *
 * @param raw - Porcentaje en texto (`0.01` a `100`).
 * @returns Entero en basis points o `null` si es vacío/inválido.
 * @satisfies RF-32, RNF-06
 */
export function parsePercentInputToBps(raw: string): number | null {
  const trimmed = raw.trim().replaceAll(',', '.');
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const [wholePart = '0', fracPart = ''] = trimmed.split('.');
  const bps = Number(wholePart) * 100 + Number(fracPart.padEnd(2, '0'));
  return bps >= 0 && bps <= 10_000 ? bps : null;
}

function parsePercentField(raw: string, required: boolean): number | null {
  if (raw.trim().length === 0) {
    if (required) {
      throw new AppError('INVALID_PROMOTION_RULE', UI_VALIDATION_MESSAGES.invalidPercent);
    }
    return null;
  }
  const bps = parsePercentInputToBps(raw);
  if (bps === null || bps < 1) {
    throw new AppError('INVALID_PROMOTION_RULE', UI_VALIDATION_MESSAGES.invalidPercent);
  }
  return bps;
}

function buildTargetInput(targetType: PromoTargetType, targetId: string): PromotionTargetInput {
  return {
    targetType,
    categoryId: targetType === 'category' ? targetId : null,
    subcategoryId: targetType === 'subcategory' ? targetId : null,
    productId: targetType === 'product' ? targetId : null,
    variantId: targetType === 'variant' ? targetId : null,
    requiredQty: 1,
  };
}

function resolveTargets(draft: PromotionFormDraft): readonly PromotionTargetInput[] {
  if (draft.scopeType === 'all') {
    return [];
  }
  if (draft.scopeType === 'combo') {
    return draft.comboTargets;
  }
  if (draft.targetId.trim().length === 0) {
    return [];
  }
  return [buildTargetInput(draft.scopeType, draft.targetId)];
}

function toIsoBoundary(dateStr: string, endOfDay: boolean): string | null {
  const trimmed = dateStr.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return endOfDay ? `${trimmed}T23:59:59.999Z` : `${trimmed}T00:00:00.000Z`;
}

function parseOptionalMxnField(raw: string, label: string): number | null {
  if (raw.trim().length === 0) {
    return null;
  }
  try {
    return parseMxnInputToCents(raw);
  } catch {
    throw new AppError('INVALID_PROMOTION_RULE', UI_VALIDATION_MESSAGES.invalidAmount(label));
  }
}

function resolveTargetReferencePriceCents(
  payload: SavePromotionInput,
  products: readonly ProductWithVariants[],
): number {
  const target = payload.targets[0];
  if (!target) {
    return 0;
  }
  if (payload.scopeType === 'variant' && target.variantId) {
    for (const product of products) {
      const variant = product.variants.find((item) => item.id === target.variantId);
      if (variant) {
        return variant.priceCents;
      }
    }
    return 0;
  }
  if (payload.scopeType === 'product' && target.productId) {
    const product = products.find((item) => item.id === target.productId);
    const activePrices = (product?.variants ?? [])
      .filter((variant) => variant.isActive)
      .map((variant) => variant.priceCents);
    return activePrices.length > 0 ? Math.max(...activePrices) : 0;
  }
  return 0;
}

/**
 * Comprueba coherencia comercial entre el descuento/paquete y el precio real del objetivo
 * cuando la promoción apunta a una variante o producto concreto (`RF-32`).
 */
export function validatePromotionPriceCoherence(
  payload: SavePromotionInput,
  products: readonly ProductWithVariants[],
): void {
  const refPriceCents = resolveTargetReferencePriceCents(payload, products);
  if (refPriceCents <= 0) {
    return;
  }
  if (
    payload.promoType === 'bundle_price' &&
    payload.minQty !== null &&
    payload.minQty !== undefined &&
    payload.bundlePriceCents !== null &&
    payload.bundlePriceCents !== undefined
  ) {
    const regularTotalCents = payload.minQty * refPriceCents;
    if (payload.bundlePriceCents >= regularTotalCents) {
      throw new AppError(
        'INVALID_PROMOTION_RULE',
        UI_VALIDATION_MESSAGES.bundleNotCheaper(formatMoney(regularTotalCents)),
      );
    }
  }
  if (
    payload.promoType === 'fixed_amount_off' &&
    payload.discountCents !== null &&
    payload.discountCents !== undefined
  ) {
    const maxBaseCents = refPriceCents * Math.max(1, payload.minQty ?? 1);
    if (payload.discountCents > maxBaseCents) {
      throw new AppError(
        'INVALID_PROMOTION_RULE',
        UI_VALIDATION_MESSAGES.fixedExceedsTarget(formatMoney(maxBaseCents)),
      );
    }
  }
}

/**
 * Convierte el estado del formulario en un `SavePromotionInput` tipado en centavos y `bps`.
 *
 * @param draft - Estado editable de `PromotionFormSheet.vue`.
 * @returns Carga lista para `promotionsStore.savePromotion`.
 * @throws {AppError} `INVALID_PROMOTION_RULE` si algún campo numérico es inválido.
 * @satisfies RF-32, RNF-06
 */
export function buildSavePromotionInput(draft: PromotionFormDraft): SavePromotionInput {
  const isCombo = draft.promoType === 'combo';
  const effectiveScope: PromoScopeType = isCombo ? 'combo' : draft.scopeType;
  const minSubtotalCents = parseOptionalMxnField(draft.minSubtotalMxn, 'subtotal mínimo') ?? 0;
  const priority = parseStrictOptionalInt(draft.priority, 'prioridad') ?? 100;
  if (priority < 0 || priority > MAX_PROMOTION_PRIORITY) {
    throw new AppError(
      'INVALID_PROMOTION_RULE',
      UI_VALIDATION_MESSAGES.priorityOutOfRange(MAX_PROMOTION_PRIORITY),
    );
  }

  return {
    id: draft.id,
    name: draft.name.trim(),
    description: draft.description.trim().length > 0 ? draft.description.trim() : null,
    promoType: draft.promoType,
    scopeType: effectiveScope,
    minQty:
      draft.promoType === 'bundle_price' ||
      draft.promoType === 'percent_off' ||
      draft.promoType === 'fixed_amount_off'
        ? parseStrictOptionalInt(draft.minQty, 'cantidad mínima')
        : null,
    buyQty:
      draft.promoType === 'buy_x_get_y' ? parseStrictOptionalInt(draft.buyQty, 'lleva (X)') : null,
    payQty:
      draft.promoType === 'buy_x_get_y' ? parseStrictOptionalInt(draft.payQty, 'paga (Y)') : null,
    bundlePriceCents:
      draft.promoType === 'bundle_price' || isCombo
        ? parseOptionalMxnField(draft.bundlePriceMxn, 'precio de paquete')
        : null,
    discountBps:
      draft.promoType === 'percent_off' || isCombo
        ? parsePercentField(draft.discountPercent, draft.promoType === 'percent_off')
        : null,
    discountCents:
      draft.promoType === 'fixed_amount_off' || isCombo
        ? parseOptionalMxnField(draft.discountAmountMxn, 'descuento fijo')
        : null,
    minSubtotalCents,
    priority,
    isStackable: draft.isStackable,
    isAutoApply: draft.isAutoApply,
    isActive: draft.isActive,
    startsAt: toIsoBoundary(draft.startsDate, false),
    endsAt: toIsoBoundary(draft.endsDate, true),
    targets: resolveTargets({ ...draft, scopeType: effectiveScope }),
  };
}

/**
 * Construye el payload y ejecuta validación estructural (`promotionValidator.ts`) más
 * coherencia comercial de precios contra el catálogo local antes de enviar a Pinia/SQLite.
 */
export function validateAndBuildPromotionInput(
  draft: PromotionFormDraft,
  products: readonly ProductWithVariants[],
): SavePromotionInput {
  const payload = buildSavePromotionInput(draft);
  const candidatePromo: Promotion = {
    id: payload.id ?? 'draft-preview',
    name: payload.name,
    description: payload.description ?? null,
    promoType: payload.promoType,
    scopeType: payload.scopeType,
    minQty: payload.minQty ?? null,
    buyQty: payload.buyQty ?? null,
    payQty: payload.payQty ?? null,
    bundlePriceCents: payload.bundlePriceCents ?? null,
    discountBps: payload.discountBps ?? null,
    discountCents: payload.discountCents ?? null,
    minSubtotalCents: payload.minSubtotalCents ?? 0,
    priority: payload.priority ?? 100,
    isStackable: payload.isStackable ?? false,
    isAutoApply: payload.isAutoApply ?? true,
    isActive: payload.isActive ?? true,
    startsAt: payload.startsAt ?? null,
    endsAt: payload.endsAt ?? null,
    createdAt: '',
    updatedAt: '',
  };
  const candidateTargets: readonly PromotionTarget[] = payload.targets.map((target, index) => ({
    id: `draft-target-${index}`,
    promotionId: candidatePromo.id,
    targetType: target.targetType,
    categoryId: target.categoryId ?? null,
    subcategoryId: target.subcategoryId ?? null,
    productId: target.productId ?? null,
    variantId: target.variantId ?? null,
    requiredQty: target.requiredQty ?? 1,
  }));
  validatePromotionRule(candidatePromo, candidateTargets);
  validatePromotionPriceCoherence(payload, products);
  return payload;
}

/**
 * Crea un borrador vacío o prellenado para editar una promoción existente.
 *
 * @param promo - Promoción a editar o `null` para alta nueva.
 * @returns Estado inicial listo para enlazar en el formulario.
 * @satisfies RF-32
 */
export function createPromotionFormDraft(promo: PromotionWithTargets | null): PromotionFormDraft {
  if (!promo) {
    return {
      name: '',
      description: '',
      promoType: 'bundle_price',
      scopeType: 'all',
      minQty: '3',
      buyQty: '2',
      payQty: '1',
      bundlePriceMxn: '',
      discountPercent: '',
      discountAmountMxn: '',
      minSubtotalMxn: '',
      priority: '100',
      isStackable: false,
      isAutoApply: true,
      isActive: true,
      startsDate: '',
      endsDate: '',
      targetType: 'category',
      targetId: '',
      comboTargets: [],
    };
  }
  const firstTarget = promo.targets[0];
  const resolvedTargetId =
    firstTarget?.categoryId ??
    firstTarget?.subcategoryId ??
    firstTarget?.productId ??
    firstTarget?.variantId ??
    '';
  const formatCentsPlain = (cents: number | null): string =>
    cents === null ? '' : (cents / 100).toFixed(2);

  return {
    id: promo.id,
    name: promo.name,
    description: promo.description ?? '',
    promoType: promo.promoType,
    scopeType: promo.scopeType,
    minQty: promo.minQty !== null ? String(promo.minQty) : '',
    buyQty: promo.buyQty !== null ? String(promo.buyQty) : '',
    payQty: promo.payQty !== null ? String(promo.payQty) : '',
    bundlePriceMxn: formatCentsPlain(promo.bundlePriceCents),
    discountPercent: promo.discountBps !== null ? String(promo.discountBps / 100) : '',
    discountAmountMxn: formatCentsPlain(promo.discountCents),
    minSubtotalMxn: promo.minSubtotalCents > 0 ? formatCentsPlain(promo.minSubtotalCents) : '',
    priority: String(promo.priority),
    isStackable: promo.isStackable,
    isAutoApply: promo.isAutoApply,
    isActive: promo.isActive,
    startsDate: promo.startsAt ? promo.startsAt.slice(0, 10) : '',
    endsDate: promo.endsAt ? promo.endsAt.slice(0, 10) : '',
    targetType: firstTarget?.targetType ?? 'category',
    targetId: resolvedTargetId,
    comboTargets: promo.scopeType === 'combo' ? promo.targets : [],
  };
}
