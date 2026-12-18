/**
 * @file syncRowMappers.ts
 * @description Mapeador puro SQLite -> dominio para la bitácora de auditoría CSV (`sync_logs`),
 * separado de `partnerRowMappers.ts` para mantener alta cohesión por dominio.
 * @satisfies RF-03, RF-04
 */
export type SyncLogDirection = 'import' | 'export';
export type SyncLogMode = 'set' | 'delta' | 'bootstrap_upsert';
export type SyncLogStatus = 'preview' | 'success' | 'partial' | 'failed';

/** Registro persistido de auditoría de sincronización CSV (`sync_logs`). */
export interface SyncLogRecord {
  readonly id: string;
  readonly direction: SyncLogDirection;
  readonly mode: SyncLogMode;
  readonly fileName: string;
  readonly fileSha256: string | null;
  readonly idempotencyKey: string | null;
  readonly rowsTotal: number;
  readonly rowsCreated: number;
  readonly rowsUpdated: number;
  readonly rowsSkipped: number;
  readonly rowsFailed: number;
  readonly status: SyncLogStatus;
  readonly summaryJson: string | null;
  readonly createdAt: string;
}

export interface SyncLogDbRow {
  readonly id: string;
  readonly direction: SyncLogDirection;
  readonly mode: SyncLogMode;
  readonly file_name: string;
  readonly file_sha256: string | null;
  readonly idempotency_key: string | null;
  readonly rows_total: number;
  readonly rows_created: number;
  readonly rows_updated: number;
  readonly rows_skipped: number;
  readonly rows_failed: number;
  readonly status: SyncLogStatus;
  readonly summary_json: string | null;
  readonly created_at: string;
}

/** Convierte una fila `sync_logs` a registro tipado. */
export function mapSyncLogRow(row: SyncLogDbRow): SyncLogRecord {
  return {
    id: row.id,
    direction: row.direction,
    mode: row.mode,
    fileName: row.file_name,
    fileSha256: row.file_sha256,
    idempotencyKey: row.idempotency_key,
    rowsTotal: row.rows_total,
    rowsCreated: row.rows_created,
    rowsUpdated: row.rows_updated,
    rowsSkipped: row.rows_skipped,
    rowsFailed: row.rows_failed,
    status: row.status,
    summaryJson: row.summary_json,
    createdAt: row.created_at,
  };
}
