/**
 * @file st06-sessions-archive-pdf.spec.ts
 * @description Flujo E2E `ST-06` en tableta `1024×768`: cierre de sesión, consulta en historial
 * archivado (`60 días`), descarga de Ticket PDF real (`%PDF-`) y purga manual con doble confirmación.
 * @satisfies ST-06, RF-16, RF-21..RF-23, RC-03
 */
import { expect, test } from '@playwright/test';
import { AppShellPage } from './pages/AppShellPage';
import { PosPage } from './pages/PosPage';
import { SessionsPage } from './pages/SessionsPage';

test.describe('ST-06 — Historial archivado (60 días), Ticket PDF y purga en 1024×768', () => {
  test('cierra sesión, descarga PDF del ticket archivado y elimina la sesión con doble confirmación', async ({
    page,
  }) => {
    const shell = new AppShellPage(page);
    const pos = new PosPage(page);
    const sessions = new SessionsPage(page);

    await shell.gotoSeededApp();

    // Confirmar una venta en la sesión activa
    await pos.addSimpleProduct('Pin Luna Mérida');
    await pos.openCheckout();
    await pos.selectSinglePaymentMethod('Efectivo');
    await pos.confirmCheckoutAndExpectPostSale();
    await pos.closeCheckout();

    // Realizar corte e inspeccionar la sesión recién archivada
    await shell.navigateTo('Cortes');
    await sessions.executeSessionCut('Bazar Siguiente E2E');
    await sessions.switchTab('Historial archivado');
    await sessions.selectFirstArchivedSession();

    await expect(page.getByText('$120.00 MXN').first()).toBeVisible();
    await sessions.downloadFirstArchivedTicketPdf();

    // Purga manual con doble confirmación (< 60 días)
    await sessions.purgeSelectedArchivedSession();
    await expect(page.getByText('Sin sesiones archivadas')).toBeVisible();
  });
});
