/**
 * @file catalogInventory.integration.spec.ts
 * @description Pruebas reales en SQLite 3FN de alta manual (`pos_only`, `is_default = 1`,
 * multi-variantes 3FN), ajustes Kardex e inmunidad ante inyección SQL (`IT-DB-07`, `SEC-03`).
 * @satisfies RF-01, RF-02, RF-05, RNF-05, RNF-07
 */
import { describe, expect, it } from 'vitest';
import { MAX_VARIANT_STOCK } from '@/core/services/stockRules';
import { expectAsyncAppError } from '../factories/assertAppError';
import { seedBaseCatalogAndSession, useSqliteTestHarness } from './sqliteTestHelper';

const openContext = useSqliteTestHarness();

describe('Catálogo 3FN, Kardex y Defensa SQLi [IT-DB-07, SEC-03]', () => {
  it('crea producto simple implícito pos_only y multi-variante 3FN con ajustes Kardex [IT-DB-07]', async () => {
    const activeCtx = await openContext();
    const { keychainsCat, stickersCat, acrylicSub } = await seedBaseCatalogAndSession(activeCtx);

    const simple = await activeCtx.products.createProduct({
      name: 'Sticker Calavera',
      categoryId: stickersCat.id,
      sku: 'LP-STK-CAL',
      stock: 10,
      priceCents: 3500,
      costCents: 900,
      keywords: ['calavera', 'sticker', 'calavera'],
    });
    expect(simple.productScope).toBe('pos_only');
    expect(simple.sanityId).toBeNull();
    expect(simple.variants).toHaveLength(1);
    expect(simple.variants[0]?.isDefault).toBe(true);
    expect(simple.variants[0]?.label).toBe('Estándar');
    expect(simple.keywords).toEqual(['calavera', 'sticker']);

    const initialKardex = await activeCtx.inventory.listMovementsByVariant(simple.variants[0]!.id);
    expect(initialKardex).toHaveLength(1);
    expect(initialKardex[0]).toMatchObject({
      movementType: 'initial_load',
      quantityDelta: 10,
      stockBefore: 0,
      stockAfter: 10,
    });

    const multi = await activeCtx.products.createProduct({
      name: 'Llavero Dragón',
      categoryId: keychainsCat.id,
      subcategoryIds: [acrylicSub.id],
      variants: [
        {
          label: 'Chico',
          isDefault: true,
          stock: 4,
          priceCents: 6500,
          costCents: 2000,
          attributes: [{ attrName: 'Tamaño', attrValue: 'Chico' }],
        },
        {
          label: 'Holográfico',
          stock: 0,
          priceCents: 9500,
          costCents: 3100,
          attributes: [{ attrName: 'Acabado', attrValue: 'Holográfico' }],
        },
      ],
    });
    const variantBId = multi.variants[1]!.id;

    // Sin movimiento initial_load para variante que nació con stock = 0
    expect(await activeCtx.inventory.listMovementsByVariant(variantBId)).toHaveLength(0);

    await activeCtx.inventory.adjustVariantStock({
      variantId: variantBId,
      quantityDelta: 10,
      movementType: 'restock',
      reason: 'Producción taller lote diciembre',
    });
    const afterAdjust = await activeCtx.inventory.adjustVariantStock({
      variantId: variantBId,
      quantityDelta: -2,
      movementType: 'manual_adjust',
      reason: 'Conteo físico ajustado',
    });
    expect(afterAdjust.stockBefore).toBe(10);
    expect(afterAdjust.stockAfter).toBe(8);

    const updatedVariant = await activeCtx.products.updateVariant(variantBId, {
      label: 'Tornasol',
      sku: 'LP-DRG-TOR',
      priceCents: 9900,
      costCents: 3200,
      isActive: false,
      lowStockThreshold: 3,
      remoteImageUrl: 'https://cdn.example/dragon-tornasol.webp',
      localImagePath: '/cache/dragon-tornasol.webp',
      sortOrder: 4,
      attributes: [{ attrName: 'Acabado', attrValue: 'Tornasol' }],
    });
    expect(updatedVariant.label).toBe('Tornasol');
    expect(updatedVariant.isActive).toBe(false);
    expect(updatedVariant.priceCents).toBe(9900);
    expect(updatedVariant.attributes).toEqual([
      { variantId: variantBId, attrName: 'Acabado', attrValue: 'Tornasol' },
    ]);

    const addedVariant = await activeCtx.products.addVariant(multi.id, {
      label: 'Dorado',
      sku: 'LP-DRG-DOR',
      stock: 5,
      priceCents: 12500,
      costCents: 4000,
      attributes: [{ attrName: 'Acabado', attrValue: 'Dorado' }],
    });
    expect(addedVariant.productId).toBe(multi.id);
    expect(addedVariant.stock).toBe(5);
    expect(addedVariant.attributes).toEqual([
      { variantId: addedVariant.id, attrName: 'Acabado', attrValue: 'Dorado' },
    ]);
    const addedKardex = await activeCtx.inventory.listMovementsByVariant(addedVariant.id);
    expect(addedKardex).toHaveLength(1);
    expect(addedKardex[0]?.movementType).toBe('initial_load');

    await expectAsyncAppError(
      () =>
        activeCtx.products.addVariant('missing-prod', {
          label: 'Huérfana',
          priceCents: 1000,
        }),
      'PRODUCT_NOT_FOUND',
    );

    // Alta con taxonomía completa, producto inactivo y variante sin stock explícito
    const pinsCat = await activeCtx.products.createCategory({
      id: 'cat-custom-pins',
      sanityId: 'sc-pins',
      name: 'Pines',
      slug: 'pines',
      sortOrder: 3,
    });
    const enamelSub = await activeCtx.products.createSubcategory({
      id: 'sub-custom-enamel',
      sanityId: 'ss-enamel',
      categoryId: pinsCat.id,
      name: 'Esmaltados',
      slug: 'esmaltados',
      sortOrder: 1,
    });
    expect(enamelSub.categoryId).toBe(pinsCat.id);

    const autoCat = await activeCtx.products.createCategory({ name: 'Prints', slug: 'prints' });
    const autoSub = await activeCtx.products.createSubcategory({
      categoryId: autoCat.id,
      name: 'Carta',
      slug: 'carta',
    });
    expect(autoSub.sortOrder).toBe(0);
    expect(autoSub.sanityId).toBeNull();
    await activeCtx.products.createProduct({
      name: 'Pin Prototipo',
      categoryId: pinsCat.id,
      isActive: false,
      variants: [{ label: 'Prueba', priceCents: 12000, isActive: false }],
    });

    // Consultas de taxonomía, filtros activos/inactivos y actualización completa de producto
    expect(await activeCtx.products.listCategories()).toHaveLength(4);
    expect(await activeCtx.products.listSubcategories()).toHaveLength(4);
    expect(await activeCtx.products.listSubcategories(pinsCat.id)).toHaveLength(1);
    expect(await activeCtx.products.getProductById('missing-prod')).toBeNull();
    expect(await activeCtx.products.listProductsWithVariants()).toHaveLength(2);
    expect(await activeCtx.products.listProductsWithVariants(true)).toHaveLength(3);
    expect(await activeCtx.products.getVariantStockAvailability('missing-var')).toBeNull();
    expect(await activeCtx.products.listVariantStockAvailability()).toHaveLength(5);

    const updatedProduct = await activeCtx.products.updateProduct(simple.id, {
      name: 'Sticker Calavera Ed. 2',
      slug: 'sticker-calavera-v2',
      description: 'Vinil mate resistente',
      categoryId: stickersCat.id,
      isActive: false,
      remoteImageUrl: 'https://cdn.example/calavera.webp',
      localImagePath: '/cache/calavera.webp',
      subcategoryIds: [],
      keywords: ['calavera', 'vinil'],
    });
    expect(updatedProduct.isActive).toBe(false);
    expect(updatedProduct.slug).toBe('sticker-calavera-v2');
    expect(updatedProduct.keywords).toEqual(['calavera', 'vinil']);
    const restoredProduct = await activeCtx.products.updateProduct(simple.id, { isActive: true });
    expect(restoredProduct.isActive).toBe(true);

    // Reglas negativas y guardas de dominio exactas
    await expect(
      activeCtx.products.createProduct({
        name: 'Subcategoría Inexistente',
        categoryId: keychainsCat.id,
        subcategoryIds: ['sub-no-existe'],
        stock: 1,
        priceCents: 1000,
      }),
    ).rejects.toThrow();
    await expectAsyncAppError(
      () => activeCtx.products.updateProduct('missing-prod', { name: 'X' }),
      'PRODUCT_NOT_FOUND',
    );
    await expectAsyncAppError(
      () => activeCtx.products.updateVariant('missing-var', { label: 'Y' }),
      'VARIANT_NOT_FOUND',
    );
    await expectAsyncAppError(
      () =>
        activeCtx.inventory.adjustVariantStock({
          variantId: 'missing-var',
          quantityDelta: 1,
          movementType: 'restock',
          reason: 'No existe',
        }),
      'VARIANT_NOT_FOUND',
    );
    await expectAsyncAppError(
      () =>
        activeCtx.inventory.adjustVariantStock({
          variantId: variantBId,
          quantityDelta: 0,
          movementType: 'manual_adjust',
          reason: 'Cero inválido',
        }),
      'INVALID_AMOUNT',
    );
    await expectAsyncAppError(
      () =>
        activeCtx.inventory.adjustVariantStock({
          variantId: variantBId,
          quantityDelta: -50,
          movementType: 'manual_adjust',
          reason: 'Sobre-descuento',
        }),
      'INSUFFICIENT_STOCK',
    );
    await expectAsyncAppError(
      () =>
        activeCtx.inventory.adjustVariantStock({
          variantId: variantBId,
          quantityDelta: -1,
          movementType: 'restock',
          reason: 'Signo inválido',
        }),
      'INVALID_AMOUNT',
    );
    await expectAsyncAppError(
      () =>
        activeCtx.inventory.adjustVariantStock({
          variantId: variantBId,
          quantityDelta: MAX_VARIANT_STOCK + 1,
          movementType: 'restock',
          reason: 'Excede tope máximo',
        }),
      'INVALID_AMOUNT',
    );
    await expectAsyncAppError(
      () =>
        activeCtx.inventory.adjustVariantStock({
          variantId: variantBId,
          quantityDelta: 1,
          movementType: 'restock',
          reason: '   ',
        }),
      'INVALID_AMOUNT',
    );
  });

  it('trata payloads de SQL Injection como texto literal gracias a placeholders ? [SEC-03]', async () => {
    const activeCtx = await openContext();
    const { keychainsCat } = await seedBaseCatalogAndSession(activeCtx);

    const payloadName = "' OR 1=1 --";
    const payloadNote = "'; DROP TABLE products; --";

    const created = await activeCtx.products.createProduct({
      name: payloadName,
      description: payloadNote,
      categoryId: keychainsCat.id,
      sku: payloadName,
      stock: 3,
      priceCents: 4500,
    });

    const list = await activeCtx.products.listProductsWithVariants(true);
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe(created.id);
    expect(list[0]?.name).toBe(payloadName);
    expect(list[0]?.description).toBe(payloadNote);
  });

  it('elimina variantes sin historial, desactiva variantes con historial y pagina/filtra Kardex', async () => {
    const activeCtx = await openContext();
    const { keychainsCat } = await seedBaseCatalogAndSession(activeCtx);

    const product = await activeCtx.products.createProduct({
      name: 'Pin Coleccionable',
      categoryId: keychainsCat.id,
      variants: [
        { label: 'Dorado', isDefault: true, stock: 5, priceCents: 10000, costCents: 3000 },
        { label: 'Plateado', isDefault: false, stock: 3, priceCents: 9500, costCents: 2800 },
        { label: 'Bronce', isDefault: false, stock: 2, priceCents: 9000, costCents: 2500 },
      ],
    });
    const [gold, silver, bronze] = product.variants;

    // Rechaza ID inexistente
    await expectAsyncAppError(
      () => activeCtx.products.deleteVariant('var-inexistente'),
      'VARIANT_NOT_FOUND',
    );

    // Variante sin historial operativo (solo initial_load) y siendo is_default → se elimina y promueve hermana
    const deletedRes = await activeCtx.products.deleteVariant(gold!.id);
    expect(deletedRes).toEqual({ outcome: 'deleted' });
    const afterDelete = await activeCtx.products.getProductById(product.id);
    expect(afterDelete?.variants).toHaveLength(2);
    expect(afterDelete?.variants.some((v) => v.isDefault)).toBe(true);

    // Variante con historial de ajuste manual → se desactiva en lugar de borrar (ON DELETE RESTRICT)
    await activeCtx.inventory.adjustVariantStock({
      variantId: silver!.id,
      quantityDelta: 2,
      movementType: 'restock',
      reason: 'Lote extra',
    });
    await activeCtx.inventory.adjustVariantStock({
      variantId: silver!.id,
      quantityDelta: -1,
      movementType: 'manual_adjust',
      reason: 'Conteo físico',
    });
    const deactivatedRes = await activeCtx.products.deleteVariant(silver!.id);
    expect(deactivatedRes).toEqual({ outcome: 'deactivated' });
    const afterDeactivate = await activeCtx.products.getProductById(product.id);
    const persistedSilver = afterDeactivate?.variants.find((v) => v.id === silver!.id);
    expect(persistedSilver?.isActive).toBe(false);

    // Eliminar variante restante dejando solo 1; luego impedir borrar la última
    expect(await activeCtx.products.deleteVariant(bronze!.id)).toEqual({ outcome: 'deleted' });
    await expectAsyncAppError(
      () => activeCtx.products.deleteVariant(silver!.id),
      'INVALID_AMOUNT',
    );

    // Filtrado y paginación real del Kardex (`offset`, `limit`, `movementTypes`, `fromIso`)
    const allMovs = await activeCtx.inventory.listMovementsByVariant(silver!.id, {
      limit: 10,
      offset: 0,
    });
    expect(allMovs).toHaveLength(3);
    const onlyRestock = await activeCtx.inventory.listMovementsByVariant(silver!.id, {
      movementTypes: ['restock'],
    });
    expect(onlyRestock).toHaveLength(1);
    const paged = await activeCtx.inventory.listMovementsByVariant(silver!.id, {
      limit: 1,
      offset: 1,
    });
    expect(paged).toHaveLength(1);
    const futureFiltered = await activeCtx.inventory.listMovementsByVariant(silver!.id, {
      fromIso: '2999-01-01T00:00:00.000Z',
    });
    expect(futureFiltered).toHaveLength(0);
  });
});
