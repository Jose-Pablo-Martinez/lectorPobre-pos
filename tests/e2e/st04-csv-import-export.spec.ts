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
});
