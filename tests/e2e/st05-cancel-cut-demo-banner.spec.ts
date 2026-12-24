/**
 * @file st05-cancel-cut-demo-banner.spec.ts
 * @description Flujo E2E `ST-05` en smartphone `360×800`: cancelación devolviendo piezas al stock,
 * corte excluyendo Terminal (`5 %`) del efectivo físico y persistencia de `DemoBanner` en todas
 * las rutas al activar Modo Demo.
 * @satisfies ST-05, RF-14, RF-17..RF-20, RF-26, RC-03, RC-07
 */
import { expect, test } from '@playwright/test';
import { AppShellPage } from './pages/AppShellPage';
import { PosPage } from './pages/PosPage';
import { SessionsPage } from './pages/SessionsPage';
import { SettingsPage } from './pages/SettingsPage';

test.describe('ST-05 — Cancelación con stock, corte físico vs terminal y DemoBanner en 360×800', () => {
  test('cancela ticket devolviendo stock, excluye terminal del efectivo y mantiene banner demo en todas las rutas', async ({
    page,
  }) => {
    const shell = new AppShellPage(page);
    const pos = new PosPage(page);
    const sessions = new SessionsPage(page);
    const settings = new SettingsPage(page);

    await shell.gotoSeededApp();

    // Venta 1: Efectivo ($25.00)
    await pos.addSimpleProduct('Sticker Periquito Lector');
    await pos.openTicketSheetIfMobile();
    await pos.openCheckout();
    await pos.selectSinglePaymentMethod('Efectivo');
    await pos.confirmCheckoutAndExpectPostSale();
    await pos.closeCheckout();

    // Venta 2: Terminal ($120.00, comisión 5 % = $6.00)
    await pos.addSimpleProduct('Pin Luna Mérida');
    await pos.openTicketSheetIfMobile();
    await pos.openCheckout();
    await pos.selectSinglePaymentMethod('Terminal');
    await pos.confirmCheckoutAndExpectPostSale();
    await pos.closeCheckout();

    // En Cortes, cancelar ticket de $25.00 devolviendo piezas al stock
    await shell.navigateTo('Cortes');
    await sessions.cancelTicketByText('$25.00', true, 'Error de captura E2E');

    // Resumen de corte: efectivo físico = $0.00 (no incluye $120.00 de Terminal), comisión = -$6.00
    await expect(page.getByText('$120.00 MXN').first()).toBeVisible();
    await expect(page.getByText('-$6.00 MXN').first()).toBeVisible();
    await expect(page.getByText('$0.00 MXN').first()).toBeVisible();

    // Volver a POS y confirmar que Sticker Periquito regresó a 14 disponibles (18 + 6 ENT - 6 REM - 4 mayorista)
    await shell.navigateTo('Punto de venta');
    await expect(
      page.getByRole('button', { name: /Sticker Periquito Lector/i }).first(),
    ).toContainText('14 disponibles');

    // Activar Modo Demo en Ajustes y confirmar banner persistente en todas las rutas
    await shell.navigateTo('Ajustes');
    await settings.toggleDemoMode(true);
    await shell.expectDemoBannerVisible();

    for (const section of [
      'Punto de venta',
      'Catálogo',
      'Promociones',
      'Aliados',
      'Cortes',
      'Archivos',
      'Ajustes',
    ] as const) {
      await shell.navigateTo(section);
      await shell.expectDemoBannerVisible();
    }
  });
});
