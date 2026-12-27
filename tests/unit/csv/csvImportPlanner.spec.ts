/**
 * @file csvImportPlanner.spec.ts
 * @description Pruebas unitarias del planificador Dry-Run en modo `set` (alta agrupada de
 * producto padre con 4 variantes, updates y herencia de miniatura) y modo `delta` (`+N`/`-N`
 * compatible con `web_sync` y `pos_only` por `sku`) (`UT-CSV-04`, `UT-CSV-07`).
 * @satisfies RF-03, RF-28, RNF-03, RNF-08
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  type ExistingCatalogVariantRef,
  buildCsvDeltaImportPlan,
  buildCsvSetImportPlan,
  parseIncomingCsv,
} from '@/core/services/csvCodec';
import { expectAppError } from '../../factories/assertAppError';

function loadFixture(name: string): string {
  return readFileSync(resolve(__dirname, '../../fixtures', name), 'utf8');
}

function makeExistingCatalogRef(
  overrides: Partial<ExistingCatalogVariantRef> = {},
): ExistingCatalogVariantRef {
  return {
    variantId: 'var-existing-1',
    productId: 'prod-existing-1',
    productScope: 'web_sync',
    sanityId: 'san-stk-01',
    sanityVariantKey: 'vk-stk-1',
    sku: 'LP-STK-GAT',
    name: 'Sticker Gato Cósmico',
    variantLabel: 'Holográfico',
    stock: 20,
    priceCents: 2500,
    isActive: true,
    remoteImageUrl: 'https://cdn.sanity.io/gato.jpg',
    variantRemoteImageUrl: null,
    ...overrides,
  };
}

describe('csvImportPlanner — vista previa Dry-Run en modos set y delta [UT-CSV-04, UT-CSV-07]', () => {
  it('calcula plan set agrupando 4 variantes nuevas, detectando update/unchanged/error y herencia de miniatura [UT-CSV-04]', () => {
    const parsed = parseIncomingCsv(loadFixture('catalog_set_valid.csv'));
    const existingCatalog: readonly ExistingCatalogVariantRef[] = [
      // Variante existente con precio distinto en DB ($30 vs $25 en CSV) -> update
      makeExistingCatalogRef({ stock: 20, priceCents: 3000 }),
      // Producto simple existente idéntico al CSV -> unchanged
      makeExistingCatalogRef({
        variantId: 'var-pin-1',
        productId: 'prod-pin-1',
        sanityId: 'san-pin-01',
        sanityVariantKey: null,
        sku: 'LP-PIN-LCH',
        name: 'Pin Máscara Lucha Libre',
        variantLabel: 'Estándar',
        stock: 15,
        priceCents: 9000,
        remoteImageUrl: 'https://cdn.sanity.io/pin.jpg',
      }),
    ];

    const plan = buildCsvSetImportPlan(parsed, existingCatalog);

    expect(plan.mode).toBe('set');
    expect(plan.totalRows).toBe(7);
    expect(plan.createCount).toBe(4);
    expect(plan.updateCount).toBe(1);
    expect(plan.unchangedCount).toBe(1);
    expect(plan.errorCount).toBe(1);

    // Las 4 variantes del Llavero Dragón comparten sanityId y solo la 4ta descarga foto propia
    const newRows = plan.setRows.filter((row) => row.sanityId === 'san-drg-01');
    expect(newRows).toHaveLength(4);
    expect(newRows[0]?.attributes).toEqual([
      { attrName: 'Tamaño', attrValue: 'Chico' },
      { attrName: 'Acabado', attrValue: 'Normal' },
    ]);
    expect(plan.previewRows[0]?.reuseParentImage).toBe(true);
    expect(plan.previewRows[1]?.reuseParentImage).toBe(true);
    expect(plan.previewRows[3]?.reuseParentImage).toBe(false);
    expect(newRows[3]?.variantRemoteImageUrl).toBe('https://cdn.sanity.io/dragon-holo-var.jpg');
  });

  it('permite conservar el stock local cuando adoptCsvStock es false y reporta errores por fila', () => {
    const parsed = parseIncomingCsv(
      [
        'sanity_id,variant_key,sku,nombre,stock,precio',
        'san-stk-01,vk-stk-1,LP-STK-GAT,Sticker Gato Cósmico,99,',
        ',,,Sin clave,5,10.00',
        'san-x,vk-x,LP-X,Stock Malo,-3,10.00',
        'san-z,vk-z,LP-Z,Stock Tope,100000,10.00',
        ',vk-nosku,LP-ONLY-SKU,Producto sin sanityId,5,10.00',
        'san-y,vk-y,LP-Y,Precio Malo,4,no-num',
      ].join('\n'),
    );

    const plan = buildCsvSetImportPlan(parsed, [makeExistingCatalogRef({ stock: 12 })], {
      adoptCsvStock: false,
    });

    expect(plan.unchangedCount).toBe(1);
    expect(plan.setRows[0]?.stock).toBe(12);
    expect(plan.setRows[0]?.priceCents).toBe(2500);
    expect(plan.errorCount).toBe(5);
  });

  it('valida cabeceras faltantes en set y delta con INVALID_CSV_HEADER', () => {
    const invalidParsed = parseIncomingCsv(loadFixture('catalog_invalid_header.csv'));

    expectAppError(() => buildCsvSetImportPlan(invalidParsed, []), 'INVALID_CSV_HEADER');
    expectAppError(() => buildCsvDeltaImportPlan(invalidParsed, []), 'INVALID_CSV_HEADER');
  });

  it('calcula plan delta (+N/-N) compatible con web_sync y pos_only por sku detectando entradas positivas [UT-CSV-07]', () => {
    const parsed = parseIncomingCsv(loadFixture('catalog_delta_valid.csv'));
    const existingCatalog: readonly ExistingCatalogVariantRef[] = [
      makeExistingCatalogRef({ stock: 20 }),
      makeExistingCatalogRef({
        variantId: 'var-pos-only',
        productId: 'prod-pos-only',
        productScope: 'pos_only',
        sanityId: null,
        sanityVariantKey: null,
        sku: 'LP-POS-EXL',
        name: 'Aretes Mini Artesanales',
        variantLabel: 'Estándar',
        stock: 8,
        priceCents: 6000,
      }),
    ];

    const plan = buildCsvDeltaImportPlan(parsed, existingCatalog);

    expect(plan.mode).toBe('delta');
    expect(plan.totalRows).toBe(4);
    expect(plan.updateCount).toBe(2);
    expect(plan.errorCount).toBe(2);
    expect(plan.hasPositiveEntries).toBe(true);
    expect(plan.deltaRows).toEqual([
      {
        rowNumber: 2,
        sanityId: 'san-stk-01',
        variantKey: 'vk-stk-1',
        sku: 'LP-STK-GAT',
        delta: 10,
        reason: 'Reposición de taller',
      },
      {
        rowNumber: 3,
        sanityId: null,
        variantKey: null,
        sku: 'LP-POS-EXL',
        delta: -2,
        reason: 'Salida para muestra en bazar',
      },
    ]);
    expect(plan.previewRows[0]?.nextStock).toBe(30);
    expect(plan.previewRows[1]?.nextStock).toBe(6);
  });

  it('detecta hasPositiveEntries = false cuando el CSV delta solo contiene salidas válidas, decimales inválidos o SKU inexistente', () => {
    const parsed = parseIncomingCsv(
      [
        'sku,delta,motivo',
        'LP-STK-GAT,-4,Merma exhibición',
        'LP-STK-GAT,1.5,No entero',
        'NO-EXISTE,+5,Desconocido',
      ].join('\n'),
    );

    const plan = buildCsvDeltaImportPlan(parsed, [makeExistingCatalogRef({ stock: 10 })]);

    expect(plan.updateCount).toBe(1);
    expect(plan.errorCount).toBe(2);
    expect(plan.hasPositiveEntries).toBe(false);
    expect(plan.previewRows[0]?.nextStock).toBe(6);

    // Fila delta identificada solo por sanity_id sin sku que no existe localmente + casos borde reales
    const edgeCsv = parseIncomingCsv(
      [
        'sanity_id,sku,delta',
        'san-inexistente,,+2',
        ',, +2',
        ',LP-STK-GAT,0',
        'san-simple,,+3',
      ].join('\n'),
    );
    const edgePlan = buildCsvDeltaImportPlan(edgeCsv, [
      makeExistingCatalogRef({ stock: 10 }),
      makeExistingCatalogRef({
        variantId: 'var-simple',
        sanityId: 'san-simple',
        sanityVariantKey: null,
        sku: null,
        name: 'Pin Esmaltado',
        variantLabel: '',
        stock: 4,
      }),
    ]);
    expect(edgePlan.errorCount).toBe(3);
    expect(edgePlan.updateCount).toBe(1);
    expect(edgePlan.previewRows[1]?.displayName).toBe('Fila 3');
    expect(edgePlan.deltaRows[0]?.sku).toBeNull();
    expect(edgePlan.previewRows[3]?.displayName).toBe('Pin Esmaltado');
  });

  it('cubre emparejamiento por SKU único, atributos malformados ignorados y actualizaciones parciales de catálogo', () => {
    const parsed = parseIncomingCsv(
      [
        'sanity_id,variant_key,sku,nombre,variante,atributos,stock,precio,activo',
        ',,LP-SKU-MATCH,Sticker Actualizado,Mediano,SinIgual|Color=Rosa,10,30.00,false',
      ].join('\n'),
    );

    const plan = buildCsvSetImportPlan(parsed, [
      makeExistingCatalogRef({
        variantId: 'v-sku',
        sanityId: null,
        sanityVariantKey: null,
        sku: 'LP-SKU-MATCH',
        name: 'Sticker Viejo',
        variantLabel: 'Chico',
        stock: 10,
        priceCents: 3000,
        isActive: true,
        remoteImageUrl: null,
      }),
    ]);

    expect(plan.updateCount).toBe(1);
    expect(plan.setRows[0]?.attributes).toEqual([{ attrName: 'Color', attrValue: 'Rosa' }]);
    expect(plan.setRows[0]?.isActive).toBe(false);
  });

  it('marca como error filas nuevas con sanity_id+variant_key o SKU duplicados dentro del mismo CSV', () => {
    const parsed = parseIncomingCsv(
      [
        'sanity_id,variant_key,sku,nombre,stock,precio',
        'san-dup-1,vk-1,SKU-UNICO,Producto A,3,50.00',
        'san-dup-1,vk-1,SKU-OTRO,Producto A Dup Key,2,50.00',
        'san-dup-2,vk-2,sku-unico,Producto B Dup SKU,4,60.00',
      ].join('\n'),
    );

    const plan = buildCsvSetImportPlan(parsed, []);

    expect(plan.createCount).toBe(1);
    expect(plan.errorCount).toBe(2);
    expect(plan.previewRows[1]?.action).toBe('error');
    expect(plan.previewRows[1]?.message).toContain('Clave duplicada');
    expect(plan.previewRows[2]?.action).toBe('error');
    expect(plan.previewRows[2]?.message).toContain('SKU duplicado');
  });

  it('detecta cambio solo de imagen, evita falsos positivos por query Sanity y permite limpiar imagen de variante', () => {
    const existing = makeExistingCatalogRef({
      remoteImageUrl: 'https://cdn.sanity.io/images/demo/prod/gato-old.jpg?w=400',
      variantRemoteImageUrl: 'https://cdn.sanity.io/images/demo/prod/gato-var.jpg?w=400',
      categoryName: 'Stickers',
      subcategoryNames: ['Vinil'],
      keywords: ['gato'],
    });

    // Mismo asset con distintos query params y distinto orden de tags -> unchanged
    const sameAssetCsv = parseIncomingCsv(
      [
        'sanity_id,variant_key,sku,nombre,variante,categoria,subcategorias,stock,precio,activo,imagen_url,imagen_variante_url,palabras_clave',
        'san-stk-01,vk-stk-1,LP-STK-GAT,Sticker Gato Cósmico,Holográfico,stickers,vinil,20,25.00,true,https://cdn.sanity.io/images/demo/prod/gato-old.jpg?w=240&fm=jpg,https://cdn.sanity.io/images/demo/prod/gato-var.jpg?w=240,Gato',
      ].join('\n'),
    );
    const samePlan = buildCsvSetImportPlan(sameAssetCsv, [existing]);
    expect(samePlan.unchangedCount).toBe(1);
    expect(samePlan.updateCount).toBe(0);
    expect(samePlan.hasCategoryChanges).toBe(false);

    // Solo cambia la imagen del padre y se limpia imagen de variante para heredar
    const imgChangedCsv = parseIncomingCsv(
      [
        'sanity_id,variant_key,sku,nombre,variante,categoria,subcategorias,stock,precio,activo,imagen_url,imagen_variante_url,palabras_clave',
        'san-stk-01,vk-stk-1,LP-STK-GAT,Sticker Gato Cósmico,Holográfico,Stickers,Vinil,20,25.00,true,https://cdn.sanity.io/images/demo/prod/gato-new.jpg?w=240,,gato',
      ].join('\n'),
    );
    const imgPlan = buildCsvSetImportPlan(imgChangedCsv, [existing]);
    expect(imgPlan.updateCount).toBe(1);
    expect(imgPlan.previewRows[0]?.changedFields).toEqual(['imagen', 'imagen de variante']);
    expect(imgPlan.previewRows[0]?.message).toBe('Se actualizará: imagen, imagen de variante.');
    expect(imgPlan.previewRows[0]?.reuseParentImage).toBe(true);
    expect(imgPlan.setRows[0]?.variantRemoteImageUrl).toBeNull();
  });

  it('detecta cambios de taxonomía, preserva categoría vacía y reporta conflictos entre filas del mismo sanity_id', () => {
    const existing = makeExistingCatalogRef({
      categoryName: 'Stickers',
      subcategoryNames: ['Vinil', 'Kawaii'],
      keywords: ['gato'],
    });

    // Cambio de categoría, subcategorías y palabras clave
    const taxCsv = parseIncomingCsv(
      [
        'sanity_id,variant_key,sku,nombre,variante,categoria,subcategorias,stock,precio,activo,palabras_clave',
        'san-stk-01,vk-stk-1,LP-STK-GAT,Sticker Gato Cósmico,Holográfico,Prints,Postales,20,25.00,true,gato|postal',
      ].join('\n'),
    );
    const taxPlan = buildCsvSetImportPlan(taxCsv, [existing]);
    expect(taxPlan.updateCount).toBe(1);
    expect(taxPlan.hasCategoryChanges).toBe(true);
    expect(taxPlan.previewRows[0]?.changedFields).toEqual([
      'categoría',
      'subcategorías',
      'palabras clave',
    ]);

    // Categoría vacía en UPDATE no marca cambio ni mueve a General
    const emptyCatCsv = parseIncomingCsv(
      [
        'sanity_id,variant_key,sku,nombre,variante,categoria,stock,precio',
        'san-stk-01,vk-stk-1,LP-STK-GAT,Sticker Gato Cósmico,Holográfico,,20,25.00',
      ].join('\n'),
    );
    const emptyCatPlan = buildCsvSetImportPlan(emptyCatCsv, [existing]);
    expect(emptyCatPlan.unchangedCount).toBe(1);
    expect(emptyCatPlan.hasCategoryChanges).toBe(false);

    // Divergencia de metadatos padre entre variantes del mismo sanity_id
    const conflictCsv = parseIncomingCsv(
      [
        'sanity_id,variant_key,sku,nombre,variante,categoria,subcategorias,stock,precio,imagen_url',
        'san-c1,vk-1,C-1,Producto Uno,V1,Llaveros,Acrílico,2,50.00,https://cdn.sanity.io/a.jpg',
        'san-c1,vk-2,C-2,Producto Dos,V2,Llaveros,Acrílico,2,50.00,https://cdn.sanity.io/a.jpg',
        'san-c2,vk-1,C-3,Prod B,V1,Llaveros,Acrílico,2,50.00,https://cdn.sanity.io/a.jpg',
        'san-c2,vk-2,C-4,Prod B,V2,Stickers,Acrílico,2,50.00,https://cdn.sanity.io/a.jpg',
        'san-c3,vk-1,C-5,Prod C,V1,Llaveros,Acrílico,2,50.00,https://cdn.sanity.io/a.jpg',
        'san-c3,vk-2,C-6,Prod C,V2,Llaveros,Metal,2,50.00,https://cdn.sanity.io/a.jpg',
        'san-c4,vk-1,C-7,Prod D,V1,Llaveros,Acrílico,2,50.00,https://cdn.sanity.io/a.jpg',
        'san-c4,vk-2,C-8,Prod D,V2,Llaveros,Acrílico,2,50.00,https://cdn.sanity.io/b.jpg',
        'san-c5,vk-1,C-9,Prod E,V1,,Acrílico,2,50.00,',
        'san-c5,vk-2,C-10,Prod E,V2,Llaveros,Acrílico,2,50.00,https://cdn.sanity.io/e.jpg',
      ].join('\n'),
    );
    const conflictPlan = buildCsvSetImportPlan(conflictCsv, []);
    expect(conflictPlan.errorCount).toBe(4);
    expect(conflictPlan.createCount).toBe(6);
    expect(conflictPlan.previewRows[1]?.message).toContain('(nombre)');
    expect(conflictPlan.previewRows[3]?.message).toContain('(categoría)');
    expect(conflictPlan.previewRows[5]?.message).toContain('(subcategorías)');
    expect(conflictPlan.previewRows[7]?.message).toContain('(imagen_url)');
  });

  it('rechaza URLs no-HTTPS o malformadas en Dry-Run y preserva imagen padre existente ante celda vacía', () => {
    const invalidUrlsCsv = parseIncomingCsv(
      [
        'sanity_id,variant_key,sku,nombre,stock,precio,imagen_url,imagen_variante_url',
        'san-u1,vk-1,U-1,Prod Http,2,50.00,http://cdn.sanity.io/bad.jpg,',
        'san-u2,vk-2,U-2,Prod Var Mal,2,50.00,https://cdn.sanity.io/ok.jpg,no-es-url',
      ].join('\n'),
    );
    const invalidPlan = buildCsvSetImportPlan(invalidUrlsCsv, []);
    expect(invalidPlan.errorCount).toBe(2);
    expect(invalidPlan.previewRows[0]?.message).toContain('imagen_url');
    expect(invalidPlan.previewRows[1]?.message).toContain('imagen_variante_url');

    const keepParentCsv = parseIncomingCsv(
      [
        'sanity_id,variant_key,sku,nombre,stock,precio,imagen_url',
        'san-stk-01,vk-stk-1,LP-STK-GAT,Sticker Gato Cósmico,20,25.00,',
      ].join('\n'),
    );
    const keepPlan = buildCsvSetImportPlan(keepParentCsv, [makeExistingCatalogRef()]);
    expect(keepPlan.unchangedCount).toBe(1);
    expect(keepPlan.setRows[0]?.remoteImageUrl).toBe('https://cdn.sanity.io/gato.jpg');
  });
});
