/**
 * @file IDatabaseAdapter.ts
 * @description Puerto de persistencia relacional SQLite 3 para aislar los repositorios 3FN
 * de los adaptadores nativos (Capacitor, Node `better-sqlite3`, Web `sql.js` o Tauri).
 * @satisfies RNF-03, RNF-06, RNF-07, RNF-10
 */

/** Resultado retornado tras ejecutar una sentencia SQL de escritura parametrizada. */
export interface SqlRunResult {
  readonly changes: number;
  readonly lastInsertRowId?: number;
}

/** Sesión transaccional atómica (`BEGIN IMMEDIATE ... COMMIT / ROLLBACK`). */
export interface IDatabaseTransaction {
  query<T = Record<string, unknown>>(sql: string, params?: readonly unknown[]): Promise<T[]>;
  execute(sql: string, params?: readonly unknown[]): Promise<SqlRunResult>;
}

/** Contrato del adaptador de base de datos SQLite local (`src/core/ports/`). */
export interface IDatabaseAdapter {
  open(dbName: string): Promise<void>;
  close(): Promise<void>;
  query<T = Record<string, unknown>>(sql: string, params?: readonly unknown[]): Promise<T[]>;
  execute(sql: string, params?: readonly unknown[]): Promise<SqlRunResult>;
  runTransaction<T>(work: (tx: IDatabaseTransaction) => Promise<T>): Promise<T>;
  getUserVersion(): Promise<number>;
  setUserVersion(version: number): Promise<void>;
  checkpointWalTruncate(): Promise<void>;
  exportDatabaseFile(targetFileName: string): Promise<string>;
  validateAndRestoreDatabase(sourcePath: string): Promise<void>;
}
