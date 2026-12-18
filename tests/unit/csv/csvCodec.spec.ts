/**
 * @file csvCodec.spec.ts
 * @description Pruebas unitarias del parser CSV UTF-8 (`BOM`, `;`/`,`, límites `P6.5-C`),
 * serializador exclusivo `web_sync` y defensa anti-CSV Formula Injection (`UT-CSV-01..03/05/06`, `SEC-05`).
 * @satisfies RF-03, RF-04, RNF-05, RNF-08
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CSV_MAX_BYTES,
  CSV_MAX_COLUMNS,
  CSV_MAX_ROWS,
  P65C_EXPORT_HEADERS,
  UTF8_BOM,
  parseIncomingCsv,
  sanitizeCsvCell,
  serializeP65cExportCsv,
} from '@/core/services/csvCodec';
import { expectAppError } from '../../factories/assertAppError';
import { makeProduct, makeVariant } from '../../factories/productFactory';

function loadCsvFixture(fileName: string): string {
  return readFileSync(resolve(__dirname, '../../fixtures', fileName), 'utf8');
}

describe('csvCodec — parseo RFC 4180, límites P6.5-C y anti-inyección [UT-CSV-01..03/05/06, SEC-05]', () => {
  it('remueve UTF-8 BOM, soporta CRLF de Excel Windows y comillas con comas internas [UT-CSV-01/02]', () => {
    const rawWithBom = `${UTF8_BOM}${loadCsvFixture('catalog_set_valid.csv').replaceAll('\n', '\r\n')}`;

    const parsed = parseIncomingCsv(rawWithBom);

    expect(parsed.delimiter).toBe(',');
    expect(parsed.headers).toContain('variant_key');
    expect(parsed.rows).toHaveLength(7);
    expect(parsed.rows[0]?.nombre).toBe('Llavero Dragón, edición bazar');
    expect(parsed.rows[0]?.variant_key).toBe('vk-ch-nrm');
  });

  it('autodetecta delimitador punto y coma (;) e ignora delimitadores dentro de comillas en cabecera [UT-CSV-02]', () => {
    const rawSemicolon = [
      'sanity_id;variant_key;sku;nombre;stock;precio',
      'san-1;vk-1;LP-01;"Sticker; edición especial";10;35.00',
    ].join('\r\n');

    const parsed = parseIncomingCsv(rawSemicolon);

    expect(parsed.delimiter).toBe(';');
    expect(parsed.rows[0]?.nombre).toBe('Sticker; edición especial');
    expect(parsed.rows[0]?.stock).toBe('10');

    const quotedHeaderCommas = parseIncomingCsv('"sanity_id;x",stock\nsan-1,5');
    expect(quotedHeaderCommas.delimiter).toBe(',');
  });

  it('rechaza archivos binarios, vacíos, solo delimitadores, comillas rotas, columnas inconsistentes y cabeceras inválidas [UT-CSV-03]', () => {
    expectAppError(() => parseIncomingCsv('sanity_id,stock\n\0abc,5'), 'INVALID_CSV_FORMAT');
    expectAppError(() => parseIncomingCsv(`${UTF8_BOM}   \r\n`), 'INVALID_CSV_FORMAT');
    expectAppError(() => parseIncomingCsv('""\n'), 'INVALID_CSV_FORMAT');
    expectAppError(
      () => parseIncomingCsv('sanity_id,nombre\nsan-1,"Sin cerrar'),
      'INVALID_CSV_FORMAT',
    );
    expectAppError(() => parseIncomingCsv('sanity_id,stock\nsan-1,10,extra'), 'INVALID_CSV_FORMAT');
    expectAppError(() => parseIncomingCsv('sanity_id,,stock\nsan-1,x,5'), 'INVALID_CSV_HEADER');
    expectAppError(() => parseIncomingCsv('sanity_id,sanity_id\na,b'), 'INVALID_CSV_HEADER');
  });

  it('rechaza archivos que exceden 1 MB, 2,000 filas o 15 columnas [UT-CSV-03]', () => {
    expectAppError(
      () => parseIncomingCsv('sanity_id,stock\nsan-1,5', CSV_MAX_BYTES + 1),
      'CSV_LIMIT_EXCEEDED',
    );

    const tooManyCols = Array.from({ length: CSV_MAX_COLUMNS + 1 }, (_, idx) => `c${idx}`).join(
      ',',
    );
    expectAppError(
      () => parseIncomingCsv(`${tooManyCols}\n${'1,'.repeat(CSV_MAX_COLUMNS)}1`),
      'CSV_LIMIT_EXCEEDED',
    );

    const rows = Array.from({ length: CSV_MAX_ROWS + 1 }, (_, idx) => `san-${idx},1`).join('\n');
    expectAppError(() => parseIncomingCsv(`sanity_id,stock\n${rows}`), 'CSV_LIMIT_EXCEEDED');
  });

  it('exporta CSV P6.5-C v2 exclusivamente para productos web_sync con sanity_id válido [UT-CSV-05]', () => {
    const csv = serializeP65cExportCsv([
      {
        product: makeProduct({
          productScope: 'web_sync',
          sanityId: 'san-web-1',
          slug: 'print-lucha',
          isActive: true,
        }),
        variant: makeVariant({
          sanityVariantKey: 'vk-carta',
          sku: 'LP-PRT-C',
          stock: 4,
          priceCents: 12050,
          isActive: true,
          updatedAt: '2026-12-18T14:00:00.000Z',
        }),
      },
      {
        product: makeProduct({
          productScope: 'web_sync',
          sanityId: 'san-web-inactive',
          slug: null,
          isActive: false,
        }),
        variant: makeVariant({
          sanityVariantKey: null,
          sku: null,
          stock: 0,
          priceCents: 2500,
          isActive: false,
          updatedAt: '2026-12-18T14:05:00.000Z',
        }),
      },
      {
        product: makeProduct({ productScope: 'pos_only', sanityId: null, slug: 'exclusivo-bazar' }),
        variant: makeVariant({ sku: 'LP-POS-99', stock: 30, priceCents: 5000 }),
      },
    ]);

    const reparsed = parseIncomingCsv(csv);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(reparsed.headers).toEqual([...P65C_EXPORT_HEADERS]);
    expect(reparsed.rows).toHaveLength(2);
    expect(reparsed.rows[0]).toEqual({
      sanity_id: 'san-web-1',
      variant_key: 'vk-carta',
      sku: 'LP-PRT-C',
      slug: 'print-lucha',
      stock: '4',
      precio: '120.50',
      activo: 'true',
      updated_at: '2026-12-18T14:00:00.000Z',
      motivo: 'Corte POS LectorPobre',
    });
    expect(reparsed.rows[1]).toEqual({
      sanity_id: 'san-web-inactive',
      variant_key: '',
      sku: '',
      slug: '',
      stock: '0',
      precio: '25.00',
      activo: 'false',
      updated_at: '2026-12-18T14:05:00.000Z',
      motivo: 'Corte POS LectorPobre',
    });
  });

  it('neutraliza prefijos peligrosos contra CSV Formula Injection desde fixture malicioso [UT-CSV-06, SEC-05]', () => {
    expect(sanitizeCsvCell('')).toBe('');
    expect(sanitizeCsvCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(sanitizeCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvCell('-2')).toBe("'-2");
    expect(sanitizeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(sanitizeCsvCell('\tevil')).toBe("'\tevil");
    expect(sanitizeCsvCell('\revil')).toBe("'\revil");
    expect(sanitizeCsvCell('Llavero normal')).toBe('Llavero normal');

    const maliciousTable = parseIncomingCsv(loadCsvFixture('catalog_malicious_formulas.csv'));
    const row = maliciousTable.rows[0]!;
    const exported = serializeP65cExportCsv(
      [
        {
          product: makeProduct({
            productScope: 'web_sync',
            sanityId: row.sanity_id!,
            slug: row.slug ?? null,
          }),
          variant: makeVariant({
            sanityVariantKey: row.variant_key ?? null,
            sku: row.sku ?? null,
            stock: Number(row.stock),
            priceCents: 4000,
          }),
          reason: row.motivo,
        },
      ],
      { includeBom: false },
    );

    expect(exported.startsWith(UTF8_BOM)).toBe(false);
    expect(exported).toContain("'=CMD('calc')");
    expect(exported).toContain("'+slug-inseguro");
    expect(exported).toContain("'-ajuste-peligroso");
  });

  it('rechaza exportación cuando supera 2,000 filas o 1 MB de bytes', () => {
    const webSource = {
      product: makeProduct({ productScope: 'web_sync', sanityId: 'san-huge', slug: 's' }),
      variant: makeVariant({ sanityVariantKey: 'vk-1', sku: 'LP-1', priceCents: 1000 }),
    };

    const overRowLimit = Array.from({ length: CSV_MAX_ROWS + 1 }, () => webSource);
    expectAppError(() => serializeP65cExportCsv(overRowLimit), 'CSV_LIMIT_EXCEEDED');

    const giantReason = 'A'.repeat(600);
    const overByteLimit = Array.from({ length: CSV_MAX_ROWS }, () => ({
      ...webSource,
      reason: giantReason,
    }));
    expectAppError(() => serializeP65cExportCsv(overByteLimit), 'CSV_LIMIT_EXCEEDED');
  });
});
