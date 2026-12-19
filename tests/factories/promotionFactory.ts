/**
 * @file promotionFactory.ts
 * @description Fábricas tipadas para reglas promocionales locales, objetivos 3FN y líneas de carrito.
 * @satisfies RF-32, RF-33, RF-34
 */
import type { Promotion, PromotionTarget, PromotionWithTargets } from '@/core/domain';
import type { PromoCartLine } from '@/core/services/promotionEngine';

const DEFAULT_TIME = '2026-12-18T12:00:00.000Z';

export function makePromotion(overrides: Partial<Promotion> = {}): Promotion {
  return {
    id: 'promo-1',
    name: '3 stickers por $50',
    description: 'Promoción local de stickers en bazar',
    promoType: 'bundle_price',
    scopeType: 'category',
    minQty: 3,
    buyQty: null,
    payQty: null,
    bundlePriceCents: 5000,
    discountBps: null,
    discountCents: null,
    minSubtotalCents: 0,
    priority: 10,
    isStackable: true,
    isAutoApply: true,
    startsAt: null,
    endsAt: null,
    isActive: true,
    createdAt: DEFAULT_TIME,
    updatedAt: DEFAULT_TIME,
    ...overrides,
  };
}

export function makePromotionTarget(overrides: Partial<PromotionTarget> = {}): PromotionTarget {
  return {
    id: 'pt-1',
    promotionId: 'promo-1',
    targetType: 'category',
    categoryId: 'cat-stickers',
    subcategoryId: null,
    productId: null,
    variantId: null,
    requiredQty: 1,
    ...overrides,
  };
}

export function makePromotionWithTargets(
  overrides: Partial<PromotionWithTargets> = {},
): PromotionWithTargets {
  const promo = makePromotion(overrides);
  return {
    ...promo,
    targets: overrides.targets ?? [makePromotionTarget({ promotionId: promo.id })],
  };
}

export function makePromoCartLine(overrides: Partial<PromoCartLine> = {}): PromoCartLine {
  return {
    ticketItemId: 'ti-1',
    variantId: 'var-sticker-1',
    productId: 'prod-sticker-1',
    categoryId: 'cat-stickers',
    subcategoryIds: ['sub-holo'],
    unitPriceCents: 2000,
    quantity: 1,
    ...overrides,
  };
}
