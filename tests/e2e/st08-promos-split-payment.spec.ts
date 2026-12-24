/**
 * @file st08-promos-split-payment.spec.ts
 * @description Flujo E2E `ST-08` (ejecutado en `360×800` y `1024×768`): promoción automática
 * `3 Stickers por $60`, descuento manual `$10.00`, Pago Mixto (`$30.00` Efectivo + `$20.00`
 * Transferencia), calculadora de cambio, descarga Ticket PDF (`%PDF-`) y validación en Cortes.
 * @satisfies ST-08, RF-32..RF-34, RF-36, RF-38
 */
import { expect, test } from '@playwright/test';
import { AppShellPage } from './pages/AppShellPage';
import { PosPage } from './pages/PosPage';

test.describe('ST-08 — Promoción automática, descuento manual, Pago Mixto y Ticket PDF', () => {
  test('aplica 3x$60, descuento manual, cobra mixto con cambio y cuadra exacto en Cortes', async ({
    page,
  }) => {
    const shell = new AppShellPage(page);
    const pos = new PosPage(page);

    await shell.gotoSeededApp();

    // Agregar 3 Stickers Periquito ($75 regular -> promo automática 3 Stickers por $60 = -$15)
    await pos.addSimpleProduct('Sticker Periquito Lector');
    await pos.addSimpleProduct('Sticker Periquito Lector');
    await pos.addSimpleProduct('Sticker Periquito Lector');

    await pos.openTicketSheetIfMobile();
    await expect(pos.activeTicketSection()).toContainText('3 Stickers por $60');
    await expect(pos.activeTicketSection()).toContainText('$60.00');

    // Descuento manual de $10.00 -> Total final $50.00 MXN
    await pos.applyManualFixedDiscount('10', 'Cliente frecuente E2E');
    await expect(pos.activeTicketSection()).toContainText('$50.00');

    // Cobro con Pago Mixto: $30 Efectivo + $20 Transferencia y cambio sobre $50
    await pos.openCheckout();
    await pos.enableSplitPayment('30', '20');
    await pos.setCashTendered('50');
    await expect(page.locator('dialog[open]').last()).toContainText('$20.00');

    const postSale = await pos.confirmCheckoutAndExpectPostSale();
    await expect(postSale).toContainText('$50.00');
    await expect(postSale).toContainText('Efectivo');
    await expect(postSale).toContainText('Transferencia');
    await pos.downloadPostSaleTicketPdf();
    await pos.closeCheckout();

    // Validar desglose exacto en Cortes ($30 Efectivo + $20 Transferencia = $50 Ingreso bruto)
    await shell.navigateTo('Cortes');
    await expect(page.getByText('$50.00 MXN').first()).toBeVisible();
    await expect(page.getByText('$30.00 MXN').first()).toBeVisible();
    await expect(page.getByText('$20.00 MXN').first()).toBeVisible();
  });
});
