import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppError } from '@/core/domain';
import { runDatabaseMigrations } from '@/database/migrationRunner';
import { DEMO_DB_NAME, PROD_DB_NAME } from '@/platform';
import { InMemoryDatabaseBlobStore } from '@/platform/web/indexedDbBlobStore';
import { WebSqlJsDatabaseAdapter } from '@/platform/web/WebSqlJsDatabaseAdapter';
import { registerWebBlob } from '@/platform/web/webBlobRegistry';

function loadLocalSqlJsWasm(): ArrayBuffer {
  const buffer = readFileSync(resolve(process.cwd(), 'public/wasm/sql-wasm.wasm'));
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
}

describe('WebSqlJsDatabaseAdapter — ejecución real offline con WASM local', () => {
  it('aplica 001_initial_schema.sql, aísla Prod vs Demo y soporta rollback ACID real', async () => {
    const wasmBinary = loadLocalSqlJsWasm();
    const blobStore = new InMemoryDatabaseBlobStore();
    const prodDb = new WebSqlJsDatabaseAdapter({ blobStore, wasmBinary });

    await prodDb.open(PROD_DB_NAME);
    expect(await runDatabaseMigrations(prodDb)).toBe(3);
    await prodDb.execute(`INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)`, [
      'web_smoke_key',
      'prod-value',
      '2026-04-01T12:00:00.000Z',
    ]);

    await expect(
      prodDb.runTransaction(async (tx) => {
        await tx.execute(`INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)`, [
          'should_rollback',
          'nope',
          '2026-04-01T12:00:00.000Z',
        ]);
        throw new AppError('EMPTY_TICKET', 'Rollback forzado');
      }),
    ).rejects.toMatchObject({ code: 'EMPTY_TICKET' });

    const rolledBack = await prodDb.query<{ value: string }>(
      'SELECT value FROM app_settings WHERE key = ?',
      ['should_rollback'],
    );
    expect(rolledBack).toEqual([]);

    const demoDb = new WebSqlJsDatabaseAdapter({ blobStore, wasmBinary });
    await demoDb.open(DEMO_DB_NAME);
    expect(await runDatabaseMigrations(demoDb)).toBe(3);
    const leaked = await demoDb.query<{ value: string }>(
      'SELECT value FROM app_settings WHERE key = ?',
      ['web_smoke_key'],
    );
    expect(leaked).toEqual([]);

    const backupUri = await prodDb.exportDatabaseFile('lectorpobre-web-backup.db');
    await demoDb.validateAndRestoreDatabase(backupUri);
    const restored = await demoDb.query<{ value: string }>(
      'SELECT value FROM app_settings WHERE key = ?',
      ['web_smoke_key'],
    );
    expect(restored).toEqual([{ value: 'prod-value' }]);

    const badUri = registerWebBlob(
      'corrupt.db',
      new Uint8Array([0, 1, 2, 3]),
      'application/octet-stream',
    );
    await expect(demoDb.validateAndRestoreDatabase(badUri)).rejects.toMatchObject({
      code: 'BACKUP_CORRUPTED',
    });

    await prodDb.close();
    await demoDb.close();
  });
});
