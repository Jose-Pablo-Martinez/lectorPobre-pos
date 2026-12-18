/**
 * @file promotionRepository.ts
 * @description Repositorio 3FN transaccional para el catálogo local de promociones y
 * objetivos explícitos (`promotions` + `promotion_targets`) sin exportar a Sanity (`P6.5-C`).
 * @satisfies RF-32, RF-33, RNF-05, RNF-07
 */
import { AppError } from '@/core/domain';
import type {
  PromoScopeType,
  PromoTargetType,
  PromoType,
  Promotion,
  PromotionTarget,
  PromotionWithTargets,
} from '@/core/domain';
import type { IClock, IDatabaseAdapter, IDatabaseTransaction } from '@/core/ports';
import { validatePromotionRule } from '@/core/services/promotionValidator';
import {
  type PromotionDbRow,
  type PromotionTargetDbRow,
  mapPromotionRow,
  mapPromotionTargetRow,
} from './promotionRowMappers';
import { generateEntityId } from './sequenceHelper';

export interface PromotionTargetInput {
  readonly targetType: PromoTargetType;
  readonly categoryId?: string | null;
  readonly subcategoryId?: string | null;
  readonly productId?: string | null;
  readonly variantId?: string | null;
  readonly requiredQty?: number;
}

export interface SavePromotionInput {
  readonly id?: string;
  readonly name: string;
  readonly description?: string | null;
  readonly promoType: PromoType;
  readonly scopeType: PromoScopeType;
  readonly minQty?: number | null;
  readonly buyQty?: number | null;
  readonly payQty?: number | null;
  readonly bundlePriceCents?: number | null;
  readonly discountBps?: number | null;
  readonly discountCents?: number | null;
  readonly minSubtotalCents?: number;
  readonly priority?: number;
  readonly isStackable?: boolean;
  readonly isAutoApply?: boolean;
  readonly startsAt?: string | null;
  readonly endsAt?: string | null;
  readonly isActive?: boolean;
  readonly targets: readonly PromotionTargetInput[];
}

function toPromotionMutableParams(promo: Promotion): readonly unknown[] {
  return [
    promo.name,
    promo.description,
    promo.promoType,
    promo.scopeType,
    promo.minQty,
    promo.buyQty,
    promo.payQty,
    promo.bundlePriceCents,
    promo.discountBps,
    promo.discountCents,
    promo.minSubtotalCents,
    promo.priority,
    promo.isStackable ? 1 : 0,
    promo.isAutoApply ? 1 : 0,
    promo.startsAt,
    promo.endsAt,
    promo.isActive ? 1 : 0,
    promo.updatedAt,
  ];
}

function buildValidatedPromotionCandidate(
  promotionId: string,
  input: SavePromotionInput,
  createdAt: string,
  updatedAt: string,
): { readonly promo: Promotion; readonly targets: readonly PromotionTarget[] } {
  const promo: Promotion = {
    id: promotionId,
    name: input.name.trim(),
    description: input.description ?? null,
    promoType: input.promoType,
    scopeType: input.scopeType,
    minQty: input.minQty ?? null,
    buyQty: input.buyQty ?? null,
    payQty: input.payQty ?? null,
    bundlePriceCents: input.bundlePriceCents ?? null,
    discountBps: input.discountBps ?? null,
    discountCents: input.discountCents ?? null,
    minSubtotalCents: input.minSubtotalCents ?? 0,
    priority: input.priority ?? 100,
    isStackable: input.isStackable ?? false,
    isAutoApply: input.isAutoApply ?? true,
    startsAt: input.startsAt ?? null,
    endsAt: input.endsAt ?? null,
    isActive: input.isActive ?? true,
    createdAt,
    updatedAt,
  };
  const targets: readonly PromotionTarget[] = input.targets.map((target) => ({
    id: generateEntityId(),
    promotionId,
    targetType: target.targetType,
    categoryId: target.categoryId ?? null,
    subcategoryId: target.subcategoryId ?? null,
    productId: target.productId ?? null,
    variantId: target.variantId ?? null,
    requiredQty: target.requiredQty ?? 1,
  }));
  validatePromotionRule(promo, targets);
  return { promo, targets };
}

async function replacePromotionTargets(
  tx: IDatabaseTransaction,
  promotionId: string,
  targets: readonly PromotionTarget[],
): Promise<void> {
  await tx.execute('DELETE FROM promotion_targets WHERE promotion_id = ?', [promotionId]);
  for (const target of targets) {
    await tx.execute(
      `INSERT INTO promotion_targets (
        id, promotion_id, target_type, category_id, subcategory_id, product_id, variant_id, required_qty
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        target.id,
        promotionId,
        target.targetType,
        target.categoryId,
        target.subcategoryId,
        target.productId,
        target.variantId,
        target.requiredQty,
      ],
    );
  }
}

/**
 * Crea el repositorio parametrizado de promociones y objetivos locales en 3FN.
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @returns Operaciones CRUD validadas para `promotions` y `promotion_targets`.
 * @satisfies RF-32, RF-33, RNF-05
 */
export function createPromotionRepository(db: IDatabaseAdapter, clock: IClock) {
  async function getPromotionById(promotionId: string): Promise<PromotionWithTargets | null> {
    const promoRows = await db.query<PromotionDbRow>('SELECT * FROM promotions WHERE id = ?', [
      promotionId,
    ]);
    const promoRow = promoRows[0];
    if (!promoRow) {
      return null;
    }
    const targetRows = await db.query<PromotionTargetDbRow>(
      'SELECT * FROM promotion_targets WHERE promotion_id = ?',
      [promotionId],
    );
    return {
      ...mapPromotionRow(promoRow),
      targets: targetRows.map(mapPromotionTargetRow),
    };
  }

  async function listPromotions(onlyActive = false): Promise<readonly PromotionWithTargets[]> {
    const sql = onlyActive
      ? 'SELECT * FROM promotions WHERE is_active = 1 ORDER BY priority ASC, name ASC'
      : 'SELECT * FROM promotions ORDER BY priority ASC, name ASC';
    const [promoRows, targetRows] = await Promise.all([
      db.query<PromotionDbRow>(sql),
      db.query<PromotionTargetDbRow>('SELECT * FROM promotion_targets'),
    ]);

    const targetsByPromo = new Map<string, PromotionTarget[]>();
    for (const row of targetRows) {
      const mapped = mapPromotionTargetRow(row);
      const list = targetsByPromo.get(mapped.promotionId);
      if (list) {
        list.push(mapped);
      } else {
        targetsByPromo.set(mapped.promotionId, [mapped]);
      }
    }

    return promoRows.map((row) => ({
      ...mapPromotionRow(row),
      targets: targetsByPromo.get(row.id) ?? [],
    }));
  }

  async function createPromotion(input: SavePromotionInput): Promise<PromotionWithTargets> {
    const promotionId = input.id ?? generateEntityId();
    const nowIso = clock.nowIso();
    const { promo, targets } = buildValidatedPromotionCandidate(promotionId, input, nowIso, nowIso);

    await db.runTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO promotions (
          id, name, description, promo_type, scope_type, min_qty, buy_qty, pay_qty,
          bundle_price_cents, discount_bps, discount_cents, min_subtotal_cents, priority,
          is_stackable, is_auto_apply, starts_at, ends_at, is_active, updated_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [promo.id, ...toPromotionMutableParams(promo), promo.createdAt],
      );
      await replacePromotionTargets(tx, promo.id, targets);
    });

    const created = await getPromotionById(promotionId);
    return created!;
  }

  async function updatePromotion(
    promotionId: string,
    input: SavePromotionInput,
  ): Promise<PromotionWithTargets> {
    const existing = await getPromotionById(promotionId);
    if (!existing) {
      throw new AppError('PROMOTION_NOT_FOUND', `No existe la promoción "${promotionId}".`);
    }
    const updatedAt = clock.nowIso();
    const { promo, targets } = buildValidatedPromotionCandidate(
      promotionId,
      input,
      existing.createdAt,
      updatedAt,
    );

    await db.runTransaction(async (tx) => {
      await tx.execute(
        `UPDATE promotions
         SET name = ?, description = ?, promo_type = ?, scope_type = ?, min_qty = ?,
             buy_qty = ?, pay_qty = ?, bundle_price_cents = ?, discount_bps = ?,
             discount_cents = ?, min_subtotal_cents = ?, priority = ?, is_stackable = ?,
             is_auto_apply = ?, starts_at = ?, ends_at = ?, is_active = ?, updated_at = ?
         WHERE id = ?`,
        [...toPromotionMutableParams(promo), promotionId],
      );
      await replacePromotionTargets(tx, promotionId, targets);
    });

    const updated = await getPromotionById(promotionId);
    return updated!;
  }

  async function deletePromotion(promotionId: string): Promise<void> {
    const result = await db.execute('DELETE FROM promotions WHERE id = ?', [promotionId]);
    if (result.changes === 0) {
      throw new AppError('PROMOTION_NOT_FOUND', `No existe la promoción "${promotionId}".`);
    }
  }

  return {
    createPromotion,
    updatePromotion,
    getPromotionById,
    listPromotions,
    deletePromotion,
  };
}
