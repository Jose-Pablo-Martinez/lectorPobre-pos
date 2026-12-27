/**
 * @file st04-csv-import-export.spec.ts
 * @description Flujo E2E `ST-04` en tableta `1024×768`: importación CSV v2 (`set` agrupado con
 * defensa XSS `SEC-04`, seguido de `delta` `+2`), y exportación `P6.5-C` v2 excluyendo `pos_only`.
 * @satisfies ST-04, RF-03, RF-04, RNF-05, RNF-08, SEC-04, SEC-05
 */
import { expect, test } from '@playwright/test';
import { AppShellPage } from './pages/AppShellPage';
import { CsvSyncPage } from './pages/CsvSyncPage';

const XSS_TITLE = 'Print E2E <img src=x onerror=alert(1)>';
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('ST-04 — Importación CSV set/delta Dry-Run y exportación P6.5-C en 1024×768', () => {
  test('importa CSV set y delta en memoria sin ejecutar XSS y exporta solo variantes web_sync', async ({
    page,
  }) => {
    const shell = new AppShellPage(page);
    const csvSync = new CsvSyncPage(page);

    await shell.gotoSeededApp();
    await shell.navigateTo('Archivos');
    await expect(page.getByText('Importar archivo CSV')).toBeVisible();

    // 1. Importación CSV modo set: 1 producto nuevo web_sync con 2 variantes
    const setCsv = [
      'sanity_id,variant_key,sku,nombre,variante,categoria,stock,precio,activo',
      `san-e2e-1,vk-a,E2E-A,"${XSS_TITLE}",A6,Prints,3,65.00,true`,
      `san-e2e-1,vk-b,E2E-B,"${XSS_TITLE}",A5,Prints,5,115.00,true`,
    ].join('\n');

    await csvSync.uploadInMemoryCsv('catalogo-web-e2e.csv', setCsv);
    // Defensa XSS SEC-04: el payload debe verse como texto literal sin inyectar <img>
    await expect(page.locator('img[src="x"]')).toHaveCount(0);
    await expect(page.getByText(XSS_TITLE).first()).toBeVisible();
    await csvSync.applyDryRunChanges();

    // 2. Importación CSV modo delta (+2 al SKU E2E-A)
    await csvSync.selectMode('Sumar o restar piezas (+N / -N)');
    const deltaCsv = 'sku,delta,motivo\nE2E-A,+2,Reposición taller E2E';
    await csvSync.uploadInMemoryCsv('delta-e2e.csv', deltaCsv);
    await csvSync.applyDryRunChanges();

    // 3. Exportar CSV P6.5-C: solo web_sync (2 variantes), excluye los productos pos_only del demo
    await expect(page.getByText('Variantes listas para exportar')).toBeVisible();
    const exported = await csvSync.exportP65cCsv();
    const lines = exported.text.trim().split(/\r?\n/);

    expect(lines[0]).toBe('sanity_id,variant_key,sku,slug,stock,precio,activo,updated_at,motivo');
    expect(lines).toHaveLength(3);
    expect(exported.text).toContain('E2E-A');
    expect(exported.text).toContain(',5,65.00,');
    expect(exported.text).toContain('E2E-B');
    expect(exported.text).not.toContain('STK-PERI-01');
    expect(exported.text).not.toContain('PIN-LUN-01');
  });

  test('actualiza solo imagen, cambia categoría/subcategoría, preserva columnas ausentes/vacías y descarga miniaturas', async ({
    page,
  }) => {
    const shell = new AppShellPage(page);
    const csvSync = new CsvSyncPage(page);

    // 1. Sin red hacia cdn.sanity.io: la miniatura queda pendiente tras importar
    await page.route('https://cdn.sanity.io/**', (route) => route.abort());

    await shell.gotoSeededApp();
    await shell.navigateTo('Archivos');
    await expect(page.getByText('Importar archivo CSV')).toBeVisible();

    const initialCsv = [
      'sanity_id,variant_key,sku,nombre,categoria,subcategorias,stock,precio,activo,imagen_url',
      'san-v120-1,vk-1,E2E-IMG-1,Print Nocturno E2E,Prints,Nocturno,4,90.00,true,https://cdn.sanity.io/images/demo/prod/old.png?w=600',
    ].join('\n');

    await csvSync.uploadInMemoryCsv('v120-inicial.csv', initialCsv);
    await csvSync.applyDryRunChanges();
    await expect(
      csvSync.thumbnailSection().getByText('1 miniatura pendiente de descarga (1 principales · 0 variantes)'),
    ).toBeVisible();
    await expect(
      csvSync.thumbnailSection().getByText('Detalle de fallos (1)'),
    ).toBeVisible();
    await expect(
      csvSync.thumbnailSection().getByText('Error de red'),
    ).toBeVisible();
    await expect(
      csvSync.thumbnailSection().getByRole('button', { name: 'Reintentar fallos de red (1)' }),
    ).toBeEnabled();
    await expect(csvSync.thumbnailSection()).not.toContainText('(sin red)');

    // 2. Cambio exclusivo de imagen_url (mismo stock, precio, nombre y taxonomía)
    const imageOnlyCsv = [
      'sanity_id,variant_key,sku,nombre,categoria,subcategorias,stock,precio,activo,imagen_url',
      'san-v120-1,vk-1,E2E-IMG-1,Print Nocturno E2E,Prints,Nocturno,4,90.00,true,https://cdn.sanity.io/images/demo/prod/new.png',
    ].join('\n');

    await csvSync.uploadInMemoryCsv('v120-imagen.csv', imageOnlyCsv);
    await expect(page.locator('dl').filter({ hasText: 'Actualizar' }).getByText('1', { exact: true }).first()).toBeVisible();
    await expect(
      page.getByRole('list', { name: 'Vista previa de filas CSV' }).getByText(/imagen/i),
    ).toBeVisible();
    await csvSync.applyDryRunChanges();

    // 3. Cambio de categoría y subcategoría omitiendo la columna imagen_url
    const taxonomyCsv = [
      'sanity_id,variant_key,sku,nombre,categoria,subcategorias,stock,precio,activo',
      'san-v120-1,vk-1,E2E-IMG-1,Print Nocturno E2E,Stickers,Holográficos,4,90.00,true',
    ].join('\n');

    await csvSync.uploadInMemoryCsv('v120-taxonomia.csv', taxonomyCsv);
    await expect(page.getByText(/Hay cambios de categoría en este archivo/)).toBeVisible();
    await csvSync.applyDryRunChanges();

    // 4. Columna categoria vacía y sin subcategorias/imagen_url: preserva valores actuales (Sin cambios)
    const emptyCategoryCsv = [
      'sanity_id,variant_key,sku,nombre,categoria,stock,precio,activo',
      'san-v120-1,vk-1,E2E-IMG-1,Print Nocturno E2E,,4,90.00,true',
    ].join('\n');

    await csvSync.uploadInMemoryCsv('v120-preservar.csv', emptyCategoryCsv);
    await expect(
      page.locator('dl div').filter({ hasText: 'Sin cambios' }).getByText('1', { exact: true }),
    ).toBeVisible();
    await expect(
      page.locator('dl div').filter({ hasText: 'Actualizar' }).getByText('0', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Descartar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Descartar', exact: true })).toHaveCount(0);

    // 5. Esperar fin de la sincronización silenciosa previa antes de restablecer la red simulada
    await expect(
      csvSync.thumbnailSection().getByRole('button', { name: 'Reintentar fallos de red (1)' }),
    ).toBeEnabled();
    await page.unroute('https://cdn.sanity.io/**');
    await page.route('https://cdn.sanity.io/**', (route) =>
      route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG_BUFFER }),
    );
    await csvSync.clickDownloadThumbnails();
    await expect(
      csvSync.thumbnailSection().getByText('Miniaturas listas para uso sin conexión'),
    ).toBeVisible();
    await expect(csvSync.thumbnailSection().getByText(/Detalle de fallos/)).toHaveCount(0);

    // 6. Confirmar en Catálogo que el producto conserva la nueva categoría Stickers
    await shell.navigateTo('Catálogo');
    await expect(page.getByText('Print Nocturno E2E')).toBeVisible();
    await expect(
      page.locator('article').filter({ hasText: 'Print Nocturno E2E' }).getByText('Stickers'),
    ).toBeVisible();
  });

  test('diferencia fallo de red del padre (reintentable) y HTTP 404 en variante (no reintentable)', async ({
    page,
  }) => {
    const shell = new AppShellPage(page);
    const csvSync = new CsvSyncPage(page);

    await page.route('https://cdn.sanity.io/images/demo/prod/parent-retry.png**', (route) =>
      route.abort(),
    );
    await page.route('https://cdn.sanity.io/images/demo/prod/variant-404.png**', (route) =>
      route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not Found' }),
    );

    await shell.gotoSeededApp();
    await shell.navigateTo('Archivos');

    const csv = [
      'sanity_id,variant_key,sku,nombre,variante,categoria,stock,precio,activo,imagen_url,imagen_variante_url',
      'san-diag-e2e,vk-1,DIAG-1,Llavero Mix E2E,Rojo,Llaveros,2,80.00,true,https://cdn.sanity.io/images/demo/prod/parent-retry.png,https://cdn.sanity.io/images/demo/prod/variant-404.png',
    ].join('\n');

    await csvSync.uploadInMemoryCsv('diagnostico-v121.csv', csv);
    await csvSync.applyDryRunChanges();

    const section = csvSync.thumbnailSection();
    await expect(
      section.getByText('2 miniaturas pendientes de descarga (1 principales · 1 variantes)'),
    ).toBeVisible();
    await expect(section.getByText('Detalle de fallos (2)')).toBeVisible();
    await expect(section.getByText('Error de red')).toBeVisible();
    await expect(section.getByText('Revisar CSV / imagen')).toBeVisible();
    await expect(section.getByRole('button', { name: 'Reintentar fallos de red (1)' })).toBeEnabled();
    const failureList = section.getByRole('list', { name: 'Miniaturas con fallo de descarga' });
    await expect(failureList.getByRole('button', { name: 'Reintentar Llavero Mix E2E' })).toHaveCount(
      1,
    );

    // Restablecer solo la URL del padre: al reintentar desaparece el fallo de red y queda solo el 404
    await page.unroute('https://cdn.sanity.io/images/demo/prod/parent-retry.png**');
    await page.route('https://cdn.sanity.io/images/demo/prod/parent-retry.png**', (route) =>
      route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG_BUFFER }),
    );
    await csvSync.clickDownloadThumbnails();

    await expect(section.getByText('Detalle de fallos (1)')).toBeVisible();
    await expect(section.getByText('Revisar CSV / imagen')).toBeVisible();
    await expect(section.getByText('Error de red')).toHaveCount(0);
    await expect(failureList.getByRole('button', { name: /^Reintentar / })).toHaveCount(0);
    await expect(section.getByRole('button', { name: 'Descargar miniaturas' })).toBeDisabled();
  });
});
