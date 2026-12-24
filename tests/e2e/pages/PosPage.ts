/**
 * @file PosPage.ts
 * @description Page Object para `PosView.vue`, pestañas multi-ticket, selector visual (`RF-07`),
 * hoja de descuentos rápidos (`RF-33`) y proceso de cobro con Pago Mixto y pulsación 2 s (`RF-38`).
 * @satisfies ST-01, ST-02, ST-05, ST-06, ST-08, RF-07..RF-13, RF-33, RF-36, RF-38
 */
import { type Locator, type Page, expect } from '@playwright/test';
import { AppShellPage } from './AppShellPage';

export type PaymentLabel = 'Efectivo' | 'Transferencia' | 'Terminal';

export class PosPage {
  private readonly shell: AppShellPage;

  constructor(private readonly page: Page) {
    this.shell = new AppShellPage(page);
  }

  async addSimpleProduct(productName: string): Promise<void> {
    await this.page.getByRole('button', { name: new RegExp(productName, 'i') }).first().click();
  }

  async addProductVariant(productName: string, variantLabel: string): Promise<void> {
    await this.page.getByRole('button', { name: new RegExp(productName, 'i') }).first().click();
    const pickerDialog = this.page.locator('dialog[open]').last();
    await expect(pickerDialog).toBeVisible();
    await pickerDialog
      .locator('label')
      .filter({ hasText: new RegExp(variantLabel, 'i') })
      .first()
      .click();
    await expect(pickerDialog).toBeHidden();
  }

  async createTicket(customerLabel: string): Promise<void> {
    await this.page.getByRole('button', { name: 'Nuevo ticket' }).click();
    const dialog = this.page.locator('dialog[open]').last();
    await expect(dialog).toBeVisible();
    await dialog.locator('input[type="text"]').fill(customerLabel);
    await dialog.getByRole('button', { name: 'Crear ticket' }).click();
    await expect(dialog).toBeHidden();
  }

  async selectTicket(customerLabel: string): Promise<void> {
    if (this.shell.isMobileViewport()) {
      await this.page.getByRole('button', { name: 'Ver tickets abiertos' }).click();
      const listDialog = this.page.locator('dialog[open]').last();
      await expect(listDialog).toBeVisible();
      await listDialog.getByRole('button', { name: new RegExp(customerLabel, 'i') }).first().click();
      await expect(listDialog).toBeHidden();
      return;
    }
    await this.page.getByRole('tab', { name: new RegExp(customerLabel, 'i') }).click();
  }

  activeTicketSection(): Locator {
    return this.page.locator('section[aria-label="Ticket activo"]');
  }

  async openTicketSheetIfMobile(): Promise<void> {
    if (!this.shell.isMobileViewport()) {
      return;
    }
    const trigger = this.page.getByRole('button', { name: /^Ver ticket\s+\d+/i });
    await trigger.click();
    await expect(this.activeTicketSection()).toBeVisible();
  }

  async closeTicketSheetIfMobile(): Promise<void> {
    if (!this.shell.isMobileViewport()) {
      return;
    }
    await this.shell.closeTopDialog();
    await expect(this.page.locator('dialog[open]')).toHaveCount(0);
  }

  async removeTicketItem(itemName: string, variantLabel?: string): Promise<void> {
    const base = variantLabel
      ? this.activeTicketSection()
          .locator('ul[aria-label="Artículos del ticket"] > li')
          .filter({ hasText: itemName })
          .filter({ hasText: variantLabel })
      : this.activeTicketSection();
    await base
      .getByRole('button', { name: new RegExp(`Eliminar ${itemName}`, 'i') })
      .first()
      .click();
  }

  async applyManualFixedDiscount(pesosRaw: string, reason: string): Promise<void> {
    const dialogs = this.page.locator('dialog[open]');
    const openBefore = await dialogs.count();
    await this.activeTicketSection().getByRole('button', { name: 'Aplicar descuento' }).click();
    await expect(dialogs).toHaveCount(openBefore + 1);
    const dialog = dialogs.last();
    await dialog.getByRole('button', { name: /\$/i }).first().click();
    await dialog.locator('input[inputmode="decimal"]').fill(pesosRaw);
    await dialog.locator('input[type="text"]').last().fill(reason);
    await dialog.getByRole('button', { name: /Aplicar descuento/i }).click();
    await expect(dialogs).toHaveCount(openBefore);
  }

  async openCheckout(): Promise<Locator> {
    await this.activeTicketSection().getByRole('button', { name: /^Cobrar \$/ }).click();
    const checkoutDialog = this.page.locator('dialog[open]').last();
    await expect(checkoutDialog.getByText('Cobrar ticket')).toBeVisible();
    return checkoutDialog;
  }

  async selectSinglePaymentMethod(label: PaymentLabel): Promise<void> {
    const dialog = this.page.locator('dialog[open]').last();
    await dialog.getByRole('radio', { name: new RegExp(label, 'i') }).click();
  }

  async enableSplitPayment(cashRaw: string, transferRaw: string): Promise<void> {
    const dialog = this.page.locator('dialog[open]').last();
    await dialog.getByRole('button', { name: 'Dividir pago' }).click();
    // Por defecto están activos Efectivo y Terminal; habilitamos Transferencia antes de quitar Terminal.
    await this.shell.toggleSwitch(dialog, 'Transferencia');
    await this.shell.toggleSwitch(dialog, 'Terminal');
    await dialog.getByLabel('Monto en Efectivo').fill(cashRaw);
    await dialog.getByLabel('Monto en Transferencia').fill(transferRaw);
  }

  async setCashTendered(pesosRaw: string): Promise<void> {
    const dialog = this.page.locator('dialog[open]').last();
    await dialog.getByLabel('Efectivo recibido ($ MXN)').fill(pesosRaw);
  }

  async confirmCheckoutAndExpectPostSale(): Promise<Locator> {
    const dialog = this.page.locator('dialog[open]').last();
    const holdButton = dialog.getByRole('button', { name: /^Cobrar \$/ });
    await this.shell.holdToConfirm(holdButton, async () => {
      await expect(dialog.getByText('Venta registrada')).toBeVisible();
    });
    return dialog;
  }

  async downloadPostSaleTicketPdf(): Promise<void> {
    const dialog = this.page.locator('dialog[open]').last();
    await this.shell.expectValidPdfDownload(
      () => dialog.getByRole('button', { name: 'Compartir ticket PDF' }).click(),
      /\.pdf$/i,
    );
  }

  async closeCheckout(): Promise<void> {
    await this.shell.closeTopDialog();
  }
}
