/**
 * @file WebSqlJsDatabaseAdapter.ts
 * @description Adaptador Web de SQLite 3 sobre `sql.js` con binario WASM 100 % local
 * (`/wasm/sql-wasm.wasm`, cero CDN) y persistencia en IndexedDB aislada por `dbName`.
 * @satisfies RF-24, RF-25, RNF-01, RNF-03, RNF-06, RNF-07, RNF-10
 */
import initSqlJs, { type BindParams, type Database, type SqlJsStatic } from 'sql.js';
import { AppError } from '@/core/domain';
import type { IDatabaseAdapter, IDatabaseTransaction, SqlRunResult } from '@/core/ports';
import {
  assertValidUserVersionInteger,
  hasValidSqliteHeader,
  sanitizePathSegment,
} from '@/platform/platformBinaryHelpers';
import { type DatabaseBlobStore, IndexedDbBlobStore } from './indexedDbBlobStore';
import { readWebBlob, registerWebBlob } from './webBlobRegistry';

/** Dependencias inyectables opcionales para cargar WASM local o store en memoria en tests. */
export interface WebSqlJsDatabaseAdapterDeps {
  readonly blobStore?: DatabaseBlobStore;
  readonly wasmBinary?: ArrayBuffer;
  readonly locateWasmFile?: (fileName: string) => string;
}

function defaultLocateWasmFile(): string {
  const baseUrl = import.meta.env.BASE_URL ?? '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}wasm/sql-wasm.wasm`;
}

function toBindParams(params: readonly unknown[]): BindParams {
  return params.map((value) => {
    if (value === undefined) {
      return null;
    }
    if (typeof value === 'boolean') {
      return value ? 1 : 0;
    }
    return value as string | number | Uint8Array | null;
  });
}

function readScalarInteger(db: Database, sql: string): number {
  const result = db.exec(sql);
  const rawValue = result[0]?.values[0]?.[0];
  const parsed = Number(rawValue ?? 0);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function assertValidBackupDatabase(sqlJs: SqlJsStatic, bytes: Uint8Array): void {
  if (!hasValidSqliteHeader(bytes)) {
    throw new AppError(
      'BACKUP_CORRUPTED',
      'El archivo seleccionado no tiene una cabecera SQLite 3 válida.',
    );
  }
  let candidate: Database | null = null;
  try {
    candidate = new sqlJs.Database(bytes);
    const integrityRes = candidate.exec('PRAGMA integrity_check;');
    const integrityValue = integrityRes[0]?.values[0]?.[0];
    const userVersion = readScalarInteger(candidate, 'PRAGMA user_version;');
    const tableRes = candidate.exec(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'app_settings';",
    );
    const hasAppSettings = (tableRes[0]?.values.length ?? 0) > 0;
    if (integrityValue !== 'ok' || userVersion < 1 || !hasAppSettings) {
      throw new AppError(
        'BACKUP_CORRUPTED',
        'El respaldo no supera PRAGMA integrity_check o no pertenece a Lector Pobre POS.',
      );
    }
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      'BACKUP_CORRUPTED',
      'El archivo de respaldo está dañado o no es una base SQLite válida.',
      error,
    );
  } finally {
    candidate?.close();
  }
}

/** Implementación Web/Playwright de `IDatabaseAdapter` respaldada por `sql.js` local. */
export class WebSqlJsDatabaseAdapter implements IDatabaseAdapter {
  private readonly blobStore: DatabaseBlobStore;
  private readonly wasmBinary?: ArrayBuffer;
  private readonly locateWasmFile: (fileName: string) => string;
  private sqlJs: SqlJsStatic | null = null;
  private db: Database | null = null;
  private dbName: string | null = null;
  private inTransaction = false;

  constructor(deps: WebSqlJsDatabaseAdapterDeps = {}) {
    this.blobStore = deps.blobStore ?? new IndexedDbBlobStore();
    this.wasmBinary = deps.wasmBinary;
    this.locateWasmFile = deps.locateWasmFile ?? defaultLocateWasmFile;
  }

  private async ensureSqlJs(): Promise<SqlJsStatic> {
    if (this.sqlJs) {
      return this.sqlJs;
    }
    this.sqlJs = await initSqlJs(
      this.wasmBinary
        ? { wasmBinary: this.wasmBinary }
        : { locateFile: (fileName) => this.locateWasmFile(fileName) },
    );
    return this.sqlJs;
  }

  private requireDb(): Database {
    if (!this.db) {
      throw new AppError('MIGRATION_FAILED', 'La conexión SQLite Web aún no ha sido abierta.');
    }
    return this.db;
  }

  private async persistSnapshot(): Promise<void> {
    if (!this.db || !this.dbName || this.inTransaction) {
      return;
    }
    await this.blobStore.save(this.dbName, this.db.export());
  }

  private applyInitialPragmas(db: Database): void {
    const version = readScalarInteger(db, 'PRAGMA user_version;');
    if (version === 0) {
      // Mantiene el mismo orden que SQLite nativo (§5.1): INCREMENTAL antes de cualquier transacción.
      db.run('PRAGMA auto_vacuum = INCREMENTAL;');
    }
    db.run('PRAGMA foreign_keys = ON;');
    db.run('PRAGMA synchronous = NORMAL;');
    db.run('PRAGMA busy_timeout = 5000;');
  }

  public async open(dbName: string): Promise<void> {
    if (this.db) {
      await this.close();
    }
    const sqlJs = await this.ensureSqlJs();
    const existingBytes = await this.blobStore.load(dbName);
    const db = existingBytes ? new sqlJs.Database(existingBytes) : new sqlJs.Database();
    this.applyInitialPragmas(db);
    this.db = db;
    this.dbName = dbName;
    await this.persistSnapshot();
  }

  public async close(): Promise<void> {
    await this.persistSnapshot();
    if (this.db) {
      this.db.close();
      this.db = null;
    }
    this.dbName = null;
    this.inTransaction = false;
  }

  public query<T = Record<string, unknown>>(
    sql: string,
    params: readonly unknown[] = [],
  ): Promise<T[]> {
    return Promise.resolve().then(() => {
      const db = this.requireDb();
      const statement = db.prepare(sql);
      try {
        statement.bind(toBindParams(params));
        const rows: T[] = [];
        while (statement.step()) {
          rows.push(statement.getAsObject() as T);
        }
        return rows;
      } finally {
        statement.free();
      }
    });
  }

  public async execute(sql: string, params: readonly unknown[] = []): Promise<SqlRunResult> {
    const db = this.requireDb();
    db.run(sql, toBindParams(params));
    const changes = db.getRowsModified();
    const lastInsertRowId = readScalarInteger(db, 'SELECT last_insert_rowid() AS id;');
    await this.persistSnapshot();
    return { changes, lastInsertRowId };
  }

  public async runTransaction<T>(work: (tx: IDatabaseTransaction) => Promise<T>): Promise<T> {
    const db = this.requireDb();
    db.run('BEGIN IMMEDIATE;');
    this.inTransaction = true;
    const tx: IDatabaseTransaction = {
      query: (sql, params) => this.query(sql, params),
      execute: (sql, params) => this.execute(sql, params),
    };
    try {
      const outcome = await work(tx);
      db.run('COMMIT;');
      this.inTransaction = false;
      await this.persistSnapshot();
      return outcome;
    } catch (error) {
      this.inTransaction = false;
      try {
        db.run('ROLLBACK;');
      } catch {
        // Conserva el error original si SQLite ya revirtió la transacción.
      }
      throw error;
    }
  }

  public getUserVersion(): Promise<number> {
    return Promise.resolve().then(() =>
      readScalarInteger(this.requireDb(), 'PRAGMA user_version;'),
    );
  }

  public async setUserVersion(version: number): Promise<void> {
    assertValidUserVersionInteger(version);
    const db = this.requireDb();
    db.run(`PRAGMA user_version = ${version};`);
    await this.persistSnapshot();
  }

  public checkpointWalTruncate(): Promise<void> {
    // `sql.js` opera en memoria y persiste un único archivo; no mantiene sidecar WAL en disco.
    return this.persistSnapshot();
  }

  public async exportDatabaseFile(targetFileName: string): Promise<string> {
    const db = this.requireDb();
    const safeName = sanitizePathSegment(targetFileName, 'lectorpobre-pos-backup.db');
    await this.persistSnapshot();
    return registerWebBlob(safeName, db.export(), 'application/octet-stream');
  }

  public async validateAndRestoreDatabase(sourcePath: string): Promise<void> {
    const currentDbName = this.dbName;
    if (!currentDbName) {
      throw new AppError('MIGRATION_FAILED', 'La conexión SQLite Web aún no ha sido abierta.');
    }
    const blob = readWebBlob(sourcePath);
    if (!blob) {
      throw new AppError('BACKUP_CORRUPTED', 'El archivo de respaldo seleccionado no existe.');
    }
    const sqlJs = await this.ensureSqlJs();
    assertValidBackupDatabase(sqlJs, blob.bytes);
    // Cierra la instancia actual sin persistir el snapshot antiguo para no pisar el respaldo válido.
    if (this.db) {
      this.db.close();
      this.db = null;
    }
    this.dbName = null;
    this.inTransaction = false;
    await this.blobStore.save(currentDbName, blob.bytes);
    await this.open(currentDbName);
  }
}
