/**
 * @file promotionFormHelpers.ts
 * @description Tipos compartidos, etiquetas legibles, constructor de borrador inicial y opciones
 * buscables para `PromotionFormSheet.vue` y vistas de promociones locales (`RF-32`).
 * @satisfies RF-06, RF-32
 */
import type {
  Category,
  ProductWithVariants,
  PromoScopeType,
  PromoTargetType,
  PromoType,
  PromotionWithTargets,
  Subcategory,
} from '@/core/domain';
import type { PromotionTargetInput } from '@/database/repositories/promotionRepository';
import { formatBpsPercent, formatMoney } from '@/shared/utils/formatMoney';

/** Opción seleccionable de categoría, subcategoría, producto o variante para reglas promocionales. */
export interface PromoTargetOption {
  readonly id: string;
  readonly label: string;
  readonly searchText?: string;
}

/** Claves de campos validables dentro de `PromotionFormSheet.vue`. */
export type PromotionFormFieldKey =
  | 'name'
  | 'minQty'
  | 'buyQty'
  | 'payQty'
  | 'bundlePriceMxn'
  | 'discountPercent'
  | 'discountAmountMxn'
  | 'priority'
  | 'minSubtotalMxn'
  | 'targetId'
  | 'comboTargets';

/** Campos de texto editables para parámetros cuantitativos de cada modalidad promocional. */
export type PromotionRuleFieldKey =
  | 'minQty'
  | 'buyQty'
  | 'payQty'
  | 'bundlePriceMxn'
  | 'discountPercent'
  | 'discountAmountMxn';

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
  all: 'Todo el ticket',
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

function buildProductSearchText(
  product: ProductWithVariants,
  categoryMap: ReadonlyMap<string, string>,
  subcategoryMap: ReadonlyMap<string, string>,
): string {
  const parts: string[] = [
    product.name,
    product.slug ?? '',
    categoryMap.get(product.categoryId) ?? '',
    ...product.keywords,
    ...product.subcategoryIds.map((subId) => subcategoryMap.get(subId) ?? ''),
  ];
  for (const variant of product.variants) {
    if (!variant.isActive) {
      continue;
    }
    parts.push(variant.label, variant.sku ?? '');
    for (const attr of variant.attributes ?? []) {
      parts.push(attr.attrValue);
    }
  }
  return parts.filter((part) => part.length > 0).join(' ');
}

/**
 * Construye la lista de entidades seleccionables según el tipo de objetivo promocional,
 * adjuntando `searchText` enriquecido para el buscador difuso de `TouchSelect`.
 *
 * @param targetType - Tipo de entidad (`category`, `subcategory`, `product`, `variant`).
 * @param categories - Categorías del catálogo local.
 * @param subcategories - Subcategorías del catálogo local.
 * @param products - Productos con sus variantes vendibles.
 * @returns Arreglo de opciones `{ id, label, searchText }` listas para `TouchSelect`.
 * @satisfies RF-06, RF-32
 */
export function resolvePromoTargetOptions(
  targetType: PromoTargetType,
  categories: readonly Category[],
  subcategories: readonly Subcategory[],
  products: readonly ProductWithVariants[],
): readonly PromoTargetOption[] {
  const categoryMap = new Map(categories.map((item) => [item.id, item.name]));
  if (targetType === 'category') {
    return categories.map((item) => ({ id: item.id, label: item.name, searchText: item.slug }));
  }
  if (targetType === 'subcategory') {
    return subcategories.map((item) => ({
      id: item.id,
      label: item.name,
      searchText: [item.slug, categoryMap.get(item.categoryId) ?? ''].filter(Boolean).join(' '),
    }));
  }
  const subcategoryMap = new Map(subcategories.map((item) => [item.id, item.name]));
  if (targetType === 'product') {
    return products.map((item) => ({
      id: item.id,
      label: item.name,
      searchText: buildProductSearchText(item, categoryMap, subcategoryMap),
    }));
  }
  return products.flatMap((product) => {
    const categoryName = categoryMap.get(product.categoryId) ?? '';
    return product.variants.map((variant) => {
      const attrs = (variant.attributes ?? []).map((attr) => attr.attrValue);
      return {
        id: variant.id,
        label: `${product.name} · ${variant.label}`,
        searchText: [
          product.name,
          variant.label,
          variant.sku ?? '',
          categoryName,
          ...product.keywords,
          ...attrs,
        ]
          .filter(Boolean)
          .join(' '),
      };
    });
  });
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
      scopeType: 'category',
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
