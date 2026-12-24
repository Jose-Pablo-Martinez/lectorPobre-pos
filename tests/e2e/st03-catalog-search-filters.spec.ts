/**
 * @file st03-catalog-search-filters.spec.ts
 * @description Flujo E2E `ST-03` en smartphone `360×800`: búsqueda difusa con acentos/typos/SKU y
 * filtrado combinado `AND` por categoría y subcategoría en el catálogo de Inventario.
 * @satisfies ST-03, RF-06, RC-01
 */
import { expect, test } from '@playwright/test';
import { AppShellPage } from './pages/AppShellPage';
import { InventoryPage } from './pages/InventoryPage';

test.describe('ST-03 — Búsqueda difusa y filtros combinados AND en 360×800', () => {
  test('encuentra productos con acentos, errores ortográficos o SKU y aplica filtros categoría + subcategoría', async ({
    page,
  }) => {
    const shell = new AppShellPage(page);
    const inventory = new InventoryPage(page);

    await shell.gotoSeededApp();
    await shell.navigateTo('Catálogo');
    await expect(page.getByText('Sticker Periquito Lector')).toBeVisible();

    // Búsqueda insensible a tildes y con typo leve
    await inventory.searchCatalog('perikito');
    await expect(page.getByText('Sticker Periquito Lector')).toBeVisible();
    await expect(page.getByText('Pin Luna Mérida')).toHaveCount(0);

    // Búsqueda exacta por SKU de variante
    await inventory.searchCatalog('LLA-DRG-AZ');
    await expect(page.getByText('Llavero Dragón Acrílico')).toBeVisible();
    await expect(page.getByText('Sticker Periquito Lector')).toHaveCount(0);

    // Limpiar y combinar Categoría (Stickers) + Subcategoría (Holográficos)
    await inventory.clearFilters();
    await inventory.selectCategory('Stickers');
    await inventory.toggleSubcategory('Holográficos');

    await expect(page.getByText('Sticker Periquito Lector')).toBeVisible();
    await expect(page.getByText('Sticker Gato Café')).toBeVisible();
    await expect(page.getByText('Sticker Ajolote Nocturno')).toHaveCount(0);
    await expect(page.getByText('Llavero Dragón Acrílico')).toHaveCount(0);
  });
});
