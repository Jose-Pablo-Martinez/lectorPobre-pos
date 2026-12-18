/**
 * @file promotionRowMappers.ts
 * @description Filas SQLite tipadas y mapeadores puros 1:1 para `payment_methods`,
 * `promotions` y `promotion_targets`.
 * @satisfies RF-32, RF-35, RNF-07
 */
import type {
  PaymentMethod,
  PaymentMethodCode,
  PromoScopeType,
  PromoTargetType,
  PromoType,
  Promotion,
  PromotionTarget,
} from '@/core/domain';

export interface PaymentMethodDbRow {
  readonly code: PaymentMethodCode;
  readonly display_name: string;
  readonly commission_bps: number;
  readonly fixed_fee_cents: number;
  readonly commission_tax_bps: number;
  readonly counts_as_physical_cash: number;
  readonly is_active: number;
}

export interface PromotionDbRow {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly promo_type: PromoType;
  readonly scope_type: PromoScopeType;
  readonly min_qty: number | null;
  readonly buy_qty: number | null;
  readonly pay_qty: number | null;
  readonly bundle_price_cents: number | null;
  readonly discount_bps: number | null;
  readonly discount_cents: number | null;
  readonly min_subtotal_cents: number;
  readonly priority: number;
  readonly is_stackable: number;
  readonly is_auto_apply: number;
  readonly starts_at: string | null;
  readonly ends_at: string | null;
  readonly is_active: number;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface PromotionTargetDbRow {
  readonly id: string;
  readonly promotion_id: string;
  readonly target_type: PromoTargetType;
  readonly category_id: string | null;
  readonly subcategory_id: string | null;
  readonly product_id: string | null;
  readonly variant_id: string | null;
  readonly required_qty: number;
}

/** Convierte una fila `payment_methods` a entidad `PaymentMethod`. */
export function mapPaymentMethodRow(row: PaymentMethodDbRow): PaymentMethod {
  return {
    code: row.code,
    displayName: row.display_name,
    commissionBps: row.commission_bps,
    fixedFeeCents: row.fixed_fee_cents,
    commissionTaxBps: row.commission_tax_bps,
    countsAsPhysicalCash: row.counts_as_physical_cash === 1,
    isActive: row.is_active === 1,
  };
}

/** Convierte una fila `promotions` a entidad `Promotion`. */
export function mapPromotionRow(row: PromotionDbRow): Promotion {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    promoType: row.promo_type,
    scopeType: row.scope_type,
    minQty: row.min_qty,
    buyQty: row.buy_qty,
    payQty: row.pay_qty,
    bundlePriceCents: row.bundle_price_cents,
    discountBps: row.discount_bps,
    discountCents: row.discount_cents,
    minSubtotalCents: row.min_subtotal_cents,
    priority: row.priority,
    isStackable: row.is_stackable === 1,
    isAutoApply: row.is_auto_apply === 1,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Convierte una fila `promotion_targets` a entidad `PromotionTarget`. */
export function mapPromotionTargetRow(row: PromotionTargetDbRow): PromotionTarget {
  return {
    id: row.id,
    promotionId: row.promotion_id,
    targetType: row.target_type,
    categoryId: row.category_id,
    subcategoryId: row.subcategory_id,
    productId: row.product_id,
    variantId: row.variant_id,
    requiredQty: row.required_qty,
  };
}
