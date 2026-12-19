/**
 * @file capacitorSqliteHelpers.ts
 * @description Fachadas tipadas y helpers puros de normalización/validación SQLite para
 * `CapacitorSqliteAdapter` sin exponer detalles internos de `@capacitor-community/sqlite`.
 * @satisfies RF-25, RNF-03, RNF-07, RNF-10
 */
import type { Encoding } from '@capacitor/filesystem';
import { AppError } from '@/core/domain';
import { extractErrorMessage } from '@/platform/platformBinaryHelpers';

/** Respuesta mínima de cambios devuelta por `run` / `execute` en Capacitor SQLite. */
export interface CapacitorChangesResult {
  readonly changes?: {
    readonly changes?: number;
    readonly lastId?: number;
  };
}

/** Fachada mínima inyectable del plugin `@capacitor-community/sqlite`. */
export interface CapacitorSqlitePluginFacade {
  createConnection(options: {
    database: string;
    version: number;
    encrypted: boolean;
    mode: string;
    readonly: boolean;
  }): Promise<void>;
  closeConnection(options: { database: string; readonly: boolean }): Promise<void>;
  open(options: { database: string; readonly: boolean }): Promise<void>;
  close(options: { database: string; readonly: boolean }): Promise<void>;
  isDBOpen(options: { database: string; readonly: boolean }): Promise<{ result?: boolean }>;
  query(options: {
    database: string;
    statement: string;
    values: unknown[];
  }): Promise<{ values?: unknown[] }>;
  run(options: {
    database: string;
    statement: string;
    values: unknown[];
    transaction: boolean;
  }): Promise<CapacitorChangesResult>;
  execute(options: {
    database: string;
    statements: string;
    transaction: boolean;
  }): Promise<CapacitorChangesResult>;
  beginTransaction(options: { database: string; readonly: boolean }): Promise<unknown>;
  commitTransaction(options: { database: string; readonly: boolean }): Promise<unknown>;
  rollbackTransaction(options: { database: string; readonly: boolean }): Promise<unknown>;
  getUrl(options: { database: string; readonly: boolean }): Promise<{ url?: string }>;
  deleteDatabase(options: { database: string; readonly: boolean }): Promise<void>;
}

/** Fachada mínima de `@capacitor/filesystem` requerida para respaldo y restauración `.db`. */
export interface SqliteFilesystemFacade {
  readFile(options: { path: string; encoding?: Encoding }): Promise<{ data: string | Blob }>;
  writeFile(options: {
    path: string;
    data: string;
    directory?: string;
    encoding?: Encoding;
    recursive?: boolean;
  }): Promise<{ uri: string }>;
  deleteFile(options: { path: string; directory?: string }): Promise<void>;
  getUri(options: { path: string; directory: string }): Promise<{ uri: string }>;
}

/**
 * Normaliza el nombre físico de archivo `.db` al identificador lógico usado por Capacitor SQLite,
 * preservando el aislamiento entre `lectorpobre_prod` y `lectorpobre_demo`.
 *
 * @param dbName - Nombre de base de datos solicitado (p. ej. `lectorpobre_prod.db`).
 * @returns Nombre lógico sin extensión duplicada `SQLite.db` / `.db`.
 * @satisfies RC-07, RNF-07
 */
export function normalizeCapacitorDbName(dbName: string): string {
  const trimmed = dbName.trim();
  if (trimmed.endsWith('SQLite.db')) {
    return trimmed.slice(0, -'SQLite.db'.length);
  }
  if (trimmed.endsWith('.db')) {
    return trimmed.slice(0, -'.db'.length);
  }
  return trimmed;
}

/**
 * Convierte la URL devuelta por `getUrl()` en una ruta utilizable por `Filesystem`.
 *
 * @param rawUrl - URL entregada por `@capacitor-community/sqlite`.
 * @returns Ruta normalizada sin prefijos vacíos.
 * @satisfies RF-25
 */
export function resolveSqliteDbPathFromUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    throw new AppError(
      'BACKUP_CORRUPTED',
      'No se pudo determinar la ruta física de la base de datos activa.',
    );
  }
  return trimmed.startsWith('file://') ? trimmed : `file://${trimmed}`;
}

/**
 * Extrae el valor numérico `user_version` desde la primera fila devuelta por `PRAGMA user_version`.
 *
 * @param rows - Filas devueltas por la consulta SQLite.
 * @returns Entero no negativo con la versión actual del esquema.
 * @satisfies RNF-07
 */
export function readUserVersionFromRows(rows: readonly Record<string, unknown>[]): number {
  const firstRow = rows[0];
  if (!firstRow) {
    return 0;
  }
  const value = firstRow.user_version ?? Object.values(firstRow)[0] ?? 0;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

/**
 * Verifica integridad estructural, versión de esquema y tabla núcleo `app_settings` sobre una
 * conexión de validación antes de reemplazar la base de datos productiva (`BACKUP_CORRUPTED`).
 *
 * @param plugin - Fachada SQLite.
 * @param tempDbName - Nombre lógico de la base temporal de validación.
 * @throws {AppError} `BACKUP_CORRUPTED` si cualquiera de las validaciones falla.
 * @satisfies RF-25, RNF-07
 */
export async function validateCandidateSqliteConnection(
  plugin: CapacitorSqlitePluginFacade,
  tempDbName: string,
): Promise<void> {
  const integrityResult = await plugin.query({
    database: tempDbName,
    statement: 'PRAGMA integrity_check;',
    values: [],
  });
  const integrityRow = (integrityResult.values?.[0] ?? {}) as Record<string, unknown>;
  const integrityValue = integrityRow.integrity_check ?? Object.values(integrityRow)[0];

  const versionResult = await plugin.query({
    database: tempDbName,
    statement: 'PRAGMA user_version;',
    values: [],
  });
  const userVersion = readUserVersionFromRows(
    (versionResult.values ?? []) as readonly Record<string, unknown>[],
  );

  const tableResult = await plugin.query({
    database: tempDbName,
    statement: "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'app_settings';",
    values: [],
  });
  const hasAppSettings = (tableResult.values?.length ?? 0) > 0;

  if (integrityValue !== 'ok' || userVersion < 1 || !hasAppSettings) {
    throw new AppError(
      'BACKUP_CORRUPTED',
      'El respaldo no supera PRAGMA integrity_check o no pertenece a Lector Pobre POS.',
    );
  }
}

/**
 * Elimina de forma segura un archivo temporal ignorando si ya no existe.
 *
 * @param filesystem - Fachada de sistema de archivos.
 * @param path - Ruta o nombre de archivo a eliminar.
 * @param directory - Directorio base opcional de Capacitor `Directory`.
 * @satisfies RF-25
 */
export async function removeFileSafely(
  filesystem: SqliteFilesystemFacade,
  path: string,
  directory?: string,
): Promise<void> {
  try {
    await filesystem.deleteFile(directory ? { path, directory } : { path });
  } catch {
    // Los sidecars WAL/SHM o temporales pueden no existir según el estado previo del motor.
  }
}

/**
 * Convierte un fallo de lectura/escritura en `BACKUP_CORRUPTED` conservando errores `AppError`.
 *
 * @param error - Excepción original.
 * @param fallbackMessage - Mensaje contextual en español.
 * @returns Instancia `AppError` tipada.
 * @satisfies RF-25
 */
export function wrapBackupError(error: unknown, fallbackMessage: string): AppError {
  if (error instanceof AppError) {
    return error;
  }
  return new AppError(
    'BACKUP_CORRUPTED',
    `${fallbackMessage} (${extractErrorMessage(error)})`,
    error,
  );
}
