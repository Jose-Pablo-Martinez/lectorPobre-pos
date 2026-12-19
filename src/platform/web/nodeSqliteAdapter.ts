/**
 * @file nodeSqliteAdapter.ts
 * @description Adaptador real de SQLite 3 sobre `better-sqlite3` para pruebas de integración
 * (`IT-DB-*`) y stores en entorno Node.js/Vitest. Nunca se empaqueta en el bundle móvil/web.
 * @satisfies RNF-03, RNF-06, RNF-07, RNF-10
 */
import { copyFileSync, existsSync, unlinkSync } from 'node:fs';
import Database from 'better-sqlite3';
import { AppError } from '@/core/domain';
import type { IDatabaseAdapter, IDatabaseTransaction, SqlRunResult } from '@/core/ports';

type SqliteDb = Database.Database;

function assertValidVersionInteger(version: number): void {
  if (!Number.isSafeInteger(version) || version < 0) {
    throw new AppError(
      'MIGRATION_FAILED',
      `Versión de esquema SQLite inválida: ${String(version)}.`,
    );
  }
}

function validateCandidateBackupFile(sourcePath: string): void {
  if (!existsSync(sourcePath)) {
    throw new AppError('BACKUP_CORRUPTED', 'El archivo de respaldo seleccionado no existe.');
  }
  let candidate: SqliteDb | null = null;
  try {
    candidate = new Database(sourcePath, { readonly: true, fileMustExist: true });
    const integrity = candidate.pragma('integrity_check', { simple: true });
    const userVersion = Number(candidate.pragma('user_version', { simple: true }) ?? 0);
    const coreTable = candidate
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'app_settings'")
      .get();

    if (integrity !== 'ok' || !Number.isSafeInteger(userVersion) || userVersion < 1 || !coreTable) {
      throw new AppError(
        'BACKUP_CORRUPTED',
        'El respaldo no supera PRAGMA integrity_check o no corresponde al esquema de Lector Pobre POS.',
      );
    }
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      'BACKUP_CORRUPTED',
      'El archivo seleccionado está dañado o no es una base de datos SQLite válida.',
      error,
    );
  } finally {
    candidate?.close();
  }
}

function removeWalSidecarFiles(dbPath: string): void {
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${dbPath}${suffix}`;
    if (existsSync(sidecar)) {
      unlinkSync(sidecar);
    }
  }
}

/** Implementación real de `IDatabaseAdapter` respaldada por `better-sqlite3` (`Node.js`). */
export class NodeSqliteAdapter implements IDatabaseAdapter {
  private db: SqliteDb | null = null;
  private dbPath: string | null = null;

  private requireDb(): SqliteDb {
    if (!this.db) {
      throw new AppError('MIGRATION_FAILED', 'La conexión SQLite aún no ha sido abierta.');
    }
    return this.db;
  }

  public async open(dbName: string): Promise<void> {
    if (this.db) {
      await this.close();
    }
    const db = new Database(dbName);
    const currentVersion = Number(db.pragma('user_version', { simple: true }) ?? 0);
    if (currentVersion === 0) {
      // Orden crítico: INCREMENTAL debe fijarse antes de WAL y fuera de transacción.
      db.pragma('auto_vacuum = INCREMENTAL');
    }
    db.pragma('foreign_keys = ON');
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
    db.pragma('busy_timeout = 5000');

    this.db = db;
    this.dbPath = dbName;
  }

  public close(): Promise<void> {
    return Promise.resolve().then(() => {
      if (this.db) {
        this.db.close();
        this.db = null;
      }
    });
  }

  public query<T = Record<string, unknown>>(
    sql: string,
    params: readonly unknown[] = [],
  ): Promise<T[]> {
    return Promise.resolve().then(() => {
      const db = this.requireDb();
      return db.prepare(sql).all(...params) as T[];
    });
  }

  public execute(sql: string, params: readonly unknown[] = []): Promise<SqlRunResult> {
    return Promise.resolve().then(() => {
      const db = this.requireDb();
      const statement = db.prepare(sql);
      if (statement.reader) {
        statement.all(...params);
        return { changes: 0 };
      }
      const result = statement.run(...params);
      return {
        changes: result.changes,
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    });
  }

  public async runTransaction<T>(work: (tx: IDatabaseTransaction) => Promise<T>): Promise<T> {
    const db = this.requireDb();
    db.exec('BEGIN IMMEDIATE');
    const tx: IDatabaseTransaction = {
      query: (sql, params) => this.query(sql, params),
      execute: (sql, params) => this.execute(sql, params),
    };
    try {
      const outcome = await work(tx);
      db.exec('COMMIT');
      return outcome;
    } catch (error) {
      if (db.inTransaction) {
        db.exec('ROLLBACK');
      }
      throw error;
    }
  }

  public getUserVersion(): Promise<number> {
    return Promise.resolve().then(() => {
      const db = this.requireDb();
      return Number(db.pragma('user_version', { simple: true }) ?? 0);
    });
  }

  public setUserVersion(version: number): Promise<void> {
    return Promise.resolve().then(() => {
      const db = this.requireDb();
      assertValidVersionInteger(version);
      db.pragma(`user_version = ${version}`);
    });
  }

  public checkpointWalTruncate(): Promise<void> {
    return Promise.resolve().then(() => {
      const db = this.requireDb();
      db.pragma('wal_checkpoint(TRUNCATE)');
    });
  }

  public async exportDatabaseFile(targetFileName: string): Promise<string> {
    const db = this.requireDb();
    await this.checkpointWalTruncate();
    await db.backup(targetFileName);
    return targetFileName;
  }

  public async validateAndRestoreDatabase(sourcePath: string): Promise<void> {
    this.requireDb();
    const targetPath = this.dbPath;
    if (!targetPath || targetPath === ':memory:') {
      throw new AppError(
        'BACKUP_CORRUPTED',
        'No es posible reemplazar una base de datos en memoria desde archivo.',
      );
    }
    validateCandidateBackupFile(sourcePath);
    await this.close();
    removeWalSidecarFiles(targetPath);
    copyFileSync(sourcePath, targetPath);
    await this.open(targetPath);
  }
}
