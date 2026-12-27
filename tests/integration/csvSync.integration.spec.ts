/**
 * @file csvSync.integration.spec.ts
 * @description Pruebas reales en SQLite 3FN para el puente bidireccional CSV `P6.5-C` (`set` / `delta`),
 * herencia de miniaturas padre, exclusión estricta de `pos_only` al exportar y Notas `ENT-` (`IT-DB-09`, `IT-DB-12`).
 * @satisfies RF-03, RF-04, RF-28, RNF-03, RNF-05, RNF-08
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildCsvDeltaImportPlan,
  buildCsvSetImportPlan,
  parseIncomingCsv,
  serializeP65cExportCsv,
} from '@/core/services/csvCodec';
import { buildInventoryNotePdf } from '@/core/services/inventoryNotePdfBuilder';
import { MAX_VARIANT_STOCK } from '@/core/services/stockRules';
import { expectAsyncAppError } from '../factories/assertAppError';
import { seedBaseCatalogAndSession, useSqliteTestHarness } from './sqliteTestHelper';

const openContext = useSqliteTestHarness();

describe('Sincronización CSV P6.5-C (set / delta) y Notas ENT- [IT-DB-09, IT-DB-12]', () => {
  it('importa CSV set (4 variantes + actualizaciones) y exporta P6.5-C excluyendo pos_only [IT-DB-09]', async () => {
    const ctx = await openContext();
    const { keychainsCat } = await seedBaseCatalogAndSession(ctx);

    const fixtureCsv = readFileSync(
      resolve(process.cwd(), 'tests/fixtures/catalog_set_valid.csv'),
      'utf8',
    );
    const parsedSet = parseIncomingCsv(fixtureCsv, Buffer.byteLength(fixtureCsv, 'utf8'));
    const planSet = buildCsvSetImportPlan(parsedSet, await ctx.sync.listExistingCatalogForCsv(), {
      adoptCsvStock: true,
    });
    const importLog = await ctx.sync.applyCsvSetPlan(planSet, {
      fileName: 'catalog_set_valid.csv',
      adoptCsvStock: true,
      fileSha256: 'sha256-set-01',
    });

    expect(importLog.status).toBe('partial');
    expect(importLog.rowsCreated).toBe(6);
    expect(importLog.rowsFailed).toBe(1);

    const catalogAfterImport = await ctx.products.listProductsWithVariants(true);
    const dragon = catalogAfterImport.find((p) => p.sanityId === 'san-drg-01');
    expect(dragon?.productScope).toBe('web_sync');
    expect(dragon?.variants).toHaveLength(4);
    expect(dragon?.variants.filter((v) => v.isDefault)).toHaveLength(1);
    expect(
      dragon?.variants.find((v) => v.sanityVariantKey === 'vk-ch-hol')?.remoteImageUrl,
    ).toBeNull();
    expect(dragon?.variants.find((v) => v.sanityVariantKey === 'vk-gr-hol')?.remoteImageUrl).toBe(
      'https://cdn.sanity.io/dragon-holo-var.jpg',
    );

    // Segunda corrida: actualiza 2 variantes del mismo padre, añade 5ta variante y reutiliza caché de categoría
    const updateCsv = [
      'sanity_id,variant_key,sku,slug,nombre,variante,atributos,categoria,subcategorias,stock,precio,activo,imagen_url,imagen_variante_url,palabras_clave',
      'san-drg-01,vk-ch-nrm,LP-DRG-CH,llavero-dragon,"Llavero Dragón, edición bazar",Chico · Normal,Tamaño=Chico|Acabado=Normal,Llaveros,acrilico,25,92.00,true,https://cdn.sanity.io/dragon-parent.jpg,,dragon',
      'san-drg-01,vk-ch-hol,LP-DRG-CHH,llavero-dragon,"Llavero Dragón, edición bazar",,,Llaveros,acrilico,8,96.00,false,https://cdn.sanity.io/dragon-parent.jpg,,dragon',
      'san-drg-01,vk-mini,LP-DRG-MN,llavero-dragon,"Llavero Dragón, edición bazar",Mini,Tamaño=Mini,Llaveros,acrilico,6,55.00,true,https://cdn.sanity.io/dragon-parent.jpg,,dragon',
      'san-gen-01,vk-gen-1,LP-GEN-01,pieza-general,Pieza Sin Categoría,,,,,0,15.00,false,,,',
      'san-gen-02,vk-gen-2,LP-GEN-02,pieza-general-2,Pieza Caché Cat,Única,,Llaveros,acrilico,0,25.00,true,,,',
      'san-gen-03,vk-gen-3,LP-GEN-03,pieza-general-3,Pieza Caché Cat 2,Única,,Llaveros,acrilico,0,30.00,true,,,',
    ].join('\n');
    const secondPlan = buildCsvSetImportPlan(
      parseIncomingCsv(updateCsv, Buffer.byteLength(updateCsv, 'utf8')),
      await ctx.sync.listExistingCatalogForCsv(),
      { adoptCsvStock: true },
    );
    const secondLog = await ctx.sync.applyCsvSetPlan(secondPlan, {
      fileName: 'catalog_set_update.csv',
      adoptCsvStock: true,
    });
    expect(secondLog.rowsCreated).toBe(4);
    expect(secondLog.rowsUpdated).toBe(2);

    // Con adoptCsvStock=false conserva existencias locales pero actualiza precio
    const priceOnlyCsv = [
      'sanity_id,variant_key,sku,slug,nombre,variante,stock,precio,activo',
      'san-drg-01,vk-ch-nrm,LP-DRG-CH,llavero-dragon,"Llavero Dragón, edición bazar",Chico · Normal,99,98.00,true',
    ].join('\n');
    const noStockPlan = buildCsvSetImportPlan(
      parseIncomingCsv(priceOnlyCsv, Buffer.byteLength(priceOnlyCsv, 'utf8')),
      await ctx.sync.listExistingCatalogForCsv(),
      { adoptCsvStock: false },
    );
    await ctx.sync.applyCsvSetPlan(noStockPlan, {
      fileName: 'price_only.csv',
      adoptCsvStock: false,
    });
    const dragonUpdated = (await ctx.products.listProductsWithVariants(true)).find(
      (p) => p.sanityId === 'san-drg-01',
    );
    const updatedCh = dragonUpdated?.variants.find((v) => v.sku === 'LP-DRG-CH');
    expect(updatedCh?.stock).toBe(25);
    expect(updatedCh?.priceCents).toBe(9800);

    // Producto local pos_only jamás aparece en exportación P6.5-C
    await ctx.products.createProduct({
      name: 'Pieza Única Bazar',
      categoryId: keychainsCat.id,
      sku: 'LP-POS-EXL',
      stock: 5,
      priceCents: 15000,
    });
    const exportSources = await ctx.sync.findWebExportableVariants();
    expect(exportSources).toHaveLength(10);
    const csvOut = serializeP65cExportCsv(exportSources);
    expect(csvOut).toContain('san-drg-01');
    expect(csvOut).not.toContain('LP-POS-EXL');

    await ctx.sync.recordExportSyncLog({
      fileName: 'export-p65c.csv',
      exportedRowsCount: exportSources.length,
    });
    expect(await ctx.sync.listSyncLogs(10)).toHaveLength(4);

    const deltaPlan = buildCsvDeltaImportPlan(
      parseIncomingCsv('sku,delta\nLP-POS-EXL,-1', 30),
      await ctx.sync.listExistingCatalogForCsv(),
    );
    await expectAsyncAppError(
      () => ctx.sync.applyCsvSetPlan(deltaPlan, { fileName: 'wrong.csv' }),
      'INVALID_CSV_FORMAT',
    );
  });

  it('genera Notas de Entrada ENT- manuales y vía CSV delta sin duplicar stock, con rollback ACID [IT-DB-12]', async () => {
    const ctx = await openContext();
    const { stickersCat, keychainsCat } = await seedBaseCatalogAndSession(ctx);

    const webSticker = await ctx.products.createProduct({
      name: 'Sticker Ajolote',
      categoryId: stickersCat.id,
      productScope: 'web_sync',
      sanityId: 'san-stk-01',
      sku: 'LP-STK-GAT',
      stock: 10,
      priceCents: 2500,
      costCents: 600,
    });
    const posPin = await ctx.products.createProduct({
      name: 'Pin Exclusivo Bazar',
      categoryId: keychainsCat.id,
      sku: 'LP-POS-EXL',
      stock: 8,
      priceCents: 9000,
      costCents: 3000,
    });
    const stickerVarId = webSticker.variants[0]!.id;
    const pinVarId = posPin.variants[0]!.id;

    // 1. Nota de Entrada manual ENT- de 2 variantes + PDF
    const manualEntry = await ctx.inventoryNotes.createEntryNote({
      items: [
        { variantId: stickerVarId, quantity: 5 },
        { variantId: pinVarId, quantity: 2 },
      ],
      notes: 'Producción semanal taller',
    });
    expect(manualEntry.note.folio).toBe('ENT-20261218-0001');
    expect(manualEntry.note.source).toBe('manual');
    const pdfBytes = buildInventoryNotePdf(manualEntry);
    expect(new TextDecoder('latin1').decode(pdfBytes.slice(0, 5))).toBe('%PDF-');
    expect((await ctx.products.getProductById(webSticker.id))?.variants[0]?.stock).toBe(15);

    // 2. Importación CSV delta por sanity_id/variant_key y por sku, con Nota ENT- automática
    const deltaBySanityCsv = 'sanity_id,variant_key,delta\nsan-stk-01,,+5';
    const deltaBySanityPlan = buildCsvDeltaImportPlan(
      parseIncomingCsv(deltaBySanityCsv, Buffer.byteLength(deltaBySanityCsv, 'utf8')),
      await ctx.sync.listExistingCatalogForCsv(),
    );
    await ctx.sync.applyCsvDeltaPlan(deltaBySanityPlan, { fileName: 'delta_sanity.csv' });

    const deltaCsv = 'sku,delta,motivo\nLP-STK-GAT,+5,Lote extra\nLP-POS-EXL,-2,';
    const deltaPlan = buildCsvDeltaImportPlan(
      parseIncomingCsv(deltaCsv, Buffer.byteLength(deltaCsv, 'utf8')),
      await ctx.sync.listExistingCatalogForCsv(),
    );
    const deltaRes = await ctx.sync.applyCsvDeltaPlan(deltaPlan, {
      fileName: 'ajuste_rapido.csv',
      createEntryNote: true,
      entryNoteNotes: 'Respaldo delta viernes',
    });
    expect(deltaRes.syncLog.mode).toBe('delta');
    expect(deltaRes.entryNoteId).not.toBeNull();

    // Stock exacto: 15 + 5 + 5 = 25 (sin suma doble) y 10 - 2 = 8
    expect((await ctx.products.getProductById(webSticker.id))?.variants[0]?.stock).toBe(25);
    expect((await ctx.products.getProductById(posPin.id))?.variants[0]?.stock).toBe(8);
    const autoEntry = await ctx.inventoryNotes.getInventoryNoteDetail(deltaRes.entryNoteId!);
    expect(autoEntry?.note.source).toBe('csv_delta');
    expect(autoEntry?.note.syncLogId).toBe(deltaRes.syncLog.id);

    // 3. Rollback ACID si un delta deja stock < 0 después del Dry-Run
    await ctx.inventory.adjustVariantStock({
      variantId: pinVarId,
      quantityDelta: -7,
      movementType: 'manual_adjust',
      reason: 'Salida previa antes de aplicar CSV',
    });
    await expectAsyncAppError(
      () => ctx.sync.applyCsvDeltaPlan(deltaPlan, { fileName: 'rollback_delta.csv' }),
      'INSUFFICIENT_STOCK',
    );
    expect((await ctx.products.getProductById(webSticker.id))?.variants[0]?.stock).toBe(25);

    // Guardas negativas en deltas y notas de entrada
    await expectAsyncAppError(
      () =>
        ctx.sync.applyCsvDeltaPlan(
          {
            ...deltaBySanityPlan,
            deltaRows: [
              {
                rowNumber: 2,
                sanityId: 'san-stk-01',
                variantKey: null,
                sku: 'LP-STK-GAT',
                delta: MAX_VARIANT_STOCK,
                reason: null,
              },
            ],
          },
          { fileName: 'overflow.csv' },
        ),
      'INVALID_AMOUNT',
    );
    await expectAsyncAppError(
      () =>
        ctx.sync.applyCsvDeltaPlan(
          {
            ...deltaBySanityPlan,
            deltaRows: [
              {
                rowNumber: 2,
                sanityId: 'san-no-existe',
                variantKey: null,
                sku: null,
                delta: 1,
                reason: null,
              },
            ],
          },
          { fileName: 'missing_var.csv' },
        ),
      'VARIANT_NOT_FOUND',
    );
    await expectAsyncAppError(
      () => ctx.sync.applyCsvDeltaPlan({ ...deltaPlan, mode: 'set' }, { fileName: 'bad_mode.csv' }),
      'INVALID_CSV_FORMAT',
    );
    await expectAsyncAppError(
      () => ctx.inventoryNotes.createEntryNote({ items: [] }),
      'EMPTY_INVENTORY_NOTE',
    );
    await expectAsyncAppError(
      () =>
        ctx.inventoryNotes.createEntryNote({
          items: [
            { variantId: stickerVarId, quantity: 1 },
            { variantId: stickerVarId, quantity: 2 },
          ],
        }),
      'INVALID_AMOUNT',
    );
    await expectAsyncAppError(
      () =>
        ctx.inventoryNotes.createEntryNote({
          items: [{ variantId: 'missing-var', quantity: 1 }],
        }),
      'VARIANT_NOT_FOUND',
    );
    await expectAsyncAppError(
      () =>
        ctx.inventoryNotes.createEntryNote({
          items: [{ variantId: stickerVarId, quantity: MAX_VARIANT_STOCK }],
        }),
      'INVALID_AMOUNT',
    );
  });

  it('importa subcategorías homónimas entre distintas categorías (Llaveros/Locales y Stickers/Locales), deduplica y mapea UNIQUE', async () => {
    const ctx = await openContext();

    // Replica la estructura real de Sanity: simples sin SKU, variantes con imagen propia y subcategoría compartida
    const csvWithSharedSubcategory = [
      'sanity_id,variant_key,sku,slug,nombre,variante,atributos,categoria,subcategorias,stock,precio,activo,imagen_url,imagen_variante_url,palabras_clave',
      'san-llav-loc-1,,,llavero-rayo,Llavero Rayo,,,Llaveros,Locales|Locales| ,1,90.00,true,https://cdn.sanity.io/rayo.jpg,,Rayo|Local|Yucatán',
      'san-llav-loc-2,,,llavero-sephirot,Llavero Sephirot,,,Llaveros,locales,2,90.00,true,https://cdn.sanity.io/seph.jpg,,Sephirot|Local',
      'san-stk-loc-1,blanco-p,STK-SHK-BP,sticker-shk,Sticker Shanghai,Blanco · Pequeño,Color=Blanco|color=Rojo| =Vacio,Stickers,Locales,6,4.00,true,https://cdn.sanity.io/shk.jpg,,Sticker|Local',
      'san-stk-loc-1,rojo-p,STK-SHK-RP,sticker-shk,Sticker Shanghai,Rojo · Pequeño,Color=Rojo|Tamaño=Pequeño,Stickers,Locales,5,4.00,true,https://cdn.sanity.io/shk.jpg,https://cdn.sanity.io/shk-rojo.jpg,Sticker|Local',
      'san-tote-1,azul,TBG-LDR-AZU,tote-leyendas,Tote Bag Leyendas,Tinta Azul,Color=Azul,Tote Bags,,0,150.00,true,https://cdn.sanity.io/tote.jpg,,Tote bag|Bolsa',
    ].join('\n');

    const parsed = parseIncomingCsv(
      csvWithSharedSubcategory,
      Buffer.byteLength(csvWithSharedSubcategory, 'utf8'),
    );
    const plan = buildCsvSetImportPlan(parsed, await ctx.sync.listExistingCatalogForCsv(), {
      adoptCsvStock: true,
    });
    expect(plan.errorCount).toBe(0);
    expect(plan.createCount).toBe(5);

    const log = await ctx.sync.applyCsvSetPlan(plan, { fileName: 'sanity-real-shape.csv' });
    expect(log.status).toBe('success');
    expect(log.rowsCreated).toBe(5);

    const categories = await ctx.products.listCategories();
    const keychainsCat = categories.find((c) => c.slug === 'llaveros')!;
    const stickersCat = categories.find((c) => c.slug === 'stickers')!;
    const keychainSubs = await ctx.products.listSubcategories(keychainsCat.id);
    const stickerSubs = await ctx.products.listSubcategories(stickersCat.id);
    expect(keychainSubs).toHaveLength(1);
    expect(stickerSubs).toHaveLength(1);
    expect(keychainSubs[0]?.slug).toBe('locales');
    expect(stickerSubs[0]?.slug).toBe('locales');

    const products = await ctx.products.listProductsWithVariants(true);
    const rayo = products.find((p) => p.sanityId === 'san-llav-loc-1');
    const shanghai = products.find((p) => p.sanityId === 'san-stk-loc-1');
    const tote = products.find((p) => p.sanityId === 'san-tote-1');
    expect(rayo?.subcategoryIds).toEqual([keychainSubs[0]!.id]);
    expect(shanghai?.subcategoryIds).toEqual([stickerSubs[0]!.id]);
    expect(
      shanghai?.variants
        .find((v) => v.sku === 'STK-SHK-BP')
        ?.attributes?.map(({ attrName, attrValue }) => ({ attrName, attrValue })),
    ).toEqual([{ attrName: 'color', attrValue: 'Rojo' }]);
    expect(tote?.variants[0]?.stock).toBe(0);

    // Reimportación idempotente: no crea duplicados ni falla
    const secondPlan = buildCsvSetImportPlan(parsed, await ctx.sync.listExistingCatalogForCsv(), {
      adoptCsvStock: true,
    });
    expect(secondPlan.createCount).toBe(0);
    expect(secondPlan.unchangedCount).toBe(5);

    // Traduce violación UNIQUE real de SQLite a INVALID_CSV_FORMAT legible en vez de error genérico
    await expectAsyncAppError(
      () =>
        ctx.sync.applyCsvSetPlan(
          {
            ...plan,
            previewRows: [
              {
                ...plan.previewRows[0]!,
                rowNumber: 99,
                sanityId: 'san-dup-sku',
                variantKey: 'vk-dup',
                sku: 'STK-SHK-BP',
              },
            ],
            setRows: [
              {
                ...plan.setRows[0]!,
                rowNumber: 99,
                sanityId: 'san-dup-sku',
                variantKey: 'vk-dup',
                sku: 'STK-SHK-BP',
              },
            ],
          },
          { fileName: 'dup-sku.csv' },
        ),
      'INVALID_CSV_FORMAT',
    );
    // Violación UNIQUE real de subcategoría (misma categoría y slug) mapeada a INVALID_CSV_FORMAT
    await expectAsyncAppError(async () => {
      const { rethrowMappedSqliteError } = await import(
        '@/database/repositories/sqliteErrorMapper'
      );
      try {
        await ctx.products.createSubcategory({
          categoryId: stickersCat.id,
          name: 'Locales',
          slug: 'locales',
        });
      } catch (error) {
        rethrowMappedSqliteError(error);
      }
    }, 'INVALID_CSV_FORMAT');
  });

  it('actualiza solo imagen invalidando caché thumbnails (sin tocar fotos manuales), limpia imagen variante y actualiza taxonomía protegiendo promociones', async () => {
    const ctx = await openContext();

    // Importación inicial con 2 variantes: padre con foto y v2 con foto propia
    const initialCsv = [
      'sanity_id,variant_key,sku,slug,nombre,variante,categoria,subcategorias,stock,precio,activo,imagen_url,imagen_variante_url,palabras_clave',
      'san-upd-1,vk-1,UPD-1,llavero-upd,Llavero Test,Rojo,Stickers,Vinil,5,50.00,true,https://cdn.sanity.io/images/d/p/old.jpg?w=400,,rojo|sticker',
      'san-upd-1,vk-2,UPD-2,llavero-upd,Llavero Test,Azul,Stickers,Vinil,3,55.00,true,https://cdn.sanity.io/images/d/p/old.jpg?w=400,https://cdn.sanity.io/images/d/p/var-old.jpg?w=400,rojo|sticker',
    ].join('\n');
    const firstPlan = buildCsvSetImportPlan(
      parseIncomingCsv(initialCsv, Buffer.byteLength(initialCsv, 'utf8')),
      await ctx.sync.listExistingCatalogForCsv(),
    );
    await ctx.sync.applyCsvSetPlan(firstPlan, { fileName: 'initial.csv' });

    const createdProd = (await ctx.products.listProductsWithVariants(true))[0]!;
    const stickersCatId = createdProd.categoryId;
    const var1 = createdProd.variants.find((v) => v.sku === 'UPD-1')!;
    const var2 = createdProd.variants.find((v) => v.sku === 'UPD-2')!;

    // Simular miniatura cacheada en padre y en variante 2, y promoción ligada a Stickers
    await ctx.products.updateProduct(createdProd.id, {
      localImagePath: 'file:///data/user/0/app/files/thumbnails/parent_old.jpg',
    });
    await ctx.products.updateVariant(var2.id, {
      localImagePath: 'file:///data/user/0/app/files/thumbnails/var2_old.jpg',
    });
    const promo = await ctx.promotions.createPromotion({
      name: 'Promo Stickers',
      promoType: 'percent_off',
      scopeType: 'category',
      discountBps: 1000,
      isAutoApply: true,
      targets: [{ targetType: 'category', categoryId: stickersCatId, requiredQty: 1 }],
    });

    // Actualizar solo imagen padre (nueva URL), limpiar imagen variante 2, cambiar categoría+subcat+keywords y desactivar solo v1
    const updateCsv = [
      'sanity_id,variant_key,sku,slug,nombre,variante,categoria,subcategorias,stock,precio,activo,imagen_url,imagen_variante_url,palabras_clave',
      'san-upd-1,vk-1,UPD-1,llavero-upd,Llavero Test,Rojo,Llaveros,Locales,5,50.00,false,https://cdn.sanity.io/images/d/p/new.jpg?w=240,,llavero|nuevo',
      'san-upd-1,vk-2,UPD-2,llavero-upd,Llavero Test,Azul,Llaveros,Locales,3,55.00,true,https://cdn.sanity.io/images/d/p/new.jpg?w=240,,llavero|nuevo',
    ].join('\n');
    const updatePlan = buildCsvSetImportPlan(
      parseIncomingCsv(updateCsv, Buffer.byteLength(updateCsv, 'utf8')),
      await ctx.sync.listExistingCatalogForCsv(),
    );
    expect(updatePlan.hasCategoryChanges).toBe(true);
    expect(updatePlan.updateCount).toBe(2);
    await ctx.sync.applyCsvSetPlan(updatePlan, { fileName: 'update-img-tax.csv' });

    const after = (await ctx.products.listProductsWithVariants(true))[0]!;
    const categories = await ctx.products.listCategories();
    const llaverosCat = categories.find((c) => c.slug === 'llaveros')!;
    const llaverosSubs = await ctx.products.listSubcategories(llaverosCat.id);
    expect(after.categoryId).toBe(llaverosCat.id);
    expect(after.subcategoryIds).toEqual([llaverosSubs[0]!.id]);
    expect(after.keywords).toEqual(['llavero', 'nuevo']);
    expect(after.remoteImageUrl).toContain('/new.jpg');
    expect(after.localImagePath).toBeNull();
    // Variante 1 inactiva + Variante 2 activa => padre permanece ACTIVO
    expect(after.isActive).toBe(true);
    expect(after.variants.find((v) => v.id === var1.id)?.isActive).toBe(false);
    const updatedVar2 = after.variants.find((v) => v.id === var2.id)!;
    expect(updatedVar2.isActive).toBe(true);
    expect(updatedVar2.remoteImageUrl).toBeNull();
    expect(updatedVar2.localImagePath).toBeNull();

    // La categoría anterior Stickers y la promoción ligada a ella permanecen intactas
    expect(categories.find((c) => c.id === stickersCatId)).toBeDefined();
    const savedPromo = await ctx.promotions.getPromotionById(promo.id);
    expect(savedPromo?.targets).toHaveLength(1);
    expect(savedPromo?.targets[0]?.categoryId).toBe(stickersCatId);

    // Subir foto manual en `images/`: un cambio de URL en CSV NO debe borrarla
    await ctx.products.updateProduct(createdProd.id, {
      localImagePath: 'file:///data/user/0/app/files/images/manual_photo.jpg',
    });
    const manualPhotoCsv = [
      'sanity_id,variant_key,sku,nombre,stock,precio,imagen_url',
      'san-upd-1,vk-1,UPD-1,Llavero Test,5,50.00,https://cdn.sanity.io/images/d/p/another.jpg?w=240',
    ].join('\n');
    const manualPlan = buildCsvSetImportPlan(
      parseIncomingCsv(manualPhotoCsv, Buffer.byteLength(manualPhotoCsv, 'utf8')),
      await ctx.sync.listExistingCatalogForCsv(),
    );
    await ctx.sync.applyCsvSetPlan(manualPlan, { fileName: 'keep-manual.csv' });
    const afterManual = (await ctx.products.listProductsWithVariants(true))[0]!;
    expect(afterManual.localImagePath).toBe('file:///data/user/0/app/files/images/manual_photo.jpg');
    expect(afterManual.remoteImageUrl).toContain('/another.jpg');
    // Como faltaban columnas `categoria` y `subcategorias`, no se limpiaron
    expect(afterManual.categoryId).toBe(llaverosCat.id);
    expect(afterManual.subcategoryIds).toEqual([llaverosSubs[0]!.id]);

    // Columna `subcategorias` presente y vacía sí limpia `product_subcategories`
    const clearSubCsv = [
      'sanity_id,variant_key,sku,nombre,categoria,subcategorias,stock,precio',
      'san-upd-1,vk-1,UPD-1,Llavero Test,Llaveros,,5,50.00',
    ].join('\n');
    const clearSubPlan = buildCsvSetImportPlan(
      parseIncomingCsv(clearSubCsv, Buffer.byteLength(clearSubCsv, 'utf8')),
      await ctx.sync.listExistingCatalogForCsv(),
    );
    await ctx.sync.applyCsvSetPlan(clearSubPlan, { fileName: 'clear-subs.csv' });
    const afterClear = (await ctx.products.listProductsWithVariants(true))[0]!;
    expect(afterClear.subcategoryIds).toEqual([]);
  });

  it('lista miniaturas pendientes omitiendo herencia padre y reporta rutas obsoletas en onObsoleteThumbnails', async () => {
    const ctx = await openContext();
    const cat = await ctx.products.createCategory({ name: 'Pines', slug: 'pines' });
    const prod = await ctx.products.createProduct({
      name: 'Pin Héroe',
      categoryId: cat.id,
      productScope: 'web_sync',
      sanityId: 'san-thumb-1',
      remoteImageUrl: 'https://cdn.sanity.io/images/d/p/hero.png?w=400',
      variants: [
        {
          label: 'Normal',
          isDefault: true,
          sanityVariantKey: 'vk-1',
          sku: 'PIN-H1',
          stock: 3,
          priceCents: 6000,
          remoteImageUrl: 'https://cdn.sanity.io/images/d/p/hero.png?w=240&fm=jpg',
        },
        {
          label: 'Dorado',
          isDefault: false,
          sanityVariantKey: 'vk-2',
          sku: 'PIN-H2',
          stock: 2,
          priceCents: 7000,
          remoteImageUrl: 'https://cdn.sanity.io/images/d/p/hero-gold.png?w=400',
        },
      ],
    });
    const varGold = prod.variants.find((v) => v.sku === 'PIN-H2')!;

    // Solo padre + variante con URL propia (vk-1 hereda padre por equivalencia de URL)
    const pending = await ctx.sync.listPendingThumbnailTargets();
    expect(pending.map((t) => `${t.scope}:${t.entityId}`)).toEqual([
      `parent:${prod.id}`,
      `variant:${varGold.id}`,
    ]);
    expect(pending[0]?.displayName).toBe('Pin Héroe');
    expect(pending[0]?.sku).toBeNull();
    expect(pending[1]?.displayName).toBe('Pin Héroe · Dorado');
    expect(pending[1]?.sku).toBe('PIN-H2');
    expect(await ctx.sync.countPendingThumbnails()).toBe(2);

    // Guardar y luego limpiar ruta huérfana
    await ctx.sync.updateEntityLocalImagePath({
      scope: 'parent',
      entityId: prod.id,
      localPath: 'thumbnails/parent_old_1111.jpg',
    });
    await ctx.sync.updateEntityLocalImagePath({
      scope: 'variant',
      entityId: varGold.id,
      localPath: 'thumbnails/var_gold_cached.jpg',
    });
    expect(await ctx.sync.countPendingThumbnails()).toBe(0);
    const cachedEntries = await ctx.sync.listCachedThumbnailEntries();
    expect(cachedEntries).toEqual([
      { scope: 'parent', entityId: prod.id, localPath: 'thumbnails/parent_old_1111.jpg' },
      { scope: 'variant', entityId: varGold.id, localPath: 'thumbnails/var_gold_cached.jpg' },
    ]);
    await ctx.sync.clearOrphanThumbnailPath({ scope: 'variant', entityId: varGold.id });
    expect(await ctx.sync.countPendingThumbnails()).toBe(1);

    // Agregar nueva variante a padre existente sin imagen remota debe completar products.remote_image_url
    const orphanParent = await ctx.products.createProduct({
      name: 'Pin Sin Foto',
      categoryId: cat.id,
      productScope: 'web_sync',
      sanityId: 'san-orphan-parent',
      sku: 'PIN-ORP-1',
      stock: 2,
      priceCents: 4000,
    });
    const backfillCsv = [
      'sanity_id,variant_key,sku,nombre,variante,stock,precio,imagen_url',
      'san-orphan-parent,vk-new,PIN-ORP-2,Pin Sin Foto,Extra,1,45.00,https://cdn.sanity.io/images/d/p/backfill.png',
    ].join('\n');
    const backfillPlan = buildCsvSetImportPlan(
      parseIncomingCsv(backfillCsv, Buffer.byteLength(backfillCsv, 'utf8')),
      await ctx.sync.listExistingCatalogForCsv(),
    );
    await ctx.sync.applyCsvSetPlan(backfillPlan, { fileName: 'backfill.csv' });
    const afterBackfill = await ctx.products.getProductById(orphanParent.id);
    expect(afterBackfill?.remoteImageUrl).toBe('https://cdn.sanity.io/images/d/p/backfill.png');

    // Actualizar URL del padre debe notificar la ruta cacheada obsoleta post-commit
    const obsoleteSpy: string[] = [];
    const changeImgCsv = [
      'sanity_id,variant_key,sku,nombre,stock,precio,imagen_url',
      'san-thumb-1,vk-1,PIN-H1,Pin Héroe,3,60.00,https://cdn.sanity.io/images/d/p/hero-new.png',
    ].join('\n');
    const plan = buildCsvSetImportPlan(
      parseIncomingCsv(changeImgCsv, Buffer.byteLength(changeImgCsv, 'utf8')),
      await ctx.sync.listExistingCatalogForCsv(),
    );
    await ctx.sync.applyCsvSetPlan(plan, {
      fileName: 'new-hero.csv',
      onObsoleteThumbnails: (paths) => obsoleteSpy.push(...paths),
    });
    expect(obsoleteSpy).toEqual(['thumbnails/parent_old_1111.jpg']);

    await ctx.sync.updateEntityLocalImagePath({
      scope: 'variant',
      entityId: varGold.id,
      localPath: 'thumbnails/var_gold.jpg',
    });
    await ctx.sync.clearOrphanThumbnailPath({ scope: 'variant', entityId: varGold.id });
    expect((await ctx.sync.listPendingThumbnailTargets()).some((t) => t.entityId === varGold.id)).toBe(
      true,
    );
  });
});
