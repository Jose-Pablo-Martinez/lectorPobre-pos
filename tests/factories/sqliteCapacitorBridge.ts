/**
 * @file sqliteCapacitorBridge.ts
 * @description Puente real de pruebas para `CapacitorSqliteAdapter` respaldado por `better-sqlite3`
 * y archivos `.db` reales en un directorio temporal aislado, replicando fielmente el contrato Java
 * real de `@capacitor-community/sqlite` v8 (`isDBOpen`, `createConnection`, `run`, `execute`).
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

/** Arnés de pruebas reales con acceso al directorio temporal y traza de sentencias ejecutadas. */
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

const ROW_RETURNING_PRAGMA_TOKENS = [
  'JOURNAL_MODE',
  'BUSY_TIMEOUT',
  'WAL_CHECKPOINT',
  'INTEGRITY_CHECK',
  'INCREMENTAL_VACUUM',
];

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
 * Crea un puente real sobre SQLite 3 y disco temporal que reproduce las restricciones nativas de
 * `@capacitor-community/sqlite` v8 en Android (sin respuestas SQL simuladas).
 */
export function createRealSqliteCapacitorBridge(): RealSqliteCapacitorBridge {
  const baseDir = mkdtempSync(join(tmpdir(), 'lp-cap-sqlite-'));
  const dbDir = join(baseDir, 'dbs');
  mkdirSync(dbDir, { recursive: true });

  const registeredConnections = new Set<string>();
  const openConnections = new Map<string, Database.Database>();
  const executedStatements: string[] = [];

  const getDbPath = (database: string): string => join(dbDir, `${database}SQLite.db`);

  const requireRegistered = (database: string, caller: string): void => {
    if (!registeredConnections.has(database)) {
      throw new Error(`${caller}: No available connection for database ${database}`);
    }
  };

  const requireOpen = (database: string): Database.Database => {
    requireRegistered(database, 'SQLite');
    const conn = openConnections.get(database);
    if (!conn) {
      throw new Error(`database ${database} not opened`);
    }
    return conn;
  };

  const plugin: CapacitorSqlitePluginFacade = {
    createConnection: ({ database }) => {
      if (registeredConnections.has(database)) {
        return Promise.reject(new Error(`Connection ${database} already exists`));
      }
      registeredConnections.add(database);
      return Promise.resolve();
    },
    closeConnection: ({ database }) => {
      requireRegistered(database, 'closeConnection');
      const conn = openConnections.get(database);
      if (conn) {
        conn.close();
        openConnections.delete(database);
      }
      registeredConnections.delete(database);
      return Promise.resolve();
    },
    open: ({ database }) => {
      requireRegistered(database, 'open');
      if (!openConnections.has(database)) {
        openConnections.set(database, new Database(getDbPath(database)));
      }
      return Promise.resolve();
    },
    close: ({ database }) => {
      requireRegistered(database, 'close');
      const conn = openConnections.get(database);
      if (conn) {
        conn.close();
        openConnections.delete(database);
      }
      return Promise.resolve();
    },
    isDBOpen: ({ database }) => {
      requireRegistered(database, 'isDBOpen');
      return Promise.resolve({ result: openConnections.has(database) });
    },
    query: ({ database, statement, values }) => {
      const conn = requireOpen(database);
      executedStatements.push(statement);
      const rows = conn.prepare(statement).all(...values);
      return Promise.resolve({ values: rows });
    },
    run: ({ database, statement, values }) => {
      const conn = requireOpen(database);
      const firstWord = statement.trim().split(/\s+/)[0]?.toUpperCase() ?? '';
      if (!['INSERT', 'UPDATE', 'DELETE'].includes(firstWord)) {
        return Promise.reject(
          new Error(`run() en Android solo acepta DML, no "${firstWord}": ${statement}`),
        );
      }
      const result = conn.prepare(statement).run(...values);
      return Promise.resolve({
        changes: { changes: result.changes, lastId: Number(result.lastInsertRowid) },
      });
    },
    execute: ({ database, statements }) => {
      const conn = requireOpen(database);
      const parts = statements
        .split(';\n')
        .map((part) => part.trim())
        .filter((part) => part.length > 0);
      for (const part of parts) {
        const upper = part.toUpperCase();
        if (
          upper.startsWith('PRAGMA ') &&
          ROW_RETURNING_PRAGMA_TOKENS.some((token) => upper.includes(token))
        ) {
          return Promise.reject(
            new Error(`execute() en Android falla con PRAGMA que devuelve fila: ${part}`),
          );
        }
        executedStatements.push(part);
        conn.exec(part.endsWith(';') ? part : `${part};`);
      }
      return Promise.resolve({ changes: { changes: 0 } });
    },
    beginTransaction: ({ database }) => {
      requireOpen(database).exec('BEGIN IMMEDIATE;');
      return Promise.resolve({ changes: { changes: 0 } });
    },
    commitTransaction: ({ database }) => {
      requireOpen(database).exec('COMMIT;');
      return Promise.resolve({ changes: { changes: 0 } });
    },
    rollbackTransaction: ({ database }) => {
      const conn = requireOpen(database);
      if (conn.inTransaction) {
        conn.exec('ROLLBACK;');
      }
      return Promise.resolve({ changes: { changes: 0 } });
    },
    getUrl: ({ database }) => {
      requireRegistered(database, 'getUrl');
      return Promise.resolve({ url: getDbPath(database) });
    },
    deleteDatabase: ({ database }) => {
      requireRegistered(database, 'deleteDatabase');
      const conn = openConnections.get(database);
      if (conn) {
        conn.close();
        openConnections.delete(database);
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
      for (const conn of openConnections.values()) {
        conn.close();
      }
      openConnections.clear();
      registeredConnections.clear();
      rmSync(baseDir, { recursive: true, force: true });
    },
  };
}
