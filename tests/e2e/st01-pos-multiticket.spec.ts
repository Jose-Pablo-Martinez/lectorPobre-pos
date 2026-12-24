/**
 * @file st01-pos-multiticket.spec.ts
 * @description Flujo E2E `ST-01` en smartphone `360×800`: multi-ticket concurrente, alta de
 * producto simple (1 toque) y 2 variantes del mismo diseño (2 toques), ausencia de buscador en
 * ticket (`RF-07`), eliminación de 1 ítem y cobro en Efectivo actualizando existencias.
 * @satisfies ST-01, RF-07..RF-13, RF-27, RC-01
 */
import { expect, test } from '@playwright/test';
import { AppShellPage } from './pages/AppShellPage';
import { PosPage } from './pages/PosPage';

test.describe('ST-01 — Multi-ticket y selector visual en smartphone 360×800', () => {
  test('gestiona 2 tickets, variantes, elimina 1 ítem y confirma venta en efectivo sin buscador en ticket', async ({
    page,
  }) => {
    const shell = new AppShellPage(page);
    const pos = new PosPage(page);

    await shell.gotoSeededApp();

    // Crear 2 borradores concurrentes (Cliente A y Cliente B)
    await pos.createTicket('Cliente A');
    await pos.createTicket('Cliente B');
    await pos.selectTicket('Cliente A');

    // 1 toque simple + 2 toques por variante del mismo diseño
    await pos.addSimpleProduct('Sticker Periquito Lector');
    await pos.addProductVariant('Llavero Dragón Acrílico', 'Azul Maya');
    await pos.addProductVariant('Llavero Dragón Acrílico', 'Rosa Mexicano');

    // Abrir ticket en BottomSheet y verificar cero buscador interno (RF-07)
    await pos.openTicketSheetIfMobile();
    await expect(pos.activeTicketSection().locator('input[type="search"]')).toHaveCount(0);
    await expect(pos.activeTicketSection()).toContainText('Sticker Periquito Lector');
    await expect(pos.activeTicketSection()).toContainText('Azul Maya');
    await expect(pos.activeTicketSection()).toContainText('Rosa Mexicano');

    // Quitar Rosa Mexicano (queda Sticker Periquito $25 + Azul Maya $95 = $120.00 MXN)
    await pos.removeTicketItem('Llavero Dragón Acrílico', 'Rosa Mexicano');
    await expect(pos.activeTicketSection()).toContainText('$120.00');

    // Confirmar venta en Efectivo con pulsación sostenida (2 s)
    await pos.openCheckout();
    await pos.selectSinglePaymentMethod('Efectivo');
    const summaryDialog = await pos.confirmCheckoutAndExpectPostSale();
    await expect(summaryDialog).toContainText('$120.00');
    await expect(summaryDialog).toContainText(/\d{2}\/\d{2}\/\d{4}/);
    await pos.closeCheckout();

    // Stock disponible inicial es 14 (18 + 6 ENT - 6 REM - 4 mayorista); tras vender 1 quedan 13
    await expect(
      page.getByRole('button', { name: /Sticker Periquito Lector/i }).first(),
    ).toContainText('13 disponibles');
    // Confirmar que el borrador Cliente B sigue conservado en la lista de tickets abiertos
    await page.getByRole('button', { name: 'Ver tickets abiertos' }).click();
    const listDialog = page.locator('dialog[open]').last();
    await expect(listDialog.getByText('Cliente B')).toBeVisible();
    await shell.closeTopDialog();
  });
});
