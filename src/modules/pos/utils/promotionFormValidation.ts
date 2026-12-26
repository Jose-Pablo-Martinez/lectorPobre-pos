/**
 * @file promotionFormValidation.ts
 * @description Validación integral multi-campo y coherencia comercial de precios para
 * `PromotionFormSheet.vue` (`RF-32`), manteniendo complejidad cognitiva baja mediante mapa por tipo.
 * @satisfies RF-32, RNF-06
 */
import { AppError } from '@/core/domain';
import type {
  ProductWithVariants,
  PromoType,
  Promotion,
  PromotionTarget,
} from '@/core/domain';
import { validatePromotionRule } from '@/core/services/promotionValidator';
import type { SavePromotionInput } from '@/database/repositories/promotionRepository';
import { formatMoney } from '@/shared/utils/formatMoney';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import {
  PROMO_SCOPE_LABELS,
  type PromotionFormDraft,
  type PromotionFormFieldKey,
} from './promotionFormHelpers';
import { buildSavePromotionInput } from './promotionPayloadBuilder';

/** Resultado tipado de la validación integral del formulario de promociones. */
export type PromotionFormValidationResult =
  | { readonly ok: true; readonly payload: SavePromotionInput }
  | {
      readonly ok: false;
      readonly message: string;
      readonly invalidFields: readonly PromotionFormFieldKey[];
    };

interface MissingFieldEntry {
  readonly key: PromotionFormFieldKey;
  readonly label: string;
}

function emptyEntry(
  value: string,
  key: PromotionFormFieldKey,
  label: string,
): readonly MissingFieldEntry[] {
  return value.trim().length === 0 ? [{ key, label }] : [];
}

const MISSING_RULE_CHECKS: Readonly<
  Record<PromoType, (draft: PromotionFormDraft) => readonly MissingFieldEntry[]>
> = {
  bundle_price: (draft) => [
    ...emptyEntry(draft.minQty, 'minQty', 'Cantidad (N)'),
    ...emptyEntry(draft.bundlePriceMxn, 'bundlePriceMxn', 'Precio paquete ($ MXN)'),
  ],
  buy_x_get_y: (draft) => [
    ...emptyEntry(draft.buyQty, 'buyQty', 'Lleva (X)'),
    ...emptyEntry(draft.payQty, 'payQty', 'Paga (Y)'),
  ],
  percent_off: (draft) => emptyEntry(draft.discountPercent, 'discountPercent', 'Porcentaje (%)'),
  fixed_amount_off: (draft) =>
    emptyEntry(draft.discountAmountMxn, 'discountAmountMxn', 'Descuento ($ MXN)'),
  combo: (draft) => {
    const missing: MissingFieldEntry[] = [];
    const hasBenefit =
      draft.bundlePriceMxn.trim().length > 0 ||
      draft.discountPercent.trim().length > 0 ||
      draft.discountAmountMxn.trim().length > 0;
    if (!hasBenefit) {
      missing.push({ key: 'bundlePriceMxn', label: 'Precio combo ($ MXN)' });
    }
    if (draft.comboTargets.length === 0) {
      missing.push({ key: 'comboTargets', label: 'Objetivos del combo' });
    }
    return missing;
  },
};

function collectMissingPromotionFields(draft: PromotionFormDraft): readonly MissingFieldEntry[] {
  const missing: MissingFieldEntry[] = [
    ...emptyEntry(draft.name, 'name', 'Nombre'),
    ...MISSING_RULE_CHECKS[draft.promoType](draft),
  ];
  const needsScopeTarget =
    draft.promoType !== 'combo' && draft.scopeType !== 'all' && draft.targetId.trim().length === 0;
  if (needsScopeTarget) {
    missing.push({ key: 'targetId', label: `${PROMO_SCOPE_LABELS[draft.scopeType]} objetivo` });
  }
  return missing;
}

const ERROR_FIELD_PATTERNS: readonly {
  readonly match: string;
  readonly fields: readonly PromotionFormFieldKey[];
}[] = [
  { match: 'nombre', fields: ['name'] },
  { match: 'cantidad (n)', fields: ['minQty'] },
  { match: 'cantidad mínima', fields: ['minQty'] },
  { match: 'precio paquete', fields: ['bundlePriceMxn'] },
  { match: 'precio del paquete', fields: ['bundlePriceMxn'] },
  { match: 'precio combo', fields: ['bundlePriceMxn'] },
  { match: 'lleva (x)', fields: ['buyQty'] },
  { match: 'paga (y)', fields: ['payQty'] },
  { match: 'cantidad a pagar', fields: ['buyQty', 'payQty'] },
  { match: 'porcentaje', fields: ['discountPercent'] },
  { match: 'descuento fijo', fields: ['discountAmountMxn'] },
  { match: 'prioridad', fields: ['priority'] },
  { match: 'subtotal mínimo', fields: ['minSubtotalMxn'] },
  { match: 'objetivo al combo', fields: ['comboTargets'] },
  { match: 'objetivo', fields: ['targetId'] },
];

function inferInvalidFieldsFromMessage(message: string): readonly PromotionFormFieldKey[] {
  const normalized = message.toLowerCase();
  const hit = ERROR_FIELD_PATTERNS.find((entry) => normalized.includes(entry.match));
  return hit ? hit.fields : [];
}

function formatMissingFieldsMessage(
  missing: readonly MissingFieldEntry[],
  draft: PromotionFormDraft,
): string {
  if (missing.length > 1) {
    return UI_VALIDATION_MESSAGES.missingMultipleFields(missing.map((entry) => entry.label));
  }
  const single = missing[0]!;
  if (single.key === 'comboTargets') {
    return UI_VALIDATION_MESSAGES.missingComboTargets;
  }
  if (single.key === 'targetId') {
    return UI_VALIDATION_MESSAGES.missingScopeTarget(
      PROMO_SCOPE_LABELS[draft.scopeType].toLowerCase(),
    );
  }
  return UI_VALIDATION_MESSAGES.missingField(single.label);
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
 * Valida el formulario completo detectando primero todos los campos obligatorios vacíos
 * y luego ejecutando la validación estructural y de coherencia de precios (`RF-32`).
 */
export function validatePromotionFormDraft(
  draft: PromotionFormDraft,
  products: readonly ProductWithVariants[],
): PromotionFormValidationResult {
  const missing = collectMissingPromotionFields(draft);
  if (missing.length > 0) {
    return {
      ok: false,
      message: formatMissingFieldsMessage(missing, draft),
      invalidFields: missing.map((entry) => entry.key),
    };
  }
  try {
    return { ok: true, payload: validateAndBuildPromotionInput(draft, products) };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : UI_VALIDATION_MESSAGES.invalidPromotionRuleFallback;
    return {
      ok: false,
      message,
      invalidFields: inferInvalidFieldsFromMessage(message),
    };
  }
}
