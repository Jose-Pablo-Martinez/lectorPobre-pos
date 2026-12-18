/**
 * @file inventory.ts
 * @description Entidades del Kardex histórico (`inventory_movements`) con los 10 tipos exactos
 * de movimiento y contratos de ajuste manual por variante.
 * @satisfies RF-01, RF-02, RF-13, RF-14, RF-28, RF-29
 */

/** Catálogo estricto de los 10 valores `CHECK (movement_type IN (...))` en `inventory_movements`. */
export const MOVEMENT_TYPES = [
  'ticket_sale',
  'ticket_cancel_restore',
  'ticket_cancel_no_restore',
  'restock',
  'manual_adjust',
  'csv_import',
  'initial_load',
  'partner_consignment_out',
  'partner_consignment_return',
  'partner_wholesale_out',
] as const;

export type MovementType = (typeof MOVEMENT_TYPES)[number];

/** Registro inmutable append-only de auditoría por variante en el Kardex (`inventory_movements`). */
export interface InventoryMovement {
  readonly id: string;
  readonly variantId: string;
  readonly movementType: MovementType;
  readonly quantityDelta: number;
  readonly stockBefore: number;
  readonly stockAfter: number;
  readonly referenceType: string | null;
  readonly referenceId: string | null;
  readonly reason: string | null;
  readonly createdAt: string;
}

/** Solicitud de ajuste o reposición manual de existencias sobre una variante específica (`RF-02`). */
export interface StockAdjustInput {
  readonly variantId: string;
  readonly quantityDelta: number;
  readonly movementType: Extract<MovementType, 'restock' | 'manual_adjust'>;
  readonly reason: string;
}
