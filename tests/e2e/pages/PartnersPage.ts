/**
 * @file PartnersPage.ts
 * @description Page Object para `PartnersView.vue`: selección de aliado, remisión en consignación
 * (`REM-` + PDF), liquidación (`LIQ-` + PDF) y reporte cronológico independiente (`RF-29`..`RF-31`).
 * @satisfies ST-07, RF-29, RF-30, RF-31
 */
import { type Page, expect } from '@playwright/test';
import { AppShellPage } from './AppShellPage';

export class PartnersPage {
  private readonly shell: AppShellPage;

  constructor(private readonly page: Page) {
    this.shell = new AppShellPage(page);
  }

  async switchTab(label: 'Aliados' | 'Reporte cronológico'): Promise<void> {
    await this.page.getByRole('tab', { name: label, exact: true }).click();
  }

  async selectPartner(name: string): Promise<void> {
    await this.page.getByRole('button', { name: new RegExp(name, 'i') }).first().click();
    await expect(this.page.getByRole('heading', { name })).toBeVisible();
  }

  async dispatchConsignmentAndDownloadPdf(productName: string, notes: string): Promise<void> {
    await this.page.getByRole('button', { name: 'Enviar consignación' }).click();
    const dialog = this.page.locator('dialog[open]').last();
    await expect(dialog.getByText('Enviar en consignación')).toBeVisible();
    await dialog.getByRole('button', { name: new RegExp(productName, 'i') }).first().click();
    await dialog.locator('textarea').fill(notes);
    await dialog.getByRole('button', { name: 'Registrar remisión' }).click();
    await expect(dialog.getByRole('button', { name: 'Compartir PDF' })).toBeVisible();
    await this.shell.expectValidPdfDownload(
      () => dialog.getByRole('button', { name: 'Compartir PDF' }).click(),
      /^remision-.*\.pdf$/i,
    );
    await this.shell.closeTopDialog();
  }

  async settleFirstBalanceAndDownloadPdf(notes: string): Promise<void> {
    await this.page.getByRole('button', { name: 'Liquidar', exact: true }).click();
    const dialog = this.page.locator('dialog[open]').last();
    await expect(dialog.getByText('Liquidar consignación')).toBeVisible();
    await dialog.getByRole('button', { name: 'Todo', exact: true }).first().click();
    await dialog.locator('textarea').fill(notes);
    await dialog.getByRole('button', { name: 'Confirmar liquidación' }).click();
    await expect(dialog.getByText('Liquidación registrada')).toBeVisible();
    await this.shell.expectValidPdfDownload(
      () => dialog.getByRole('button', { name: 'Compartir PDF' }).click(),
      /^liquidacion-.*\.pdf$/i,
    );
    await this.shell.closeTopDialog();
  }
}
