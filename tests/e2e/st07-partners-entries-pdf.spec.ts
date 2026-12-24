/**
 * @file st07-partners-entries-pdf.spec.ts
 * @description Flujo E2E `ST-07` en tableta `1024×768`: exportación de reporte PDF de stock completo
 * (`RF-39`), Nota de Entrada `ENT-` con PDF, remisión en consignación y liquidación para
 * *Casa Esmeralda* con PDFs, reporte cronológico y aislamiento absoluto frente a cortes de caja.
 * @satisfies ST-07, RF-28..RF-31, RF-39
 */
import { expect, test } from '@playwright/test';
import { AppShellPage } from './pages/AppShellPage';
import { InventoryPage } from './pages/InventoryPage';
import { PartnersPage } from './pages/PartnersPage';

test.describe('ST-07 — Entradas, terceros (Casa Esmeralda) y PDFs sin afectar cortes en 1024×768', () => {
  test('genera PDF de stock RF-39, nota ENT-, consignación y liquidación manteniendo cortes en $0.00', async ({
    page,
  }) => {
    const shell = new AppShellPage(page);
    const inventory = new InventoryPage(page);
    const partners = new PartnersPage(page);

    await shell.gotoSeededApp();

    // 1. Reporte PDF de inventario completo actual (RF-39) y Nota de Entrada ENT- con PDF
    await shell.navigateTo('Catálogo');
    await inventory.exportStockPdf(true);
    await inventory.createEntryNoteAndDownloadPdf('Pin Luna Mérida', 'Entrada bazar E2E');

    // 2. Enviar consignación y liquidar piezas vendidas en Casa Esmeralda con PDFs
    await shell.navigateTo('Aliados');
    await partners.selectPartner('Casa Esmeralda');
    await partners.dispatchConsignmentAndDownloadPdf('Pin Luna Mérida', 'Consignación E2E');
    await partners.settleFirstBalanceAndDownloadPdf('Liquidación E2E');

    // 3. Reporte cronológico independiente visible con movimientos
    await partners.switchTab('Reporte cronológico');
    await expect(page.getByText('Liquidación E2E')).toBeVisible();

    // 4. Libro totalmente aislado: el corte de caja sigue en $0.00 MXN
    await shell.navigateTo('Cortes');
    await expect(page.getByText('Sin tickets registrados').first()).toBeVisible();
    await expect(page.getByText('$0.00 MXN').first()).toBeVisible();
  });
});
