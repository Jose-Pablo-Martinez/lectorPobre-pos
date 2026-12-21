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
  PromotionWithTargets,
  Subcategory,
} from '@/core/domain';
import { parseMxnInputToCents } from '@/core/services/money';
import type {
  PromotionTargetInput,
  SavePromotionInput,
} from '@/database/repositories/promotionRepository';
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

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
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
    throw new AppError('INVALID_PROMOTION_RULE', `El importe de ${label} no es válido`);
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
        ? parseOptionalInt(draft.minQty)
        : null,
    buyQty: draft.promoType === 'buy_x_get_y' ? parseOptionalInt(draft.buyQty) : null,
    payQty: draft.promoType === 'buy_x_get_y' ? parseOptionalInt(draft.payQty) : null,
    bundlePriceCents:
      draft.promoType === 'bundle_price' || isCombo
        ? parseOptionalMxnField(draft.bundlePriceMxn, 'precio de paquete')
        : null,
    discountBps:
      draft.promoType === 'percent_off' || isCombo
        ? parsePercentInputToBps(draft.discountPercent)
        : null,
    discountCents:
      draft.promoType === 'fixed_amount_off' || isCombo
        ? parseOptionalMxnField(draft.discountAmountMxn, 'descuento fijo')
        : null,
    minSubtotalCents,
    priority: parseOptionalInt(draft.priority) ?? 100,
    isStackable: draft.isStackable,
    isAutoApply: draft.isAutoApply,
    isActive: draft.isActive,
    startsAt: toIsoBoundary(draft.startsDate, false),
    endsAt: toIsoBoundary(draft.endsDate, true),
    targets: resolveTargets({ ...draft, scopeType: effectiveScope }),
  };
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
