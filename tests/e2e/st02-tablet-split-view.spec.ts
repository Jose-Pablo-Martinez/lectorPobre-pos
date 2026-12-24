/**
 * @file st02-tablet-split-view.spec.ts
 * @description Flujo E2E `ST-02` en tableta XPPen `1024×768`: verifica *Split View* estable sin
 * solapamientos, pestañas multi-ticket y objetivos táctiles mínimos (`>= 48 px`, CTA `>= 56 px`).
 * @satisfies ST-02, RF-07, RF-09, RC-01
 */
import { expect, test } from '@playwright/test';
import { AppShellPage } from './pages/AppShellPage';
import { PosPage } from './pages/PosPage';

test.describe('ST-02 — Split View y ergonomía táctil en tableta 1024×768', () => {
  test('muestra catálogo a la izquierda y ticket a la derecha sin solapamientos ni controles pequeños', async ({
    page,
  }) => {
    const shell = new AppShellPage(page);
    const pos = new PosPage(page);

    await shell.gotoSeededApp();
    await pos.addSimpleProduct('Pin Luna Mérida');

    const catalogPanel = page.locator('section[aria-label="Catálogo visual"]').first();
    const ticketAside = page.locator('aside[aria-label="Panel de ticket activo"]');

    await expect(ticketAside).toBeVisible();
    await expect(catalogPanel.or(page.locator('input[type="search"]').first())).toBeVisible();

    const searchBox = await page.locator('input[type="search"]').first().boundingBox();
    const asideBox = await ticketAside.boundingBox();
    expect(searchBox).not.toBeNull();
    expect(asideBox).not.toBeNull();
    // El selector visual debe terminar antes de donde empieza el panel derecho del ticket
    expect((searchBox?.x ?? 0) + (searchBox?.width ?? 0)).toBeLessThanOrEqual(
      (asideBox?.x ?? 0) + 1,
    );

    // Verificar pestaña multi-ticket y tamaños táctiles mínimos (RC-01)
    const tabLocator = page.getByRole('tab').first();
    await expect(tabLocator).toBeVisible();
    const tabBox = await tabLocator.boundingBox();
    expect(tabBox?.height ?? 0).toBeGreaterThanOrEqual(48);

    const checkoutCta = pos.activeTicketSection().getByRole('button', { name: /^Cobrar \$/ });
    const ctaBox = await checkoutCta.boundingBox();
    expect(ctaBox?.height ?? 0).toBeGreaterThanOrEqual(56);

    // Sin desbordamiento horizontal en el documento
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(hasOverflow).toBe(false);
  });
});
