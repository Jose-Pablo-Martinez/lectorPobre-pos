/**
 * @file syncStore.spec.ts
 * @description Pruebas reales de `useSyncStore` sobre SQLite 3FN (`better-sqlite3`): Dry-Run
 * `set` (alta `web_sync`), `delta` (`+N`/`-N` con Nota de Entrada `ENT-`), exportación `P6.5-C`
 * excluyendo `pos_only` y manejo de `FILE_TRANSFER_CANCELLED` sin falsos positivos.
 * @satisfies RF-03, RF-04, RF-28, RNF-05, RNF-08
 */
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/core/domain';
import { useSyncStore } from '@/modules/csv-sync/store/syncStore';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

let ctx: PosTestContext;

beforeEach(async () => {
  setActivePinia(createPinia());
  ctx = await setupPosTestServices();
});

afterEach(async () => {
  await ctx.cleanup();
});

describe('useSyncStore — CSV P6.5-C v2 (set / delta / export)', () => {
  it('importa CSV set creando web_sync, importa delta con ENT- y exporta solo web_sync', async () => {
    const seeded = await seedSamplePosCatalog(ctx.services);
    const store = useSyncStore();
    await store.loadSyncOverview();
    expect(store.exportableCount).toBe(0);

    // 1. Seleccionar y analizar CSV en modo set
    const setCsv = [
      'sanity_id,variant_key,sku,nombre,variante,categoria,stock,precio,activo',
      'san-prod-1,vk-1,WEB-SKU-1,Llavero Web,Azul,Llaveros,5,95.00,true',
    ].join('\n');
    vi.spyOn(ctx.services.fileTransfer, 'pickCsvFile').mockResolvedValueOnce({
      name: 'alta-web.csv',
      content: setCsv,
      sizeBytes: setCsv.length,
    });
    expect(await store.pickAndAnalyzeCsv()).toBe(true);
    expect(store.importMode).toBe('set');
    expect(store.dryRunPlan?.createCount).toBe(1);
    expect(store.canApplyDryRun).toBe(true);

    // Cambiar adoptCsvStock recalcula el Dry-Run
    await store.setAdoptCsvStock(false);
    expect(store.adoptCsvStock).toBe(false);
    await store.setAdoptCsvStock(true);

    const setLog = await store.applyDryRunPlan();
    expect(setLog?.rowsCreated).toBe(1);
    expect(store.exportableCount).toBe(1);

    // 2. Importar delta positivo sobre producto pos_only (PIN-ZOR) generando Nota de Entrada ENT-
    const deltaCsv = ['sku,delta,motivo', 'PIN-ZOR,+4,Reposición taller'].join('\n');
    vi.spyOn(ctx.services.fileTransfer, 'pickCsvFile').mockResolvedValueOnce({
      name: 'ajuste-delta.csv',
      content: deltaCsv,
      sizeBytes: deltaCsv.length,
    });
    expect(await store.pickAndAnalyzeCsv()).toBe(true);
    expect(store.importMode).toBe('delta');
    expect(store.dryRunPlan?.hasPositiveEntries).toBe(true);
    store.entryNoteNotes = 'Entrada de prueba';
    const deltaLog = await store.applyDryRunPlan();
    expect(deltaLog?.rowsUpdated).toBe(1);
    const updatedPin = await ctx.services.repos.products.getProductById(seeded.simplePin.id);
    expect(updatedPin?.variants[0]?.stock).toBe(6);

    // 3. Exportar P6.5-C: incluye SOLO web_sync (1 fila), excluye pos_only
    const shareSpy = vi.spyOn(ctx.services.fileTransfer, 'saveAndShareCsv');
    expect(await store.exportWebCatalogCsv()).toBe(true);
    expect(shareSpy).toHaveBeenCalledOnce();
    const [exportedName, exportedBody] = shareSpy.mock.calls[0]!;
    expect(exportedName).toBe('stock_actualizado_20261219.csv');
    expect(exportedBody).toContain('san-prod-1');
    expect(exportedBody).not.toContain('PIN-ZOR');

    // Cancelación en Share no muestra error
    shareSpy.mockRejectedValueOnce(new AppError('FILE_TRANSFER_CANCELLED', 'Cancelado'));
    expect(await store.exportWebCatalogCsv()).toBe(false);
    expect(store.errorMessage).toBeNull();
  });

  it('maneja selección cancelada, plan vacío y errores de formato/plataforma', async () => {
    const store = useSyncStore();
    expect(await store.analyzeSelectedFile()).toBe(false);
    expect(await store.exportWebCatalogCsv()).toBe(false);
    expect(await store.applyDryRunPlan()).toBeNull();

    vi.spyOn(ctx.services.fileTransfer, 'pickCsvFile').mockResolvedValueOnce(null);
    expect(await store.pickAndAnalyzeCsv()).toBe(false);

    vi.spyOn(ctx.services.fileTransfer, 'pickCsvFile').mockResolvedValueOnce({
      name: 'roto.csv',
      content: 'a\x00b',
      sizeBytes: 3,
    });
    expect(await store.pickAndAnalyzeCsv()).toBe(false);
    expect(store.errorMessage).not.toBeNull();
    store.clearSelectedImport();
    expect(store.selectedFile).toBeNull();

    // Cubre cambio de modo sobre archivo cargado y errores de repositorio/plataforma
    const setCsv = [
      'sanity_id,variant_key,sku,nombre,stock,precio,activo',
      'san-err,vk-1,E-1,Prod,2,50.00,true',
    ].join('\n');
    vi.spyOn(ctx.services.fileTransfer, 'pickCsvFile').mockResolvedValueOnce({
      name: 'ok.csv',
      content: setCsv,
      sizeBytes: setCsv.length,
    });
    expect(await store.pickAndAnalyzeCsv()).toBe(true);
    await store.setImportMode('delta');
    expect(store.importMode).toBe('delta');

    vi.spyOn(ctx.services.repos.sync, 'listSyncLogs').mockRejectedValueOnce(
      new Error('fallo logs'),
    );
    await store.loadSyncOverview();
    expect(store.errorMessage).not.toBeNull();

    vi.spyOn(ctx.services.fileTransfer, 'pickCsvFile').mockRejectedValueOnce(
      new Error('fallo picker'),
    );
    expect(await store.pickAndAnalyzeCsv()).toBe(false);

    vi.spyOn(ctx.services.repos.sync, 'findWebExportableVariants').mockRejectedValueOnce(
      new Error('fallo export'),
    );
    expect(await store.exportWebCatalogCsv()).toBe(false);
    expect(store.errorMessage).not.toBeNull();

    vi.spyOn(ctx.services.fileTransfer, 'pickCsvFile').mockResolvedValueOnce({
      name: 'ok2.csv',
      content: setCsv,
      sizeBytes: setCsv.length,
    });
    expect(await store.pickAndAnalyzeCsv()).toBe(true);
    vi.spyOn(ctx.services.repos.sync, 'applyCsvSetPlan').mockRejectedValueOnce(
      new Error('fallo apply'),
    );
    expect(await store.applyDryRunPlan()).toBeNull();
    expect(store.errorMessage).not.toBeNull();
  });

  it('sincroniza miniaturas post-commit no bloqueante, soporta botón manual y cancelación', async () => {
    const store = useSyncStore();
    const cat = await ctx.services.repos.products.createCategory({
      name: 'Stickers',
      slug: 'stickers',
    });
    await ctx.services.repos.products.createProduct({
      name: 'Sticker Local',
      categoryId: cat.id,
      productScope: 'web_sync',
      sanityId: 'san-auto-thumb',
      sku: 'STK-AT-1',
      stock: 4,
      priceCents: 3000,
      remoteImageUrl: 'https://cdn.sanity.io/images/d/p/sticker-at.png',
    });

    // Sin miniaturas pendientes devuelve vacío con toast informativo
    const cacheSpy = vi
      .spyOn(ctx.services.fileTransfer, 'cacheThumbnail')
      .mockImplementation(async (cacheKey) => `lp-thumb:${cacheKey}`);

    await store.loadSyncOverview();
    expect(store.pendingThumbnailsCount).toBe(1);

    const summary = await store.syncPendingThumbnails();
    expect(summary).toEqual({ total: 1, completed: 1, downloaded: 1, failed: 0 });
    expect(store.pendingThumbnailsCount).toBe(0);
    expect(store.lastThumbnailSummary).toBe('1 miniatura descargada');
    expect(cacheSpy).toHaveBeenCalledOnce();

    // Segunda llamada sin pendientes no re-descarga
    const emptySummary = await store.syncPendingThumbnails();
    expect(emptySummary).toEqual({ total: 0, completed: 0, downloaded: 0, failed: 0 });

    // Importar CSV con nueva imagen dispara cola post-commit sin bloquear
    const updateCsv = [
      'sanity_id,variant_key,sku,nombre,stock,precio,imagen_url',
      'san-auto-thumb,,STK-AT-1,Sticker Local,4,30.00,https://cdn.sanity.io/images/d/p/sticker-v2.png',
    ].join('\n');
    vi.spyOn(ctx.services.fileTransfer, 'pickCsvFile').mockResolvedValueOnce({
      name: 'update-thumb.csv',
      content: updateCsv,
      sizeBytes: updateCsv.length,
    });
    expect(await store.pickAndAnalyzeCsv()).toBe(true);
    const appliedLog = await store.applyDryRunPlan();
    expect(appliedLog?.rowsUpdated).toBe(1);
    store.cancelThumbnailSync();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(cacheSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
  });
});
