/**
 * @file sqliteCapacitorBridge.ts
 * @description Puente real de pruebas para `CapacitorSqliteAdapter` respaldado por `better-sqlite3`
 * y archivos `.db` reales en un directorio temporal aislado (sin respuestas SQL simuladas).
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';
import type {
  CapacitorSqlitePluginFacade,
  SqliteFilesystemFacade,
} from '@/platform/capacitor/capacitorSqliteHelpers';
import { base64ToUint8Array, uint8ArrayToBase64 } from '@/platform/platformBinaryHelpers';

/** Arnes de pruebas reales con acceso al directorio temporal y traza de sentencias ejecutadas. */
export interface RealSqliteCapacitorBridge {
  readonly plugin: CapacitorSqlitePluginFacade;
  readonly filesystem: SqliteFilesystemFacade;
  readonly baseDir: string;
  readonly executedStatements: string[];
  getDbPath(database: string): string;
  writeBinaryFile(uriOrPath: string, bytes: Uint8Array): string;
  readBinaryFile(uriOrPath: string): Uint8Array;
  cleanup(): void;
}

function toFsPath(baseDir: string, rawPath: string, directory?: string): string {
  const withoutScheme = rawPath.startsWith('file://') ? rawPath.slice('file://'.length) : rawPath;
  if (directory) {
    return join(baseDir, directory, withoutScheme);
  }
  return withoutScheme.startsWith('/') || /^[A-Za-z]:[\\/]/.test(withoutScheme)
    ? withoutScheme
    : join(baseDir, withoutScheme);
}

/**
 * Crea un puente real sobre SQLite 3 y disco temporal para ejercitar pragmas, transacciones ACID,
 * migraciones y validación de respaldos de `CapacitorSqliteAdapter` sin mocks de lógica crítica.
 */
export function createRealSqliteCapacitorBridge(): RealSqliteCapacitorBridge {
  const baseDir = mkdtempSync(join(tmpdir(), 'lp-cap-sqlite-'));
  const dbDir = join(baseDir, 'dbs');
  mkdirSync(dbDir, { recursive: true });

  const connections = new Map<string, Database.Database>();
  const executedStatements: string[] = [];

  const getDbPath = (database: string): string => join(dbDir, `${database}SQLite.db`);

  const requireConn = (database: string): Database.Database => {
    const conn = connections.get(database);
    if (!conn) {
      throw new Error(`Conexión SQLite real no abierta: ${database}`);
    }
    return conn;
  };

  const plugin: CapacitorSqlitePluginFacade = {
    createConnection: () => Promise.resolve(),
    closeConnection: ({ database }) => {
      const conn = connections.get(database);
      if (conn) {
        conn.close();
        connections.delete(database);
      }
      return Promise.resolve();
    },
    open: ({ database }) => {
      if (!connections.has(database)) {
        connections.set(database, new Database(getDbPath(database)));
      }
      return Promise.resolve();
    },
    close: ({ database }) => {
      const conn = connections.get(database);
      if (conn) {
        conn.close();
        connections.delete(database);
      }
      return Promise.resolve();
    },
    isDBOpen: ({ database }) => Promise.resolve({ result: connections.has(database) }),
    query: ({ database, statement, values }) => {
      const conn = requireConn(database);
      const rows = conn.prepare(statement).all(...values);
      return Promise.resolve({ values: rows });
    },
    run: ({ database, statement, values }) => {
      const conn = requireConn(database);
      const stmt = conn.prepare(statement);
      if (stmt.reader) {
        stmt.all(...values);
        return Promise.resolve({ changes: { changes: 0, lastId: 0 } });
      }
      const result = stmt.run(...values);
      return Promise.resolve({
        changes: { changes: result.changes, lastId: Number(result.lastInsertRowid) },
      });
    },
    execute: ({ database, statements }) => {
      const conn = requireConn(database);
      executedStatements.push(statements);
      conn.exec(statements);
      return Promise.resolve({ changes: { changes: 0 } });
    },
    beginTransaction: ({ database }) => {
      requireConn(database).exec('BEGIN IMMEDIATE;');
      return Promise.resolve({ changes: { changes: 0 } });
    },
    commitTransaction: ({ database }) => {
      requireConn(database).exec('COMMIT;');
      return Promise.resolve({ changes: { changes: 0 } });
    },
    rollbackTransaction: ({ database }) => {
      const conn = requireConn(database);
      if (conn.inTransaction) {
        conn.exec('ROLLBACK;');
      }
      return Promise.resolve({ changes: { changes: 0 } });
    },
    getUrl: ({ database }) => Promise.resolve({ url: getDbPath(database) }),
    deleteDatabase: ({ database }) => {
      const conn = connections.get(database);
      if (conn) {
        conn.close();
        connections.delete(database);
      }
      const dbPath = getDbPath(database);
      if (existsSync(dbPath)) {
        unlinkSync(dbPath);
      }
      return Promise.resolve();
    },
  };

  const filesystem: SqliteFilesystemFacade = {
    readFile: ({ path }) => {
      const target = toFsPath(baseDir, path);
      return Promise.resolve({ data: uint8ArrayToBase64(readFileSync(target)) });
    },
    writeFile: ({ path, data, directory }) => {
      const target = toFsPath(baseDir, path, directory);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, base64ToUint8Array(data));
      return Promise.resolve({ uri: `file://${target}` });
    },
    deleteFile: ({ path, directory }) => {
      const target = toFsPath(baseDir, path, directory);
      if (existsSync(target)) {
        unlinkSync(target);
      }
      return Promise.resolve();
    },
    getUri: ({ path, directory }) =>
      Promise.resolve({ uri: `file://${toFsPath(baseDir, path, directory)}` }),
  };

  return {
    plugin,
    filesystem,
    baseDir,
    executedStatements,
    getDbPath,
    writeBinaryFile(uriOrPath, bytes) {
      const target = toFsPath(baseDir, uriOrPath);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes);
      return `file://${target}`;
    },
    readBinaryFile(uriOrPath) {
      return new Uint8Array(readFileSync(toFsPath(baseDir, uriOrPath)));
    },
    cleanup() {
      for (const conn of connections.values()) {
        conn.close();
      }
      connections.clear();
      rmSync(baseDir, { recursive: true, force: true });
    },
  };
}
