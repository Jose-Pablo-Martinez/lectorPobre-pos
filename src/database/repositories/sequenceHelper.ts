/**
 * @file sequenceHelper.ts
 * @description Generación determinista de UUIDs (`crypto.randomUUID`), folios monotónicos
 * (`LP-`, `ENT-`, `REM-`, `LIQ-`) y registro append-only compartido en `inventory_movements`.
 * @satisfies RF-01, RF-02, RF-08, RF-13, RF-14, RF-23, RF-28, RF-29, RF-30
 */
import { AppError, type MovementType } from '@/core/domain';
import type { IDatabaseTransaction } from '@/core/ports';
import { MAX_VARIANT_STOCK } from '@/core/services/stockRules';

/** Claves oficiales de secuencias monotónicas en `app_settings`. */
export const FOLIO_SETTING_KEYS = {
  ticket: 'last_ticket_seq',
  inventoryNote: 'last_inventory_note_seq',
  settlement: 'last_settlement_seq',
} as const;

/** Clave en `app_settings` para el consecutivo visible de tickets por sesión activa. */
export const SESSION_TICKET_SEQ_KEY = 'current_session_ticket_seq';

export type FolioSettingKey = (typeof FOLIO_SETTING_KEYS)[keyof typeof FOLIO_SETTING_KEYS];
export type FolioPrefix = 'LP' | 'ENT' | 'REM' | 'LIQ';

const FOLIO_PAD_LENGTH = 4;
const ISO_DATE_PREFIX_LENGTH = 10;

/** Datos normalizados para registrar un movimiento inmutable en el Kardex (`inventory_movements`). */
export interface AppendInventoryMovementInput {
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

/**
 * Verifica que el stock resultante no supere el límite máximo permitido (`MAX_VARIANT_STOCK`).
 *
 * @param stockAfter - Existencia proyectada tras el movimiento.
 * @throws {AppError} `INVALID_AMOUNT` si excede el tope máximo del sistema.
 */
export function assertStockWithinMax(stockAfter: number): void {
  if (stockAfter > MAX_VARIANT_STOCK) {
    throw new AppError(
      'INVALID_AMOUNT',
      `El stock resultante (${stockAfter}) supera el límite de ${MAX_VARIANT_STOCK}.`,
    );
  }
}

/**
 * Genera un identificador único criptográfico (`UUID v4`) sin usar `Math.random()`.
 *
 * @returns Cadena UUID v4 lista para llave primaria SQLite.
 */
export function generateEntityId(): string {
  return crypto.randomUUID();
}

/**
 * Inserta una entrada inmutable en `inventory_movements` reutilizada por catálogo, ajustes,
 * confirmación/cancelación de tickets y entradas/terceros para evitar duplicación SQL.
 *
 * @param tx - Transacción SQLite activa.
 * @param entry - Datos del movimiento calculados atómicamente.
 * @returns Identificador UUID generado para el movimiento.
 * @satisfies RF-01, RF-02, RF-13, RF-14, RF-28
 */
export async function appendInventoryMovement(
  tx: IDatabaseTransaction,
  entry: AppendInventoryMovementInput,
): Promise<string> {
  const movementId = generateEntityId();
  await tx.execute(
    `INSERT INTO inventory_movements (
      id, variant_id, movement_type, quantity_delta, stock_before, stock_after,
      reference_type, reference_id, reason, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      movementId,
      entry.variantId,
      entry.movementType,
      entry.quantityDelta,
      entry.stockBefore,
      entry.stockAfter,
      entry.referenceType,
      entry.referenceId,
      entry.reason,
      entry.createdAt,
    ],
  );
  return movementId;
}

/**
 * Incrementa atómicamente el contador en `app_settings` dentro de `BEGIN IMMEDIATE` y construye
 * el siguiente folio único `<PREFIX>-YYYYMMDD-XXXX` sin reutilizar números tras purgas.
 *
 * @param tx - Transacción SQLite activa.
 * @param settingKey - Llave en `app_settings` (`last_ticket_seq`, `last_inventory_note_seq`, `last_settlement_seq`).
 * @param prefix - Prefijo del documento (`LP`, `ENT`, `REM`, `LIQ`).
 * @param nowIso - Fecha/hora UTC proveniente de `IClock`.
 * @returns Folio monotónico legible e irrepetible.
 * @throws {AppError} `MIGRATION_FAILED` si falta la semilla de secuencia en `app_settings`.
 * @satisfies RF-08, RF-23, RF-28
 */
export async function nextMonotonicFolio(
  tx: IDatabaseTransaction,
  settingKey: FolioSettingKey,
  prefix: FolioPrefix,
  nowIso: string,
): Promise<string> {
  const updated = await tx.execute(
    'UPDATE app_settings SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT), updated_at = ? WHERE key = ?',
    [nowIso, settingKey],
  );
  if (updated.changes === 0) {
    throw new AppError(
      'MIGRATION_FAILED',
      `Falta el contador monotónico "${settingKey}" en app_settings.`,
    );
  }
  const rows = await tx.query<{ readonly value: string }>(
    'SELECT value FROM app_settings WHERE key = ?',
    [settingKey],
  );
  const seqValue = rows[0]!.value;
  const datePart = nowIso.slice(0, ISO_DATE_PREFIX_LENGTH).replaceAll('-', '');
  const paddedSeq = seqValue.padStart(FOLIO_PAD_LENGTH, '0');
  return `${prefix}-${datePart}-${paddedSeq}`;
}

/**
 * Incrementa atómicamente el consecutivo visible de tickets dentro de la sesión activa
 * (`Ticket #1`, `Ticket #2`, ...), independiente del folio contable global `LP-YYYYMMDD-XXXX`.
 *
 * @param tx - Transacción SQLite activa.
 * @param nowIso - Fecha/hora UTC proveniente de `IClock`.
 * @returns Número consecutivo positivo asignado dentro de la jornada actual.
 * @satisfies RF-08, RF-18
 */
export async function nextSessionTicketNumber(
  tx: IDatabaseTransaction,
  nowIso: string,
): Promise<number> {
  await tx.execute(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, '1', ?)
     ON CONFLICT(key) DO UPDATE SET
       value = CAST(CAST(value AS INTEGER) + 1 AS TEXT),
       updated_at = excluded.updated_at`,
    [SESSION_TICKET_SEQ_KEY, nowIso],
  );
  const rows = await tx.query<{ readonly value: string }>(
    'SELECT value FROM app_settings WHERE key = ?',
    [SESSION_TICKET_SEQ_KEY],
  );
  return Number(rows[0]!.value);
}

/**
 * Reinicia a `0` el contador visible de tickets por sesión al cerrar la jornada y abrir la
 * siguiente, para que la nueva sesión arranque en `Ticket #1` sin reutilizar folios globales.
 *
 * @param tx - Transacción SQLite activa.
 * @param nowIso - Fecha/hora UTC proveniente de `IClock`.
 * @satisfies RF-08, RF-18
 */
export async function resetSessionTicketNumber(
  tx: IDatabaseTransaction,
  nowIso: string,
): Promise<void> {
  await tx.execute(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, '0', ?)
     ON CONFLICT(key) DO UPDATE SET
       value = '0',
       updated_at = excluded.updated_at`,
    [SESSION_TICKET_SEQ_KEY, nowIso],
  );
}
