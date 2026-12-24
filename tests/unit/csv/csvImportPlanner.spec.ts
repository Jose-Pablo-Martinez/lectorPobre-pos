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
});
