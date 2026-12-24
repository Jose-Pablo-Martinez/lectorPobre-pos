/**
 * @file inventoryRepository.ts
 * @description Repositorio ACID de ajustes manuales y reposiciones de existencias por variante
 * con guardia contra existencias negativas y bitácora append-only en `inventory_movements`.
 * @satisfies RF-02, RNF-05, RNF-06, RNF-07
 */
import { AppError } from '@/core/domain';
import type { InventoryMovement, MovementType, StockAdjustInput } from '@/core/domain';
import type { IClock, IDatabaseAdapter } from '@/core/ports';
import { type InventoryMovementDbRow, mapInventoryMovementRow } from './catalogRowMappers';
import { appendInventoryMovement, assertStockWithinMax } from './sequenceHelper';

/** Filtros y paginación parametrizados para consultar el Kardex de una variante. */
export interface ListMovementsOptions {
  readonly limit?: number;
  readonly offset?: number;
  readonly movementTypes?: readonly MovementType[];
  readonly fromIso?: string;
}

function validateStockAdjustInput(input: StockAdjustInput): string {
  const cleanReason = input.reason.trim();
  if (cleanReason.length === 0) {
    throw new AppError('INVALID_AMOUNT', 'El ajuste de inventario requiere un motivo.');
  }
  if (!Number.isSafeInteger(input.quantityDelta) || input.quantityDelta === 0) {
    throw new AppError(
      'INVALID_AMOUNT',
      'La variación de stock debe ser un entero distinto de cero.',
    );
  }
  if (input.movementType === 'restock' && input.quantityDelta < 0) {
    throw new AppError('INVALID_AMOUNT', 'Una reposición (restock) requiere cantidad positiva.');
  }
  return cleanReason;
}

/**
 * Crea el repositorio parametrizado del Kardex y ajustes manuales por variante.
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @returns Operaciones ACID de ajuste y consulta histórica de movimientos.
 * @satisfies RF-02, RNF-05, RNF-06
 */
export function createInventoryRepository(db: IDatabaseAdapter, clock: IClock) {
  async function adjustVariantStock(input: StockAdjustInput): Promise<InventoryMovement> {
    const cleanReason = validateStockAdjustInput(input);
    const nowIso = clock.nowIso();

    const movement = await db.runTransaction(async (tx) => {
      const currentRows = await tx.query<{ readonly stock: number }>(
        'SELECT stock FROM product_variants WHERE id = ?',
        [input.variantId],
      );
      const current = currentRows[0];
      if (!current) {
        throw new AppError('VARIANT_NOT_FOUND', `No existe la variante "${input.variantId}".`);
      }

      const stockAfter = current.stock + input.quantityDelta;
      if (stockAfter < 0) {
        throw new AppError(
          'INSUFFICIENT_STOCK',
          `Stock insuficiente para descontar ${Math.abs(input.quantityDelta)} unidades.`,
        );
      }
      assertStockWithinMax(stockAfter);

      await tx.execute(
        'UPDATE product_variants SET stock = stock + ?, updated_at = ? WHERE id = ? AND stock + ? >= 0',
        [input.quantityDelta, nowIso, input.variantId, input.quantityDelta],
      );

      const movementId = await appendInventoryMovement(tx, {
        variantId: input.variantId,
        movementType: input.movementType,
        quantityDelta: input.quantityDelta,
        stockBefore: current.stock,
        stockAfter,
        referenceType: 'manual',
        referenceId: null,
        reason: cleanReason,
        createdAt: nowIso,
      });

      const inserted = await tx.query<InventoryMovementDbRow>(
        'SELECT * FROM inventory_movements WHERE id = ?',
        [movementId],
      );
      return mapInventoryMovementRow(inserted[0]!);
    });
    return movement;
  }

  async function listMovementsByVariant(
    variantId: string,
    optionsOrLimit: number | ListMovementsOptions = 100,
  ): Promise<readonly InventoryMovement[]> {
    const opts: ListMovementsOptions =
      typeof optionsOrLimit === 'number' ? { limit: optionsOrLimit } : optionsOrLimit;
    const limit = opts.limit ?? 100;
    const offset = opts.offset ?? 0;

    const clauses: string[] = ['variant_id = ?'];
    const params: unknown[] = [variantId];

    if (opts.movementTypes && opts.movementTypes.length > 0) {
      const placeholders = opts.movementTypes.map(() => '?').join(', ');
      clauses.push(`movement_type IN (${placeholders})`);
      params.push(...opts.movementTypes);
    }

    const fromIso = opts.fromIso?.trim() ?? '';
    if (fromIso.length > 0) {
      clauses.push('created_at >= ?');
      params.push(fromIso);
    }

    params.push(limit, offset);
    const sql = `SELECT * FROM inventory_movements WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`;
    const rows = await db.query<InventoryMovementDbRow>(sql, params);
    return rows.map(mapInventoryMovementRow);
  }

  return {
    adjustVariantStock,
    listMovementsByVariant,
  };
}
