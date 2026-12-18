/**
 * @file backupSettingsDemo.integration.spec.ts
 * @description Pruebas reales en disco SQLite 3FN para aislamiento físico Prod vs Demo (`IT-DB-10`, `SEC-07`),
 * respaldos con `wal_checkpoint(TRUNCATE)`, rechazo de archivos corruptos (`BACKUP_CORRUPTED`, `IT-DB-11`)
 * y configuración local (`settingsRepository`).
 * @satisfies RF-24, RF-25, RF-26, RF-35, RF-36, RNF-01, RNF-03, RNF-05
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runDatabaseMigrations } from '@/database/migrationRunner';
import { createProductRepository } from '@/database/repositories/productRepository';
import { createSettingsRepository } from '@/database/repositories/settingsRepository';
import { NodeSqliteAdapter } from '@/platform/web/nodeSqliteAdapter';
import { expectAsyncAppError } from '../factories/assertAppError';
import { FakeClock } from '../factories/fakeClock';

const tempFolders: string[] = [];

afterEach(() => {
  while (tempFolders.length > 0) {
    const dir = tempFolders.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Respaldos WAL, Restauración Segura, Modo Demo y Ajustes [IT-DB-10, IT-DB-11, SEC-07]', () => {
  it('aísla archivos físicos prod vs demo y valida respaldo/restauración + ajustes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lp-pos-dual-'));
    tempFolders.push(dir);
    const prodPath = join(dir, 'lectorpobre_prod.db');
    const demoPath = join(dir, 'lectorpobre_demo.db');
    const backupPath = join(dir, 'lectorpobre-pos-backup-20261218-1600.db');
    const corruptPath = join(dir, 'corrupt.db');
    const clock = new FakeClock('2026-12-18T16:00:00.000Z');

    const prodDb = new NodeSqliteAdapter();
    await prodDb.open(prodPath);
    await runDatabaseMigrations(prodDb);
    const prodProducts = createProductRepository(prodDb, clock);
    const prodSettings = createSettingsRepository(prodDb, clock);

    const cat = await prodProducts.createCategory({ name: 'Llaveros', slug: 'llaveros' });
    const realItem = await prodProducts.createProduct({
      name: 'Producto Real Prod',
      categoryId: cat.id,
      stock: 10,
      priceCents: 10000,
    });

    await prodSettings.setLowStockThreshold(7);
    await prodSettings.setSessionRetentionDays(90);
    await prodSettings.updateTransferPaymentInfo({
      bankName: 'BBVA',
      clabe: '012345678901234567',
      beneficiary: 'Lector Pobre Studio',
      qrLocalPath: '/data/qr/bbva.webp',
    });
    expect(await prodSettings.getLowStockThreshold()).toBe(7);
    expect(await prodSettings.getSessionRetentionDays()).toBe(90);
    expect(await prodSettings.getSetting('missing_setting_key')).toBeNull();
    expect((await prodSettings.getTransferPaymentInfo()).clabe).toBe('012345678901234567');

    await prodSettings.updateTransferPaymentInfo({
      bankName: '',
      clabe: '',
      beneficiary: '',
      qrLocalPath: '',
    });
    expect((await prodSettings.getTransferPaymentInfo()).clabe).toBe('');
    expect(await prodSettings.isDemoModeEnabled()).toBe(false);
    expect(await prodSettings.listPaymentMethods()).toHaveLength(3);
    await prodSettings.updatePaymentMethodFees('terminal', {
      commissionBps: 450,
      fixedFeeCents: 0,
      commissionTaxBps: 0,
    });

    await expectAsyncAppError(
      () =>
        prodSettings.updateTransferPaymentInfo({
          bankName: 'BBVA',
          clabe: '1234',
          beneficiary: 'Test',
          qrLocalPath: '',
        }),
      'INVALID_AMOUNT',
    );
    await expectAsyncAppError(() => prodSettings.setLowStockThreshold(1000), 'INVALID_AMOUNT');
    await expectAsyncAppError(() => prodSettings.setSessionRetentionDays(0), 'INVALID_AMOUNT');

    // Respaldo real con checkpoint WAL + rechazo de backup corrupto + diagnóstico
    expect(await prodSettings.getLastBackupAt()).toBeNull();
    await prodDb.exportDatabaseFile(backupPath);
    await prodSettings.recordLastBackupAt();
    const diag = await prodSettings.getLocalDiagnosticsCounts();
    expect(diag.productsCount).toBe(1);
    expect(diag.lastBackupAt).toBe('2026-12-18T16:00:00.000Z');

    writeFileSync(corruptPath, 'NO_ES_SQLITE_VALIDO', 'utf8');
    await expectAsyncAppError(
      () => prodDb.validateAndRestoreDatabase(corruptPath),
      'BACKUP_CORRUPTED',
    );

    // Base Demo totalmente aislada en lectorpobre_demo.db
    const demoDb = new NodeSqliteAdapter();
    await demoDb.open(demoPath);
    await runDatabaseMigrations(demoDb);
    const demoProducts = createProductRepository(demoDb, clock);
    const demoSettings = createSettingsRepository(demoDb, clock);
    await demoSettings.setDemoModeEnabled(true);
    const demoCat = await demoProducts.createCategory({ name: 'Demo Cat', slug: 'demo-cat' });
    await demoProducts.createProduct({
      name: 'Pieza Demo Ficticia',
      categoryId: demoCat.id,
      stock: 99,
      priceCents: 5000,
    });
    expect(await demoSettings.isDemoModeEnabled()).toBe(true);

    // Restaurar respaldo válido sobre Prod reemplaza sin mezclar Demo
    await prodProducts.createProduct({
      name: 'Temporal Post Backup',
      categoryId: cat.id,
      stock: 1,
      priceCents: 1000,
    });
    expect(await prodProducts.listProductsWithVariants(true)).toHaveLength(2);
    await prodDb.validateAndRestoreDatabase(backupPath);
    expect(await prodSettings.isDemoModeEnabled()).toBe(false);
    const restoredList = await prodProducts.listProductsWithVariants(true);
    expect(restoredList).toHaveLength(1);
    expect(restoredList[0]?.id).toBe(realItem.id);

    await demoDb.close();
    await prodDb.close();
  });
});
