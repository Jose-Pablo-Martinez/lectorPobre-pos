/**
 * @file SessionsPage.ts
 * @description Page Object para `SessionsView.vue`: cancelación de ticket con doble confirmación,
 * corte de caja, consulta de historial archivado (`60 días`), Ticket PDF y purga manual.
 * @satisfies ST-05, ST-06, ST-07, ST-08, RF-14, RF-16..RF-23
 */
import { type Page, expect } from '@playwright/test';
import { AppShellPage } from './AppShellPage';

export class SessionsPage {
  private readonly shell: AppShellPage;

  constructor(private readonly page: Page) {
    this.shell = new AppShellPage(page);
  }

  async switchTab(label: 'Sesión activa' | 'Historial archivado'): Promise<void> {
    await this.page.getByRole('tab', { name: label, exact: true }).click();
  }

  async cancelTicketByText(matchText: string, restoreStock: boolean, reason: string): Promise<void> {
    const ticketCard = this.page
      .locator('ul[aria-label="Listado de tickets"] > li')
      .filter({ hasText: matchText })
      .first();
    await ticketCard.getByRole('button', { name: /Cancelar/i }).click();
    const dialog = this.page.locator('dialog[open]').last();
    await expect(dialog).toBeVisible();
    const choiceLabel = restoreStock ? 'Devolver piezas al stock' : 'No devolver al stock';
    await dialog.getByRole('button', { name: choiceLabel, exact: true }).click();
    await dialog.locator('textarea').fill(reason);
    await this.shell.toggleSwitch(dialog);
    await dialog.getByRole('button', { name: 'Cancelar ticket' }).click();
    await expect(dialog).toBeHidden();
  }

  async executeSessionCut(nextSessionName: string): Promise<void> {
    await this.page.getByRole('button', { name: 'Realizar corte' }).click();
    const dialog = this.page.locator('dialog[open]').last();
    await expect(dialog).toBeVisible();
    await dialog.locator('input[type="text"]').first().fill(nextSessionName);
    await dialog.getByRole('button', { name: 'Confirmar corte' }).click();
    await expect(dialog).toBeHidden();
  }

  async selectFirstArchivedSession(): Promise<void> {
    const list = this.page.locator('ul[aria-label="Listado de sesiones archivadas"]');
    await expect(list).toBeVisible();
    await list.getByRole('button').first().click();
  }

  async downloadFirstArchivedTicketPdf(): Promise<void> {
    const list = this.page.locator('ul[aria-label="Listado de tickets"]');
    await expect(list).toBeVisible();
    await this.shell.expectValidPdfDownload(
      () => list.getByRole('button', { name: /PDF/i }).first().click(),
      /\.pdf$/i,
    );
  }

  async purgeSelectedArchivedSession(): Promise<void> {
    await this.page.getByRole('button', { name: 'Eliminar sesión' }).click();
    const dialog = this.page.locator('dialog[open]').last();
    await expect(dialog).toBeVisible();
    const doubleConfirmLabel = dialog.locator('label:has(input[type="checkbox"])');
    if ((await doubleConfirmLabel.count()) > 0) {
      await doubleConfirmLabel.first().click();
    }
    await dialog.getByRole('button', { name: 'Eliminar sesión' }).click();
    await expect(dialog).toBeHidden();
  }
}
