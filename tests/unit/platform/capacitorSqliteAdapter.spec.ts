import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/core/domain';
import { runDatabaseMigrations } from '@/database/migrationRunner';
import { CapacitorSqliteAdapter } from '@/platform/capacitor/CapacitorSqliteAdapter';
import {
  classifyNativeSqlExecution,
  normalizeCapacitorDbName,
  normalizeSingleDdlStatement,
  normalizeSqlBindValues,
  readUserVersionFromRows,
  removeFileSafely,
  resolveSqliteDbPathFromUrl,
  validateCandidateSqliteConnection,
} from '@/platform/capacitor/capacitorSqliteHelpers';
import {
  type RealSqliteCapacitorBridge,
  createRealSqliteCapacitorBridge,
} from '../../factories/sqliteCapacitorBridge';

describe('CapacitorSqliteAdapter — ejecución real SQLite 3 y respaldo seguro', () => {
  const bridges: RealSqliteCapacitorBridge[] = [];

  const makeBridge = (): RealSqliteCapacitorBridge => {
    const bridge = createRealSqliteCapacitorBridge();
    bridges.push(bridge);
    return bridge;
  };

  afterEach(() => {
    while (bridges.length > 0) {
      bridges.pop()?.cleanup();
    }
  });

  it('fija PRAGMA auto_vacuum=INCREMENTAL antes de WAL en BD nueva y migra el esquema real', async () => {
    const bridge = makeBridge();
    const adapter = new CapacitorSqliteAdapter({
      plugin: bridge.plugin,
      filesystem: bridge.filesystem,
    });

    await adapter.open('lectorpobre_prod.db');
    const autoVacuumIndex = bridge.executedStatements.findIndex((sql) =>
      sql.includes('auto_vacuum = INCREMENTAL'),
    );
    const walIndex = bridge.executedStatements.findIndex((sql) =>
      sql.includes('journal_mode = WAL'),
    );
    expect(autoVacuumIndex).toBeGreaterThanOrEqual(0);
    expect(walIndex).toBeGreaterThan(autoVacuumIndex);
    expect(await adapter.query('PRAGMA auto_vacuum;')).toEqual([{ auto_vacuum: 2 }]);
    expect(await adapter.query('PRAGMA journal_mode;')).toEqual([{ journal_mode: 'wal' }]);
    expect(await adapter.query('PRAGMA foreign_keys;')).toEqual([{ foreign_keys: 1 }]);

    expect(await runDatabaseMigrations(adapter)).toBe(2);
    const tables = await adapter.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    );
    expect(tables).toHaveLength(25);
    expect(await adapter.getUserVersion()).toBe(2);

    // Reapertura de BD ya migrada omite auto_vacuum y cierra la conexión previa al cambiar.
    bridge.executedStatements.length = 0;
    await adapter.open('lectorpobre_prod.db');
    expect(bridge.executedStatements.some((sql) => sql.includes('journal_mode = WAL'))).toBe(true);
    expect(bridge.executedStatements.some((sql) => sql.includes('auto_vacuum'))).toBe(false);
    await adapter.close();
  });

  it('ejecuta COMMIT y ROLLBACK reales en SQLite 3 preservando el error original', async () => {
    const bridge = makeBridge();
    const adapter = new CapacitorSqliteAdapter({
      plugin: bridge.plugin,
      filesystem: bridge.filesystem,
    });
    await adapter.open('lectorpobre_prod.db');
    await runDatabaseMigrations(adapter);

    await adapter.runTransaction(async (tx) => {
      await tx.query('SELECT 1 AS alive');
      await tx.execute('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)', [
        'real_tx_ok',
        'saved',
        '2026-04-01T12:00:00.000Z',
      ]);
    });
    expect(
      await adapter.query<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [
        'real_tx_ok',
      ]),
    ).toEqual([{ value: 'saved' }]);

    await expect(
      adapter.runTransaction(async (tx) => {
        await tx.execute('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)', [
          'real_tx_abort',
          'never',
          '2026-04-01T12:00:00.000Z',
        ]);
        throw new AppError('EMPTY_TICKET', 'Aborto ACID real');
      }),
    ).rejects.toMatchObject({ code: 'EMPTY_TICKET' });
    expect(
      await adapter.query('SELECT value FROM app_settings WHERE key = ?', ['real_tx_abort']),
    ).toEqual([]);
    await adapter.close();
  });

  it('exporta bytes SQLite reales, restaura datos y rechaza respaldos corruptos o ajenos', async () => {
    const bridge = makeBridge();
    const adapter = new CapacitorSqliteAdapter({
      plugin: bridge.plugin,
      filesystem: bridge.filesystem,
    });
    await adapter.open('lectorpobre_prod.db');
    await runDatabaseMigrations(adapter);
    await adapter.execute('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)', [
      'backup_key',
      'prod-real',
      '2026-04-01T12:00:00.000Z',
    ]);

    const exportedUri = await adapter.exportDatabaseFile('lectorpobre-pos-backup-20260401.db');
    expect(exportedUri.replaceAll('\\', '/')).toContain(
      'backups/lectorpobre-pos-backup-20260401.db',
    );
    expect(bridge.executedStatements.some((sql) => sql.includes('wal_checkpoint(TRUNCATE)'))).toBe(
      true,
    );

    // Restaura el respaldo real sobre una BD demo distinta y comprueba persistencia real.
    await adapter.open('lectorpobre_demo.db');
    await runDatabaseMigrations(adapter);
    await adapter.validateAndRestoreDatabase(exportedUri);
    expect(
      await adapter.query<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [
        'backup_key',
      ]),
    ).toEqual([{ value: 'prod-real' }]);

    // Rechaza archivo binario truncado.
    const badUri = bridge.writeBinaryFile('imports/bad.db', new Uint8Array([1, 2, 3]));
    await expect(adapter.validateAndRestoreDatabase(badUri)).rejects.toMatchObject({
      code: 'BACKUP_CORRUPTED',
    });

    // Rechaza una BD SQLite 3 real válida pero sin esquema de Lector Pobre POS.
    const foreignPath = join(bridge.baseDir, 'imports', 'foreign.db');
    bridge.writeBinaryFile(foreignPath, new Uint8Array());
    const foreignDb = new Database(foreignPath);
    foreignDb.exec('CREATE TABLE other_app (id INTEGER PRIMARY KEY);');
    foreignDb.pragma('user_version = 1');
    foreignDb.close();
    await expect(adapter.validateAndRestoreDatabase(`file://${foreignPath}`)).rejects.toMatchObject(
      { code: 'BACKUP_CORRUPTED' },
    );

    await adapter.close();
  });

  it('rechaza operaciones sin abrir y valida bordes defensivos del puente nativo', async () => {
    const bridge = makeBridge();
    const adapter = new CapacitorSqliteAdapter({
      plugin: bridge.plugin,
      filesystem: bridge.filesystem,
    });
    await expect(adapter.query('SELECT 1')).rejects.toMatchObject({ code: 'MIGRATION_FAILED' });
    await adapter.close();

    expect(normalizeCapacitorDbName('lectorpobre_prodSQLite.db')).toBe('lectorpobre_prod');
    expect(normalizeCapacitorDbName('lectorpobre_demo')).toBe('lectorpobre_demo');
    expect(classifyNativeSqlExecution('PRAGMA journal_mode = WAL', 0)).toBe('query_pragma');
    expect(classifyNativeSqlExecution('PRAGMA foreign_keys = ON', 0)).toBe('raw_ddl');
    expect(classifyNativeSqlExecution('PRAGMA user_version', 0)).toBe('query_pragma');
    expect(classifyNativeSqlExecution('CREATE TABLE t (id INT)', 0)).toBe('raw_ddl');
    expect(classifyNativeSqlExecution('INSERT INTO t VALUES (?)', 1)).toBe('dml_run');
    expect(normalizeSingleDdlStatement('CREATE TRIGGER a\nBEGIN\nSELECT 1;\nEND')).toBe(
      'CREATE TRIGGER a BEGIN SELECT 1; END;',
    );
    expect(normalizeSingleDdlStatement('CREATE TABLE x (id INT);')).toBe(
      'CREATE TABLE x (id INT);',
    );
    expect(normalizeSqlBindValues([1, undefined, 'ok'])).toEqual([1, null, 'ok']);
    expect(readUserVersionFromRows([])).toBe(0);
    expect(readUserVersionFromRows([{ other: 2 }])).toBe(2);
    expect(readUserVersionFromRows([{ user_version: -5 }])).toBe(0);
    expect(readUserVersionFromRows([{}])).toBe(0);
    expect(() => resolveSqliteDbPathFromUrl('   ')).toThrowError(AppError);
    expect(resolveSqliteDbPathFromUrl('file:///already/prefixed.db')).toBe(
      'file:///already/prefixed.db',
    );

    const deleteSpy = vi.spyOn(bridge.filesystem, 'deleteFile');
    await removeFileSafely(bridge.filesystem, 'tmp.db', 'CACHE');
    expect(deleteSpy).toHaveBeenCalledWith({ path: 'tmp.db', directory: 'CACHE' });

    vi.spyOn(bridge.filesystem, 'readFile').mockResolvedValueOnce({ data: new Blob(['x']) });
    await adapter.open('lectorpobre_prod.db');
    await expect(adapter.exportDatabaseFile('blob.db')).rejects.toMatchObject({
      code: 'BACKUP_CORRUPTED',
    });

    vi.spyOn(bridge.filesystem, 'readFile').mockResolvedValueOnce({ data: new Blob(['x']) });
    await expect(adapter.validateAndRestoreDatabase('file:///blob.db')).rejects.toMatchObject({
      code: 'BACKUP_CORRUPTED',
    });

    vi.spyOn(bridge.plugin, 'query').mockResolvedValue({});
    await expect(
      validateCandidateSqliteConnection(bridge.plugin, 'lp_restore_check'),
    ).rejects.toMatchObject({ code: 'BACKUP_CORRUPTED' });

    // Reutiliza conexión ya abierta reportada por el plugin nativo.
    vi.spyOn(bridge.plugin, 'isDBOpen').mockResolvedValueOnce({ result: true });
    const alreadyOpen = new CapacitorSqliteAdapter({
      plugin: bridge.plugin,
      filesystem: bridge.filesystem,
    });
    await alreadyOpen.open('lectorpobre_prod.db');

    // Simula un error de escritura directa con Error genérico envuelto en BACKUP_CORRUPTED.
    vi.spyOn(bridge.filesystem, 'readFile').mockRejectedValueOnce(new Error('IO denied'));
    await expect(adapter.validateAndRestoreDatabase('file:///denied.db')).rejects.toMatchObject({
      code: 'BACKUP_CORRUPTED',
    });

    vi.spyOn(bridge.plugin, 'createConnection').mockRejectedValueOnce(new Error('exists'));
    vi.spyOn(bridge.plugin, 'getUrl').mockResolvedValueOnce({ url: '' });
    await expect(adapter.exportDatabaseFile('nourl.db')).rejects.toMatchObject({
      code: 'BACKUP_CORRUPTED',
    });
    vi.spyOn(bridge.plugin, 'run').mockResolvedValueOnce({});
    expect(await adapter.execute('INSERT INTO t VALUES (?)', [1])).toEqual({
      changes: 0,
      lastInsertRowId: undefined,
    });

    vi.spyOn(bridge.plugin, 'rollbackTransaction').mockRejectedValueOnce(new Error('closed'));
    await expect(
      adapter.runTransaction(() => Promise.reject(new AppError('EMPTY_TICKET', 'sin líneas'))),
    ).rejects.toMatchObject({ code: 'EMPTY_TICKET' });
    await adapter.close();
    expect(new CapacitorSqliteAdapter()).toBeInstanceOf(CapacitorSqliteAdapter);
  });
});
