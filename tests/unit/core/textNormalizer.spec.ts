/**
 * @file textNormalizer.spec.ts
 * @description Pruebas unitarias de normalización Unicode, sinónimos, tolerancia a typos
 * (Levenshtein), prevención de falsos positivos en tokens cortos, búsqueda por SKU/variantes
 * y filtrado combinado `AND` (`UT-DOM-07`).
 * @satisfies RF-06, RNF-04, RNF-05
 */
import { describe, expect, it } from 'vitest';
import {
  buildCatalogSearchIndex,
  buildProductSearchTokens,
  filterCatalogProducts,
  levenshteinDistance,
  matchesCatalogFilters,
  matchesSearchTokens,
  normalizeText,
  tokenizeQuery,
} from '@/core/services/textNormalizer';
import {
  makeProductWithVariants,
  makeVariant,
  makeVariantAttribute,
} from '../../factories/productFactory';

describe('textNormalizer — búsqueda difusa y filtros combinados AND [UT-DOM-07]', () => {
  it('normaliza acentos, mayúsculas y puntuación manteniendo regexes lineales', () => {
    expect(normalizeText('  Llavero Dragón (Ed. Especial)!  ')).toBe('llavero dragon ed especial');
    expect(normalizeText('')).toBe('');
    expect(tokenizeQuery('Acrílico acrílico   Holográfico')).toEqual(['acrilico', 'holografico']);
    expect(tokenizeQuery('   ')).toEqual([]);
  });

  it('calcula distancia Levenshtein iterativa sin confundir tokens cortos en falsos positivos', () => {
    expect(levenshteinDistance('dragon', 'dragon')).toBe(0);
    expect(levenshteinDistance('', 'pin')).toBe(3);
    expect(levenshteinDistance('pin', '')).toBe(3);
    expect(levenshteinDistance('dragom', 'dragon')).toBe(1);

    // Token corto (<= 3 chars) "lee" no debe hacer match difuso con "libre" aunque comparten L
    expect(matchesSearchTokens(['lucha', 'libre'], ['lee'])).toBe(false);
    // Token largo >= 4 chars con distancia 1 sí coincide ("cosmico" vs "cosnico")
    expect(matchesSearchTokens(['cosmico'], ['cosnico'])).toBe(true);
  });

  it('encuentra coincidencias con sinónimos ("yavero dragon"), prefijos, SKU y filtro AND [UT-DOM-07]', () => {
    const product = makeProductWithVariants({
      name: 'Llavero Dragón Cósmico',
      categoryId: 'cat-keychains',
      subcategoryIds: ['sub-acrylic', 'sub-lucha'],
      keywords: ['fantasia'],
      variants: [
        makeVariant({
          id: 'v-holo',
          sku: 'LP-DRG-HOLO',
          label: 'Grande · Holográfico',
          isActive: true,
          attributes: [
            makeVariantAttribute({
              variantId: 'v-holo',
              attrName: 'Acabado',
              attrValue: 'Holográfico',
            }),
          ],
        }),
        makeVariant({
          id: 'v-hidden',
          sku: 'LP-OCULTO',
          label: 'Descontinuado',
          isActive: false,
        }),
      ],
    });

    const tokens = buildProductSearchTokens(product);
    expect(tokens).not.toContain('descontinuado');

    expect(matchesCatalogFilters(product, { query: 'yavero dragon' })).toBe(true);
    expect(matchesCatalogFilters(product, { query: 'cosnico' })).toBe(true);
    expect(
      matchesCatalogFilters(product, {
        query: 'lp drg holo',
        categoryId: 'cat-keychains',
        subcategoryIds: ['sub-acrylic', 'sub-lucha'],
      }),
    ).toBe(true);
    expect(
      matchesCatalogFilters(product, {
        query: 'dragon',
        categoryId: 'cat-keychains',
        subcategoryIds: ['sub-acrylic', 'sub-resina'],
      }),
    ).toBe(false);
    expect(matchesCatalogFilters(product, { query: 'dragon', categoryId: 'cat-pins' })).toBe(false);
    expect(matchesSearchTokens(tokens, [])).toBe(true);
    expect(matchesSearchTokens([], ['dragon'])).toBe(false);
    expect(matchesCatalogFilters(product, { query: 'calavera' })).toBe(false);
    expect(matchesCatalogFilters(product, { query: '', categoryId: 'cat-keychains' })).toBe(true);

    const inactiveProduct = makeProductWithVariants({
      id: 'prod-inactive',
      slug: null,
      isActive: false,
      variants: [makeVariant({ sku: null, isActive: true, attributes: undefined })],
    });
    expect(matchesCatalogFilters(inactiveProduct, { query: '' })).toBe(false);
    expect(
      matchesCatalogFilters(inactiveProduct, { query: 'llavero', includeInactive: true }),
    ).toBe(true);

    const searchIndex = buildCatalogSearchIndex(
      [product, inactiveProduct],
      [{ id: 'cat-keychains', name: 'Llaveros Mérida' }],
      [
        { id: 'sub-acrylic', name: 'Acrílico Tornasol' },
        { id: 'sub-lucha', name: 'Edición Especial' },
      ],
    );
    expect(
      filterCatalogProducts([product, inactiveProduct], { query: 'dragon' }, searchIndex),
    ).toEqual([product]);
    // Etiquetas/keywords, categoría, subcategoría, mayúsculas/tildes y typo de hasta 2 letras en >= 7 chars
    expect(
      filterCatalogProducts([product, inactiveProduct], { query: 'FANTASÍA' }, searchIndex),
    ).toEqual([product]);
    expect(
      filterCatalogProducts([product, inactiveProduct], { query: 'merida' }, searchIndex),
    ).toEqual([product]);
    expect(
      filterCatalogProducts([product, inactiveProduct], { query: 'tornasol' }, searchIndex),
    ).toEqual([product]);
    expect(
      filterCatalogProducts([product, inactiveProduct], { query: 'hologrfic' }, searchIndex),
    ).toEqual([product]);
    expect(filterCatalogProducts([product, inactiveProduct], { query: '' })).toEqual([product]);
  });
});
