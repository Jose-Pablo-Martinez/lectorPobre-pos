/**
 * @file CsvSyncPage.ts
 * @description Page Object para `CsvSyncView.vue`: importación CSV v2 en memoria (`set`/`delta`)
 * con vista previa *Dry-Run* y exportación real `P6.5-C` excluyendo `pos_only`.
 * @satisfies ST-04, RF-03, RF-04, SEC-04
 */
import { type Page, expect } from '@playwright/test';
import { AppShellPage, type CapturedDownload } from './AppShellPage';

export class CsvSyncPage {
  private readonly shell: AppShellPage;

  constructor(private readonly page: Page) {
    this.shell = new AppShellPage(page);
  }

  async selectMode(label: 'Catálogo web completo' | 'Sumar o restar piezas (+N / -N)'): Promise<void> {
    await this.page.getByRole('button', { name: 'Modo de importación', exact: true }).click();
    const dialog = this.page.locator('dialog[open]').last();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: label, exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  async uploadInMemoryCsv(fileName: string, content: string): Promise<void> {
    const [chooser] = await Promise.all([
      this.page.waitForEvent('filechooser'),
      this.page.getByRole('button', { name: 'Seleccionar CSV' }).click(),
    ]);
    await chooser.setFiles({
      name: fileName,
      mimeType: 'text/csv',
      buffer: Buffer.from(content, 'utf8'),
    });
    await expect(this.page.getByText(fileName)).toBeVisible();
  }

  async applyDryRunChanges(): Promise<void> {
    await this.page.getByRole('button', { name: 'Aplicar cambios' }).click();
    await expect(this.page.getByRole('button', { name: 'Aplicar cambios' })).toHaveCount(0);
  }

  async exportP65cCsv(): Promise<CapturedDownload> {
    const captured = await this.shell.captureDownload(() =>
      this.page.getByRole('button', { name: 'Exportar CSV P6.5-C' }).click(),
    );
    expect(captured.suggestedFilename).toMatch(/^stock_actualizado_\d{8}\.csv$/);
    return captured;
  }

  thumbnailSection() {
    return this.page.locator('section[aria-label="Miniaturas offline"]');
  }

  thumbnailActionButton() {
    return this.thumbnailSection().getByRole('button', {
      name: /^(Descargar miniaturas|Reintentar fallos de red \(\d+\))$/,
    });
  }

  async clickDownloadThumbnails(): Promise<void> {
    await this.thumbnailActionButton().click();
  }
}
