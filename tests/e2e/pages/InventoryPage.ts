/**
 * @file InventoryPage.ts
 * @description Page Object para `InventoryView.vue`: filtros AND, búsqueda difusa, Nota de Entrada
 * `ENT-` con PDF y reporte PDF de inventario completo (`RF-39`).
 * @satisfies ST-03, ST-07, RF-06, RF-28, RF-39
 */
import { type Page, expect } from '@playwright/test';
import { AppShellPage } from './AppShellPage';

export class InventoryPage {
  private readonly shell: AppShellPage;

  constructor(private readonly page: Page) {
    this.shell = new AppShellPage(page);
  }

  async switchTab(label: 'Catálogo' | 'Entradas'): Promise<void> {
    await this.page.getByRole('tab', { name: label, exact: true }).click();
  }

  async searchCatalog(query: string): Promise<void> {
    await this.page.getByLabel('Buscar en inventario').fill(query);
  }

  async selectCategory(categoryName: string): Promise<void> {
    const filters = this.page.locator('section[aria-label="Filtros del catálogo de inventario"]');
    await filters.getByLabel('Categoría').click();
    const dialog = this.page.locator('dialog[open]').last();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: categoryName, exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  async toggleSubcategory(subcategoryName: string): Promise<void> {
    await this.page
      .locator('fieldset[aria-label="Filtrar por subcategorías"]')
      .getByRole('button', { name: subcategoryName, exact: true })
      .click();
  }

  async clearFilters(): Promise<void> {
    await this.page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
  }

  async exportStockPdf(includeCosts: boolean): Promise<void> {
    await this.page.getByRole('button', { name: 'Exportar PDF' }).click();
    const dialog = this.page.locator('dialog[open]').last();
    await expect(dialog.getByText('Exportar reporte PDF')).toBeVisible();
    if (includeCosts) {
      await this.shell.toggleSwitch(dialog, 'Incluir costos de producción');
    }
    await this.shell.expectValidPdfDownload(
      () => dialog.getByRole('button', { name: 'Exportar PDF' }).click(),
      /^inventario-stock-.*\.pdf$/i,
    );
    await expect(dialog).toBeHidden();
  }

  async createEntryNoteAndDownloadPdf(productName: string, notes: string): Promise<void> {
    await this.switchTab('Entradas');
    await this.page.getByRole('button', { name: 'Nueva entrada' }).click();
    const dialog = this.page.locator('dialog[open]').last();
    await expect(dialog.getByText('Agregar artículos recibidos')).toBeVisible();
    await dialog.getByRole('button', { name: new RegExp(productName, 'i') }).first().click();
    await dialog.locator('textarea').fill(notes);
    await dialog.getByRole('button', { name: 'Registrar entrada' }).click();
    await expect(dialog.getByRole('button', { name: 'Compartir PDF' })).toBeVisible();
    await this.shell.expectValidPdfDownload(
      () => dialog.getByRole('button', { name: 'Compartir PDF' }).click(),
      /^entrada-.*\.pdf$/i,
    );
    await this.shell.closeTopDialog();
  }
}
