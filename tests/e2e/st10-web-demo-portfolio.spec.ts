/**
 * @file st10-web-demo-portfolio.spec.ts
 * @description Flujo E2E `ST-10` en móvil (`360×800`) y tableta (`1024×768`) validando la Demo Web
 * estática bajo `/lectorPobre-pos/` con router hash (`VITE_ROUTER_MODE=hash`), siembra automática
 * `portfolio`, miniaturas fotográficas locales, sesiones demo, CSV de prueba, reinicio seguro (`SEC-07`),
 * recarga en subrutas hash y salud de consola/red/`sql-wasm.wasm`.
 * @satisfies ST-10, RC-01, RC-02, RC-07, SEC-07
 */
import { type Page, type Response, expect, test } from '@playwright/test';
import { AppShellPage } from './pages/AppShellPage';
import { CsvSyncPage } from './pages/CsvSyncPage';
import { OnboardingGuidePage } from './pages/OnboardingGuidePage';
import { PosPage } from './pages/PosPage';
import { SessionsPage } from './pages/SessionsPage';
import { SettingsPage } from './pages/SettingsPage';

interface RuntimeTelemetry {
  readonly consoleErrors: string[];
  readonly pageErrors: string[];
  readonly failedResponses: string[];
  wasmResponse: { status: number; contentType: string } | null;
}

function attachRuntimeTelemetry(page: Page): RuntimeTelemetry {
  const telemetry: RuntimeTelemetry = {
    consoleErrors: [],
    pageErrors: [],
    failedResponses: [],
    wasmResponse: null,
  };

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      telemetry.consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    telemetry.pageErrors.push(err.message);
  });
  page.on('response', (res: Response) => {
    const url = res.url();
    if (url.includes('/lectorPobre-pos/wasm/sql-wasm.wasm')) {
      telemetry.wasmResponse = {
        status: res.status(),
        contentType: res.headers()['content-type'] ?? '',
      };
    }
    if (res.status() >= 400) {
      telemetry.failedResponses.push(`${res.status()} ${url}`);
    }
  });
  return telemetry;
}

async function expectHorizontalFit(page: Page): Promise<void> {
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasOverflow).toBe(false);
}

async function expectLoadedDemoThumbnails(page: Page, minCount: number): Promise<void> {
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img')).filter((img) =>
          img.getAttribute('src')?.includes('/lectorPobre-pos/demo-images/'),
        );
        return imgs.filter((img) => img.complete && img.naturalWidth > 0).length;
      }),
    )
    .toBeGreaterThanOrEqual(minCount);
}

async function expectDraftPresence(
  page: Page,
  shell: AppShellPage,
  presentLabels: readonly string[],
  absentLabels: readonly string[] = [],
): Promise<void> {
  if (shell.isMobileViewport()) {
    await page.getByRole('button', { name: 'Ver tickets abiertos' }).click();
    const listDialog = page.locator('dialog[open]').last();
    for (const label of presentLabels) {
      await expect(
        listDialog.getByRole('button', { name: new RegExp(label, 'i') }).first(),
      ).toBeVisible();
    }
    for (const label of absentLabels) {
      await expect(listDialog.getByRole('button', { name: new RegExp(label, 'i') })).toHaveCount(0);
    }
    await shell.closeTopDialog();
    return;
  }
  for (const label of presentLabels) {
    await expect(page.getByRole('tab', { name: new RegExp(label, 'i') })).toBeVisible();
  }
  for (const label of absentLabels) {
    await expect(page.getByRole('tab', { name: new RegExp(label, 'i') })).toHaveCount(0);
  }
}

test.describe('ST-10 — Demo Web de portafolio en GitHub Pages (/lectorPobre-pos/)', () => {
  test('auto-siembra catálogo portfolio, navega las 7 rutas hash, descarga CSVs y reinicia datos demo', async ({
    page,
  }) => {
    const telemetry = attachRuntimeTelemetry(page);
    const shell = new AppShellPage(page);
    const guide = new OnboardingGuidePage(page);
    const pos = new PosPage(page);
    const sessions = new SessionsPage(page);
    const csvSync = new CsvSyncPage(page);
    const settings = new SettingsPage(page);

    // 1. Arranque limpio SIN ?seed=demo: siembra automática portfolio y guía rápida de 1ra vez
    await shell.gotoFirstRunApp('/lectorPobre-pos/');
    await guide.expectOpenOnStep(1, 'Cómo funciona el día a día');
    await expectHorizontalFit(page);
    await guide.clickSkip();
    await guide.expectClosed();

    await page.reload();
    await expect(page.getByText('Sticker Periquito Lector').first()).toBeVisible();
    await guide.expectClosed();

    // 2. Ruta #/pos: DemoBanner persistente, miniaturas reales cargadas y borrador abierto "Mesa 2 · Demo"
    await shell.expectDemoBannerVisible();
    await expect(page).toHaveURL(/\/lectorPobre-pos\/#\/pos$/);
    await expectLoadedDemoThumbnails(page, 5);
    await expectDraftPresence(page, shell, ['Mesa 2 · Demo']);

    // 3. Ruta #/inventory + recarga directa F5
    await shell.navigateTo('Catálogo');
    await expect(page).toHaveURL(/\/lectorPobre-pos\/#\/inventory$/);
    await shell.expectDemoBannerVisible();
    await expect(page.getByText('Sticker Periquito Lector').first()).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/lectorPobre-pos\/#\/inventory$/);
    await expect(page.getByText('Sticker Periquito Lector').first()).toBeVisible();
    await shell.expectDemoBannerVisible();

    // 4. Rutas #/promotions y #/partners
    await shell.navigateTo('Promociones');
    await expect(page).toHaveURL(/\/lectorPobre-pos\/#\/promotions$/);
    await shell.expectDemoBannerVisible();

    await shell.navigateTo('Aliados');
    await expect(page).toHaveURL(/\/lectorPobre-pos\/#\/partners$/);
    await shell.expectDemoBannerVisible();

    // 5. Ruta #/sessions: sesión activa, archivada con corte exacto ($500 + $175 = $675) y recarga F5
    await shell.navigateTo('Cortes');
    await expect(page).toHaveURL(/\/lectorPobre-pos\/#\/sessions$/);
    await shell.expectDemoBannerVisible();
    await expect(page.getByText('FILEY · Stand Demo').first()).toBeVisible();
    await sessions.switchTab('Historial archivado');
    await expect(page.getByText('Bazar Tsunami Mérida · Demo').first()).toBeVisible();
    await sessions.selectFirstArchivedSession();
    await expect(page.getByText('$585.00 MXN').first()).toBeVisible();
    await expect(page.getByText('$387.00 MXN').first()).toBeVisible();
    await expect(page.getByText('$500.00 MXN').first()).toBeVisible();
    await expect(page.getByText('$175.00 MXN').first()).toBeVisible();
    await expect(page.getByText('4 ok / 1 canc.').first()).toBeVisible();

    await page.reload();
    await expect(page).toHaveURL(/\/lectorPobre-pos\/#\/sessions$/);
    await expect(page.getByText('FILEY · Stand Demo').first()).toBeVisible();
    await shell.expectDemoBannerVisible();

    // 6. Ruta #/csv-sync: descarga CSV de prueba, historial inicial y exportación P6.5-C (8 web_sync)
    await shell.navigateTo('Archivos');
    await expect(page).toHaveURL(/\/lectorPobre-pos\/#\/csv-sync$/);
    await shell.expectDemoBannerVisible();

    const sampleCsv = await shell.captureDownload(() =>
      page.getByRole('button', { name: 'Descargar CSV de prueba' }).click(),
    );
    expect(sampleCsv.suggestedFilename).toBe('catalogo_prueba_demo.csv');
    const sampleHeader = sampleCsv.text.trim().split(/\r?\n/)[0] ?? '';
    expect(sampleHeader.split(',')).toHaveLength(15);

    if (shell.isMobileViewport()) {
      await page.getByRole('tab', { name: 'Exportar P6.5-C', exact: true }).click();
    }
    await expect(page.getByText('catalogo_sanity_demo.csv').first()).toBeVisible();

    const exported = await csvSync.exportP65cCsv();
    const exportedLines = exported.text.trim().split(/\r?\n/);
    expect(exportedLines).toHaveLength(9);
    for (const posOnlySku of ['STK-PERI-01', 'PIN-LUN-01', 'LLA-FAN-01']) {
      expect(exported.text).not.toContain(posOnlySku);
    }

    // 7. Ruta #/settings: switch Modo Demo forzado y deshabilitado
    await shell.navigateTo('Ajustes');
    await expect(page).toHaveURL(/\/lectorPobre-pos\/#\/settings$/);
    await shell.expectDemoBannerVisible();
    await settings.expandSection('Modo Demo y diagnóstico local');
    const demoCheckbox = page
      .locator('label:has(input[type="checkbox"])')
      .filter({ hasText: 'Activar Modo Demo' })
      .locator('input[type="checkbox"]');
    await expect(demoCheckbox).toBeChecked();
    await expect(demoCheckbox).toBeDisabled();
    await expect(page.getByText('Forzado por configuración de entorno.')).toBeVisible();

    // 8. Mutar borrador y validar que "Reiniciar datos demo" restaura el estado semilla limpio
    await shell.navigateTo('Punto de venta');
    await pos.createTicket('Ticket Temporal Reset');
    await expectDraftPresence(page, shell, ['Ticket Temporal Reset']);

    await shell.navigateTo('Ajustes');
    await settings.expandSection('Modo Demo y diagnóstico local');
    await page.getByRole('button', { name: 'Reiniciar datos demo' }).click();
    const confirmDialog = page.locator('dialog[open]').last();
    await expect(confirmDialog.getByText('¿Reiniciar datos demo?')).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Reiniciar', exact: true }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.getByText('Datos demo restaurados')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reiniciar datos demo' })).toBeEnabled();

    await shell.navigateTo('Punto de venta');
    await expect(page.getByText('Sticker Periquito Lector').first()).toBeVisible();
    await expectDraftPresence(page, shell, ['Mesa 2 · Demo'], ['Ticket Temporal Reset']);

    // 9. Telemetría limpia: 0 errores de consola/página/HTTP y WASM local 200 OK
    expect(telemetry.wasmResponse).not.toBeNull();
    expect(telemetry.wasmResponse?.status).toBe(200);
    expect(telemetry.wasmResponse?.contentType.toLowerCase()).toContain('wasm');
    expect(telemetry.failedResponses).toEqual([]);
    expect(telemetry.pageErrors).toEqual([]);
    expect(telemetry.consoleErrors).toEqual([]);
  });
});
