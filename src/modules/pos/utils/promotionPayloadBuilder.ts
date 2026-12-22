/**
 * @file promotionPayloadBuilder.ts
 * @description Parseo estricto de entradas numéricas, porcentajes (`bps`), fechas UTC y
 * construcción de `SavePromotionInput` a partir de un borrador `PromotionFormDraft` (`RF-32`).
 * @satisfies RF-32, RNF-06
 */
import { AppError } from '@/core/domain';
import type { PromoScopeType, PromoTargetType } from '@/core/domain';
import { parseMxnInputToCents } from '@/core/services/money';
import { MAX_PROMOTION_PRIORITY } from '@/core/services/promotionValidator';
import type {
  PromotionTargetInput,
  SavePromotionInput,
} from '@/database/repositories/promotionRepository';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import type { PromotionFormDraft } from './promotionFormHelpers';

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
      throw new AppError(
        'INVALID_PROMOTION_RULE',
        UI_VALIDATION_MESSAGES.missingField('Porcentaje (%)'),
      );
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
