/**
 * @file CapacitorSqliteAdapter.ts
 * @description Adaptador nativo de SQLite 3 sobre `@capacitor-community/sqlite` para Android/XPPen.
 * Aplica `PRAGMA auto_vacuum = INCREMENTAL` antes de `WAL` en BD nuevas y valida integridad
 * antes de restaurar respaldos `.db`.
 * @satisfies RF-24, RF-25, RNF-03, RNF-06, RNF-07, RNF-10
 */
import { CapacitorSQLite } from '@capacitor-community/sqlite';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { AppError } from '@/core/domain';
import type { IDatabaseAdapter, IDatabaseTransaction, SqlRunResult } from '@/core/ports';
import {
  assertValidUserVersionInteger,
  base64ToUint8Array,
  hasValidSqliteHeader,
  sanitizePathSegment,
  uint8ArrayToBase64,
} from '@/platform/platformBinaryHelpers';
import {
  type CapacitorSqlitePluginFacade,
  type SqliteFilesystemFacade,
  normalizeCapacitorDbName,
  readUserVersionFromRows,
  removeFileSafely,
  resolveSqliteDbPathFromUrl,
  validateCandidateSqliteConnection,
  wrapBackupError,
} from './capacitorSqliteHelpers';

const BACKUP_VALIDATION_DB = 'lp_restore_check';
const DEFAULT_BACKUP_FILE_NAME = 'lectorpobre-pos-backup.db';

/** Dependencias inyectables opcionales para facilitar pruebas unitarias sin hardware. */
export interface CapacitorSqliteAdapterDeps {
  readonly plugin?: CapacitorSqlitePluginFacade;
  readonly filesystem?: SqliteFilesystemFacade;
}

/** Implementación nativa Android de `IDatabaseAdapter` usando `@capacitor-community/sqlite`. */
export class CapacitorSqliteAdapter implements IDatabaseAdapter {
  private readonly plugin: CapacitorSqlitePluginFacade;
  private readonly filesystem: SqliteFilesystemFacade;
  private activeDbName: string | null = null;

  constructor(deps: CapacitorSqliteAdapterDeps = {}) {
    this.plugin = deps.plugin ?? (CapacitorSQLite as unknown as CapacitorSqlitePluginFacade);
    this.filesystem = deps.filesystem ?? (Filesystem as unknown as SqliteFilesystemFacade);
  }

  private requireDbName(): string {
    if (!this.activeDbName) {
      throw new AppError('MIGRATION_FAILED', 'La conexión SQLite nativa aún no ha sido abierta.');
    }
    return this.activeDbName;
  }

  private async ensureConnectionOpened(dbName: string): Promise<void> {
    const isOpen = await this.plugin.isDBOpen({ database: dbName, readonly: false });
    if (isOpen.result) {
      return;
    }
    try {
      await this.plugin.createConnection({
        database: dbName,
        version: 1,
        encrypted: false,
        mode: 'no-encryption',
        readonly: false,
      });
    } catch {
      // Puede existir una conexión cerrada reutilizable en el registro nativo del plugin.
    }
    await this.plugin.open({ database: dbName, readonly: false });
  }

  private async applyInitialPragmas(dbName: string): Promise<void> {
    const versionRows = await this.plugin.query({
      database: dbName,
      statement: 'PRAGMA user_version;',
      values: [],
    });
    const currentVersion = readUserVersionFromRows(
      (versionRows.values ?? []) as readonly Record<string, unknown>[],
    );
    if (currentVersion === 0) {
      // Orden crítico (§5.1): auto_vacuum INCREMENTAL debe fijarse antes de WAL y fuera de transacción.
      await this.plugin.execute({
        database: dbName,
        statements: 'PRAGMA auto_vacuum = INCREMENTAL;',
        transaction: false,
      });
    }
    await this.plugin.execute({
      database: dbName,
      statements:
        'PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;',
      transaction: false,
    });
  }

  public async open(dbName: string): Promise<void> {
    if (this.activeDbName) {
      await this.close();
    }
    const normalized = normalizeCapacitorDbName(dbName);
    await this.ensureConnectionOpened(normalized);
    await this.applyInitialPragmas(normalized);
    this.activeDbName = normalized;
  }

  public async close(): Promise<void> {
    if (!this.activeDbName) {
      return;
    }
    const dbName = this.activeDbName;
    this.activeDbName = null;
    await this.plugin.close({ database: dbName, readonly: false });
    await this.plugin.closeConnection({ database: dbName, readonly: false });
  }

  public async query<T = Record<string, unknown>>(
    sql: string,
    params: readonly unknown[] = [],
  ): Promise<T[]> {
    const database = this.requireDbName();
    const result = await this.plugin.query({
      database,
      statement: sql,
      values: [...params],
    });
    return (result.values ?? []) as T[];
  }

  public async execute(sql: string, params: readonly unknown[] = []): Promise<SqlRunResult> {
    const database = this.requireDbName();
    const result = await this.plugin.run({
      database,
      statement: sql,
      values: [...params],
      transaction: false,
    });
    return {
      changes: result.changes?.changes ?? 0,
      lastInsertRowId: result.changes?.lastId,
    };
  }

  public async runTransaction<T>(work: (tx: IDatabaseTransaction) => Promise<T>): Promise<T> {
    const database = this.requireDbName();
    await this.plugin.beginTransaction({ database, readonly: false });
    const tx: IDatabaseTransaction = {
      query: (sql, params) => this.query(sql, params),
      execute: (sql, params) => this.execute(sql, params),
    };
    try {
      const outcome = await work(tx);
      await this.plugin.commitTransaction({ database, readonly: false });
      return outcome;
    } catch (error) {
      try {
        await this.plugin.rollbackTransaction({ database, readonly: false });
      } catch {
        // Preservar el error de negocio original si la transacción ya fue abortada por SQLite.
      }
      throw error;
    }
  }

  public async getUserVersion(): Promise<number> {
    const rows = await this.query<Record<string, unknown>>('PRAGMA user_version;');
    return readUserVersionFromRows(rows);
  }

  public async setUserVersion(version: number): Promise<void> {
    assertValidUserVersionInteger(version);
    const database = this.requireDbName();
    await this.plugin.execute({
      database,
      statements: `PRAGMA user_version = ${version};`,
      transaction: false,
    });
  }

  public async checkpointWalTruncate(): Promise<void> {
    const database = this.requireDbName();
    await this.plugin.execute({
      database,
      statements: 'PRAGMA wal_checkpoint(TRUNCATE);',
      transaction: false,
    });
  }

  public async exportDatabaseFile(targetFileName: string): Promise<string> {
    const database = this.requireDbName();
    await this.checkpointWalTruncate();
    const { url } = await this.plugin.getUrl({ database, readonly: false });
    const dbPath = resolveSqliteDbPathFromUrl(url ?? '');
    const rawFile = await this.filesystem.readFile({ path: dbPath });
    const base64Data = typeof rawFile.data === 'string' ? rawFile.data : '';
    if (base64Data.length === 0) {
      throw new AppError(
        'BACKUP_CORRUPTED',
        'No fue posible leer los bytes de la base de datos para generar el respaldo.',
      );
    }
    const safeName = sanitizePathSegment(targetFileName, DEFAULT_BACKUP_FILE_NAME);
    const exportPath = `backups/${safeName}`;
    await this.filesystem.writeFile({
      path: exportPath,
      data: base64Data,
      directory: Directory.Cache,
      recursive: true,
    });
    const { uri } = await this.filesystem.getUri({
      path: exportPath,
      directory: Directory.Cache,
    });
    return uri;
  }

  private async verifyBackupPayload(base64Data: string, bytes: Uint8Array): Promise<void> {
    if (!hasValidSqliteHeader(bytes)) {
      throw new AppError(
        'BACKUP_CORRUPTED',
        'El archivo seleccionado no tiene una cabecera SQLite 3 válida.',
      );
    }
    await this.ensureConnectionOpened(BACKUP_VALIDATION_DB);
    try {
      const { url } = await this.plugin.getUrl({ database: BACKUP_VALIDATION_DB, readonly: false });
      const validationDbPath = resolveSqliteDbPathFromUrl(url ?? '');
      await this.plugin.close({ database: BACKUP_VALIDATION_DB, readonly: false });
      await removeFileSafely(this.filesystem, `${validationDbPath}-wal`);
      await removeFileSafely(this.filesystem, `${validationDbPath}-shm`);
      await this.filesystem.writeFile({ path: validationDbPath, data: base64Data });
      await this.plugin.open({ database: BACKUP_VALIDATION_DB, readonly: false });
      await validateCandidateSqliteConnection(this.plugin, BACKUP_VALIDATION_DB);
    } finally {
      await removeFileSafely(this.filesystem, `${BACKUP_VALIDATION_DB}SQLite.db`);
      try {
        await this.plugin.deleteDatabase({ database: BACKUP_VALIDATION_DB, readonly: false });
      } catch {
        // El cierre seguro evita fugas si el archivo temporal no llegó a inicializarse.
      }
      try {
        await this.plugin.closeConnection({ database: BACKUP_VALIDATION_DB, readonly: false });
      } catch {
        // Conexión ya liberada.
      }
    }
  }

  public async validateAndRestoreDatabase(sourcePath: string): Promise<void> {
    const previousDbName = this.requireDbName();
    let base64Data: string;
    try {
      const fileData = await this.filesystem.readFile({ path: sourcePath });
      base64Data = typeof fileData.data === 'string' ? fileData.data : '';
      const bytes = base64ToUint8Array(base64Data);
      await this.verifyBackupPayload(uint8ArrayToBase64(bytes), bytes);
    } catch (error) {
      throw wrapBackupError(error, 'El respaldo seleccionado no pudo validarse.');
    }

    const { url } = await this.plugin.getUrl({ database: previousDbName, readonly: false });
    const targetPath = resolveSqliteDbPathFromUrl(url ?? '');
    await this.close();
    await removeFileSafely(this.filesystem, `${targetPath}-wal`);
    await removeFileSafely(this.filesystem, `${targetPath}-shm`);
    await this.filesystem.writeFile({ path: targetPath, data: base64Data });
    await this.open(previousDbName);
  }
}
