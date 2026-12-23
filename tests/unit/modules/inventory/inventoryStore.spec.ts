/**
 * @file inventoryStore.spec.ts
 * @description Pruebas de integración del store `useInventoryStore` sobre SQLite 3FN real
 * (`setupPosTestServices`), cubriendo alta `pos_only`/`web_sync`, edición + variante nueva +
 * limpieza de huérfanos, ajuste Kardex, notas `ENT-` y exportación PDF `RF-39`.
 * @satisfies RF-01, RF-02, RF-05, RF-28, RF-31, RF-39, RNF-03
 */
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/core/domain';
import { useInventoryStore } from '@/modules/inventory/store/inventoryStore';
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

describe('useInventoryStore — Catálogo, Kardex, Entradas ENT- y PDF RF-39', () => {
  it('crea producto pos_only, edita con nueva variante, limpia huérfana y lee umbral', async () => {
    const seeded = await seedSamplePosCatalog(ctx.services);
    await ctx.services.repos.settings.setSetting('default_low_stock_threshold', '4');
    const store = useInventoryStore();
    await store.loadInventory(true);
    expect(store.products.length).toBeGreaterThanOrEqual(3);
    expect(store.defaultLowStockThreshold).toBe(4);

    const created = await store.saveProduct({
      mode: 'create',
      input: {
        name: 'Print Luna',
        categoryId: seeded.pinsCat.id,
        productScope: 'pos_only',
        localImagePath: 'file:///old-print.jpg',
        variants: [{ label: 'Estándar', isDefault: true, stock: 5, priceCents: 15000, costCents: 5000 }],
      },
    });
    expect(created).not.toBeNull();
    expect(created?.productScope).toBe('pos_only');

    const updated = await store.saveProduct({
      mode: 'update',
      productId: created!.id,
      patch: {
        name: 'Print Luna Grande',
        categoryId: seeded.keychainsCat.id,
        subcategoryIds: [seeded.dragonsSub.id],
        localImagePath: 'file:///new-print.jpg',
      },
      variantUpdates: [
        {
          variantId: created!.variants[0]!.id,
          patch: { label: 'Carta', priceCents: 18000 },
        },
      ],
      newVariants: [{ label: 'Tabloide', stock: 2, priceCents: 25000, costCents: 8000 }],
      deletedVariantIds: [],
      previousImagePaths: ['file:///old-print.jpg'],
    });
    expect(updated?.variants).toHaveLength(2);
    expect(ctx.deletedLocalFiles).toEqual(['file:///old-print.jpg']);

    // Eliminar variante existente sin historial y desactivar variante con historial desde saveProduct
    const extraVar = updated!.variants.find((v) => v.label === 'Tabloide')!;
    const afterDelete = await store.saveProduct({
      mode: 'update',
      productId: created!.id,
      patch: { name: 'Print Luna Grande' },
      variantUpdates: [],
      newVariants: [],
      deletedVariantIds: [extraVar.id],
      previousImagePaths: [],
    });
    expect(afterDelete?.variants).toHaveLength(1);

    const withHistory = await store.saveProduct({
      mode: 'update',
      productId: created!.id,
      patch: { name: 'Print Luna Grande' },
      variantUpdates: [],
      newVariants: [{ label: 'Mini', stock: 1, priceCents: 8000, costCents: 2000 }],
      deletedVariantIds: [],
      previousImagePaths: [],
    });
    const baseVar = withHistory!.variants.find((v) => v.label === 'Carta')!;
    await store.adjustStock({
      variantId: baseVar.id,
      quantityDelta: 1,
      movementType: 'restock',
      reason: 'Historial',
    });
    const afterDeactivate = await store.saveProduct({
      mode: 'update',
      productId: created!.id,
      patch: { name: 'Print Luna Grande' },
      variantUpdates: [],
      newVariants: [],
      deletedVariantIds: [baseVar.id],
      previousImagePaths: [],
    });
    expect(afterDeactivate?.variants.find((v) => v.id === baseVar.id)?.isActive).toBe(false);

    // Error al guardar producto con categoría inexistente
    const failedSave = await store.saveProduct({
      mode: 'create',
      input: {
        name: 'Inválido',
        categoryId: 'cat-no-existe',
        variants: [{ label: 'Estándar', stock: 1, priceCents: 1000 }],
      },
    });
    expect(failedSave).toBeNull();
    expect(store.errorMessage).not.toBeNull();
  });

  it('ajusta existencias, consulta Kardex y rechaza descuentos mayores al stock', async () => {
    const seeded = await seedSamplePosCatalog(ctx.services);
    const store = useInventoryStore();
    await store.loadInventory(true);

    const variantId = seeded.simplePin.variants[0]!.id;
    const movement = await store.adjustStock({
      variantId,
      quantityDelta: 3,
      movementType: 'restock',
      reason: 'Producción semanal',
    });
    expect(movement?.stockAfter).toBe(5);

    const history = await store.loadVariantKardex(variantId);
    expect(history[0]?.reason).toBe('Producción semanal');

    const rejected = await store.adjustStock({
      variantId,
      quantityDelta: -99,
      movementType: 'manual_adjust',
      reason: 'Error',
    });
    expect(rejected).toBeNull();
    expect(store.errorMessage).toContain('Stock insuficiente');
  });

  it('registra nota ENT-, comparte PDF, maneja errores/cancelación y exporta PDF RF-39', async () => {
    const seeded = await seedSamplePosCatalog(ctx.services);
    const store = useInventoryStore();
    await store.loadInventory(true);

    // Rechazo al crear nota vacía
    expect(await store.createEntryNote([])).toBeNull();
    expect(store.errorMessage).not.toBeNull();

    const detail = await store.createEntryNote(
      [{ variantId: seeded.simplePin.variants[0]!.id, quantity: 4 }],
      'Lote bazar',
    );
    expect(detail?.note.folio).toMatch(/^ENT-/);
    expect(await store.loadEntryNoteDetail(detail!.note.id)).not.toBeNull();

    await store.loadEntryNotes({ fromIso: '2020-01-01T00:00:00.000Z' });
    expect(store.entryNotes).toHaveLength(1);

    const sharedEntry = await store.shareEntryNotePdf(detail!);
    expect(sharedEntry).toBe(true);
    expect(ctx.sharedBinaries[0]?.filename).toMatch(/^entrada-ent-/);

    vi.spyOn(ctx.services.fileTransfer, 'saveAndShareBinary').mockRejectedValueOnce(
      new AppError('FILE_TRANSFER_CANCELLED', 'Cancelado'),
    );
    expect(await store.shareEntryNotePdf(detail!)).toBe(false);
    expect(store.errorMessage).toBeNull();

    vi.spyOn(ctx.services.fileTransfer, 'saveAndShareBinary').mockRejectedValueOnce(
      new Error('fallo IO'),
    );
    expect(await store.shareEntryNotePdf(detail!)).toBe(false);
    expect(store.errorMessage).not.toBeNull();

    const exportedStock = await store.exportStockPdf({
      products: store.products,
      includeCosts: true,
      filtersSummary: { scopeModeLabel: 'Todo el catálogo activo' },
    });
    expect(exportedStock).toBe(true);
    expect(ctx.sharedBinaries[1]?.filename).toMatch(/^inventario-stock-/);

    vi.spyOn(ctx.services.fileTransfer, 'saveAndShareBinary').mockRejectedValueOnce(
      new AppError('FILE_TRANSFER_CANCELLED', 'Cancelado'),
    );
    expect(
      await store.exportStockPdf({ products: store.products, includeCosts: false }),
    ).toBe(false);
    expect(store.errorMessage).toBeNull();

    expect(await store.exportStockPdf({ products: [], includeCosts: false })).toBe(false);
    expect(store.errorMessage).not.toBeNull();
  });

  it('selecciona imagen mediante el puerto y maneja errores de carga de forma segura', async () => {
    const store = useInventoryStore();
    vi.spyOn(ctx.services.fileTransfer, 'pickImageFile').mockResolvedValueOnce('file:///img.jpg');
    expect(await store.pickImageForDraft('key-1')).toBe('file:///img.jpg');

    vi.spyOn(ctx.services.fileTransfer, 'pickImageFile').mockRejectedValueOnce(
      new Error('permiso denegado'),
    );
    expect(await store.pickImageForDraft('key-2')).toBeNull();
    expect(store.errorMessage).not.toBeNull();
  });

  it('notifica errores de lectura SQLite en catálogo, entradas, Kardex y detalle de nota', async () => {
    const store = useInventoryStore();
    vi.spyOn(ctx.services.repos.products, 'listProductsWithVariants').mockRejectedValueOnce(
      new Error('error lectura catálogo'),
    );
    await store.loadInventory();
    expect(store.errorMessage).not.toBeNull();

    vi.spyOn(ctx.services.repos.inventoryNotes, 'listInventoryNotes').mockRejectedValueOnce(
      new Error('error lectura entradas'),
    );
    await store.loadEntryNotes();
    expect(store.errorMessage).not.toBeNull();

    vi.spyOn(ctx.services.repos.inventory, 'listMovementsByVariant').mockRejectedValueOnce(
      new Error('error lectura kardex'),
    );
    expect(await store.loadVariantKardex('var-x')).toEqual([]);
    const seededForPage = await seedSamplePosCatalog(ctx.services);
    const pageResult = await store.loadVariantKardexPage({
      variantId: seededForPage.simplePin.variants[0]!.id,
      limit: 1,
    });
    expect(pageResult).toHaveProperty('items');
    expect(pageResult).toHaveProperty('hasMore');

    vi.spyOn(ctx.services.repos.inventoryNotes, 'getInventoryNoteDetail').mockRejectedValueOnce(
      new Error('error lectura detalle'),
    );
    expect(await store.loadEntryNoteDetail('note-x')).toBeNull();
  });

  it('elimina físicamente un producto sin historial y desactiva lógicamente uno con historial', async () => {
    const seeded = await seedSamplePosCatalog(ctx.services);
    const store = useInventoryStore();
    await store.loadInventory(true);

    // 1. Producto sin historial -> borrado físico + limpieza de imagen huérfana
    const cats = await ctx.services.repos.products.listCategories();
    const deleteLocalSpy = vi
      .spyOn(ctx.services.fileTransfer, 'deleteLocalFile')
      .mockResolvedValue();
    const unused = await ctx.services.repos.products.createProduct({
      name: 'Sticker temporal',
      categoryId: cats[0]!.id,
      stock: 3,
      priceCents: 2000,
      costCents: 500,
      localImagePath: 'file:///unused-sticker.jpg',
    });
    expect(await store.deleteProduct(unused.id)).toBe('deleted');
    expect(deleteLocalSpy).toHaveBeenCalledWith('file:///unused-sticker.jpg');
    expect(await ctx.services.repos.products.getProductById(unused.id)).toBeNull();

    // 2. Producto con movimiento operativo -> baja lógica (isActive = false)
    const usedVariantId = seeded.simplePin.variants[0]!.id;
    await store.adjustStock({
      variantId: usedVariantId,
      quantityDelta: 1,
      movementType: 'restock',
      reason: 'Historial real',
    });
    expect(await store.deleteProduct(seeded.simplePin.id)).toBe('deactivated');
    const afterSoftDelete = await ctx.services.repos.products.getProductById(seeded.simplePin.id);
    expect(afterSoftDelete?.isActive).toBe(false);
    expect(afterSoftDelete?.variants.every((v) => !v.isActive)).toBe(true);

    // 3. Producto inexistente -> error seguro
    expect(await store.deleteProduct('missing-id')).toBeNull();
    expect(store.errorMessage).not.toBeNull();
  });
});
