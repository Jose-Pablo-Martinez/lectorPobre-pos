/**
 * @file promotion.ts
 * @description Entidades del motor local de promociones, objetivos en 3FN y descuentos
 * manuales de la casa / cortesías (`promotions`, `promotion_targets`).
 * @satisfies RF-32, RF-33, RF-34
 */
import type { DiscountKind, DiscountSourceType } from './ticket';

/** Tipos de mecánica promocional soportados localmente sin sincronizar a Sanity (`RF-32`). */
export const PROMO_TYPES = [
  'bundle_price',
  'buy_x_get_y',
  'percent_off',
  'fixed_amount_off',
  'combo',
] as const;

export type PromoType = (typeof PROMO_TYPES)[number];

/** Alcances válidos declarados en `promotions.scope_type`. */
export const PROMO_SCOPE_TYPES = [
  'all',
  'category',
  'subcategory',
  'product',
  'variant',
  'combo',
] as const;

export type PromoScopeType = (typeof PROMO_SCOPE_TYPES)[number];

/** Tipos de objetivo explícito en `promotion_targets.target_type` (3FN sin FKs polimórficas). */
export const PROMO_TARGET_TYPES = ['category', 'subcategory', 'product', 'variant'] as const;

export type PromoTargetType = (typeof PROMO_TARGET_TYPES)[number];

/** Objetivo atómico de una promoción con exactamente una llave foránea activa (`promotion_targets`). */
export interface PromotionTarget {
  readonly id: string;
  readonly promotionId: string;
  readonly targetType: PromoTargetType;
  readonly categoryId: string | null;
  readonly subcategoryId: string | null;
  readonly productId: string | null;
  readonly variantId: string | null;
  readonly requiredQty: number;
}

/** Regla promocional local configurable offline (`promotions`). */
export interface Promotion {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly promoType: PromoType;
  readonly scopeType: PromoScopeType;
  readonly minQty: number | null;
  readonly buyQty: number | null;
  readonly payQty: number | null;
  readonly bundlePriceCents: number | null;
  readonly discountBps: number | null;
  readonly discountCents: number | null;
  readonly minSubtotalCents: number;
  readonly priority: number;
  readonly isStackable: boolean;
  readonly isAutoApply: boolean;
  readonly startsAt: string | null;
  readonly endsAt: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Regla promocional acompañada de sus objetivos normalizados. */
export interface PromotionWithTargets extends Promotion {
  readonly targets: readonly PromotionTarget[];
}

/** Resultado determinista calculado por el motor de promociones listo para persistir en `ticket_discounts`. */
export interface EvaluatedPromoDiscount {
  readonly promotionId: string;
  readonly sourceType: Extract<DiscountSourceType, 'auto_promo' | 'manual_promo'>;
  readonly discountKind: DiscountKind;
  readonly labelSnapshot: string;
  readonly discountBps: number | null;
  readonly appliedAmountCents: number;
  readonly ticketItemId: string | null;
}

/** Entrada tipada para calcular descuentos manuales de la casa o cortesías (`RF-33`). */
export interface ManualDiscountInput {
  readonly mode: 'fixed_cents' | 'percent_bps' | 'courtesy';
  readonly value: number;
  readonly baseAmountCents: number;
  readonly reason?: string | null;
}
