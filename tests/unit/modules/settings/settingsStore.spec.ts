/**
 * @file settingsStore.spec.ts
 * @description Pruebas reales de `useSettingsStore` sobre SQLite 3FN (`better-sqlite3`):
 * umbral, comisiones, CLABE y QR (reemplazo/borrado previo), respaldo 1-toque, restauración
 * rechazando `BACKUP_CORRUPTED`, limpieza temporal y Modo Demo reactivo.
 * @satisfies RF-24..RF-26, RF-35, RF-36, RC-07, RNF-03, RNF-07
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/core/domain';
import { useSettingsStore } from '@/modules/settings/store/settingsStore';
import { getAppServices } from '@/platform';
import {
  type PosTestContext,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

let ctx: PosTestContext;

beforeEach(async () => {
  setActivePinia(createPinia());
  ctx = await setupPosTestServices({ onDisk: true });
});

afterEach(async () => {
  await ctx.cleanup();
});

describe('useSettingsStore — ajustes, QR, respaldos, caché y Modo Demo', () => {
  it('actualiza umbral, comisiones, transferencia y limpia archivo QR previo al reemplazar o quitar', async () => {
    const store = useSettingsStore();
    await store.loadSettings();
    expect(store.schemaVersion).toBe(3);

    expect(await store.saveLowStockThreshold(5)).toBe(true);
    expect(store.lowStockThreshold).toBe(5);
    expect(await store.saveLowStockThreshold(9999)).toBe(false);

    expect(
      await store.savePaymentMethodFees('terminal', {
        commissionBps: 299,
        fixedFeeCents: 100,
        commissionTaxBps: 1600,
      }),
    ).toBe(true);
    expect(store.paymentMethods.find((m) => m.code === 'terminal')?.commissionBps).toBe(299);

    expect(
      await store.saveTransferInfo({
        bankName: 'BBVA',
        beneficiary: 'Lector Pobre',
        clabe: '012180012345678901',
        qrLocalPath: '',
      }),
    ).toBe(true);
    expect(
      await store.saveTransferInfo({
        bankName: 'BBVA',
        beneficiary: 'LP',
        clabe: '123',
        qrLocalPath: '',
      }),
    ).toBe(false);

    // Seleccionar primer QR, reemplazar (borra previo) y quitar
    vi.spyOn(ctx.services.fileTransfer, 'pickImageFile')
      .mockResolvedValueOnce('file:///images/qr-1.png')
      .mockResolvedValueOnce('file:///images/qr-2.png')
      .mockResolvedValueOnce(null);

    expect(await store.pickTransferQrImage()).toBe(true);
    expect(store.transferInfo.qrLocalPath).toBe('file:///images/qr-1.png');
    expect(await store.pickTransferQrImage()).toBe(true);
    expect(ctx.deletedLocalFiles).toContain('file:///images/qr-1.png');
    expect(await store.pickTransferQrImage()).toBe(false);
    expect(await store.removeTransferQrImage()).toBe(true);
    expect(ctx.deletedLocalFiles).toContain('file:///images/qr-2.png');
    expect(store.transferInfo.qrLocalPath).toBe('');
  });

  it('genera respaldo 1-toque, rechaza respaldo corrupto, limpia temporales y conmuta Modo Demo', async () => {
    const store = useSettingsStore();
    await store.loadSettings();

    const shareSpy = vi.spyOn(ctx.services.fileTransfer, 'shareExistingFile');
    expect(await store.createBackupNow()).toBe(true);
    expect(shareSpy).toHaveBeenCalledOnce();
    expect(store.diagnostics.lastBackupAt).not.toBeNull();

    // Cancelar hoja Share no marca error
    shareSpy.mockRejectedValueOnce(new AppError('FILE_TRANSFER_CANCELLED', 'Cancelado'));
    expect(await store.createBackupNow()).toBe(false);
    expect(store.errorMessage).toBeNull();

    // Restauración con archivo corrupto devuelve false con BACKUP_CORRUPTED
    const corruptPath = join(ctx.dbPath, '..', 'corrupt.db');
    writeFileSync(corruptPath, 'NOT_SQLITE', 'utf8');
    expect(
      await store.restoreBackupFile({
        name: 'corrupt.db',
        localUri: corruptPath,
        sizeBytes: 10,
      }),
    ).toBe(false);
    expect(store.errorMessage).not.toBeNull();

    // Limpieza temporal
    vi.spyOn(ctx.services.fileTransfer, 'clearTempFiles').mockResolvedValueOnce(3);
    expect(await store.clearTempCache()).toBe(3);

    // Conmutar Modo Demo usando un archivo temporal real aislado
    const originalOpen = ctx.services.db.open.bind(ctx.services.db);
    const demoDbPath = join(ctx.dbPath, '..', 'demo-switch.db');
    const openSpy = vi.spyOn(ctx.services.db, 'open').mockImplementationOnce(async () => {
      await originalOpen(demoDbPath);
    });
    expect(await store.toggleDemoMode(true)).toBe(true);
    expect(store.dbMode).toBe('demo');
    expect(store.diagnostics.productsCount).toBe(8);
    openSpy.mockRestore();

    // Cubre pickBackupForRestore y manejo seguro de errores en cada acción del store
    const active = getAppServices();
    vi.spyOn(active.fileTransfer, 'pickDatabaseBackupFile').mockResolvedValueOnce({
      name: 'ok.db',
      localUri: 'file:///ok.db',
      sizeBytes: 100,
    });
    expect((await store.pickBackupForRestore())?.name).toBe('ok.db');
    vi.spyOn(active.fileTransfer, 'pickDatabaseBackupFile').mockRejectedValueOnce(
      new Error('fallo pick backup'),
    );
    expect(await store.pickBackupForRestore()).toBeNull();

    vi.spyOn(active.repos.settings, 'getLowStockThreshold').mockRejectedValueOnce(
      new Error('fallo load'),
    );
    await store.loadSettings();
    vi.spyOn(active.repos.settings, 'updatePaymentMethodFees').mockRejectedValueOnce(
      new Error('fallo fees'),
    );
    expect(
      await store.savePaymentMethodFees('terminal', {
        commissionBps: 500,
        fixedFeeCents: 0,
        commissionTaxBps: 0,
      }),
    ).toBe(false);
    vi.spyOn(active.fileTransfer, 'pickImageFile').mockRejectedValueOnce(
      new Error('fallo qr'),
    );
    expect(await store.pickTransferQrImage()).toBe(false);
    vi.spyOn(active.repos.settings, 'updateTransferPaymentInfo').mockRejectedValueOnce(
      new Error('fallo rm qr'),
    );
    expect(await store.removeTransferQrImage()).toBe(false);
    vi.spyOn(active.db, 'checkpointWalTruncate').mockRejectedValueOnce(
      new Error('fallo backup'),
    );
    expect(await store.createBackupNow()).toBe(false);
    vi.spyOn(active.fileTransfer, 'clearTempFiles').mockRejectedValueOnce(
      new Error('fallo cache'),
    );
    expect(await store.clearTempCache()).toBe(0);
    vi.spyOn(active.preferences, 'set').mockRejectedValueOnce(new Error('fallo demo'));
    expect(await store.toggleDemoMode(false)).toBe(false);

    // resetDemoData funciona en modo demo (con archivo temporal aislado) y maneja errores
    const resetDbPath = join(ctx.dbPath, '..', 'demo-reset.db');
    const resetOpenSpy = vi.spyOn(active.db, 'open').mockImplementation(async () => {
      await originalOpen(resetDbPath);
    });
    expect(await store.resetDemoData()).toBe(true);
    expect(store.dbMode).toBe('demo');
    expect(store.diagnostics.productsCount).toBe(8);
    resetOpenSpy.mockRestore();

    vi.spyOn(active.db, 'close').mockRejectedValueOnce(new Error('fallo reset'));
    expect(await store.resetDemoData()).toBe(false);
  });
});
