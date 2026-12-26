/**
 * @file AppShellPage.ts
 * @description Page Object base para el shell adaptativo (`Bottom Tab Bar` / `Navigation Rail` /
 * `AppNavDrawer`), arranque sembrado (`/?seed=demo`), `DemoBanner`, pulsación sostenida
 * (`HoldConfirmButton`) y captura/validación real de descargas PDF o CSV.
 * @satisfies ST-01..ST-08, RC-01, RC-07
 */
import { readFile } from 'node:fs/promises';
import { type Locator, type Page, expect } from '@playwright/test';

export type NavSectionLabel =
  | 'Punto de venta'
  | 'Catálogo'
  | 'Promociones'
  | 'Aliados'
  | 'Cortes'
  | 'Archivos'
  | 'Ajustes';

const MOBILE_TAB_SECTIONS: ReadonlySet<NavSectionLabel> = new Set([
  'Punto de venta',
  'Catálogo',
  'Promociones',
  'Cortes',
]);

export interface CapturedDownload {
  readonly suggestedFilename: string;
  readonly bytes: Buffer;
  readonly text: string;
}

const ONBOARDING_SEEN_STORAGE_KEY = 'lectorpobre:onboarding_seen_version';
const ONBOARDING_SEEN_VERSION = '1';

export class AppShellPage {
  constructor(readonly page: Page) {}

  /** Abre la aplicación en contexto limpio ejecutando la siembra demo idempotente (`?seed=demo`). */
  async gotoSeededApp(): Promise<void> {
    await this.page.addInitScript(
      ({ key, version }) => {
        if (window.localStorage.getItem(key) === null) {
          window.localStorage.setItem(key, version);
        }
      },
      { key: ONBOARDING_SEEN_STORAGE_KEY, version: ONBOARDING_SEEN_VERSION },
    );
    await this.page.goto('/?seed=demo');
    await expect(this.page.getByText('Sticker Periquito Lector').first()).toBeVisible();
  }

  /** Abre la aplicación como primera instalación sin marcar la guía rápida como vista (`ST-09`, `ST-10`). */
  async gotoFirstRunApp(path = '/?seed=demo'): Promise<void> {
    await this.page.goto(path);
    await expect(this.page.getByText('Sticker Periquito Lector').first()).toBeVisible();
  }

  isMobileViewport(): boolean {
    return (this.page.viewportSize()?.width ?? 1024) < 768;
  }

  /** Navega a una sección respetando el patrón adaptativo (Bottom Tab Bar, Drawer o Rail). */
  async navigateTo(section: NavSectionLabel): Promise<void> {
    if (this.isMobileViewport()) {
      if (MOBILE_TAB_SECTIONS.has(section)) {
        await this.page
          .getByRole('navigation', { name: 'Navegación principal' })
          .getByRole('link', { name: section, exact: true })
          .click();
        return;
      }
      await this.page.getByRole('button', { name: 'Abrir menú de navegación' }).last().click();
      const drawerNav = this.page.getByRole('navigation', { name: 'Menú de secciones' });
      await expect(drawerNav).toBeVisible();
      await drawerNav.getByRole('link', { name: section, exact: true }).click();
      await expect(drawerNav).toBeHidden();
      return;
    }
    await this.page.getByRole('link', { name: section, exact: true }).first().click();
  }

  demoBanner(): Locator {
    return this.page.locator('output').filter({ hasText: 'MODO DEMO — Datos ficticios' });
  }

  async expectDemoBannerVisible(): Promise<void> {
    await expect(this.demoBanner()).toBeVisible();
  }

  async expectDemoBannerHidden(): Promise<void> {
    await expect(this.demoBanner()).toHaveCount(0);
  }

  /** Cierra el diálogo superior esperando que disminuya el conteo real de `<dialog open>`. */
  async closeTopDialog(): Promise<void> {
    const dialogs = this.page.locator('dialog[open]');
    const openBefore = await dialogs.count();
    await dialogs.last().getByRole('button', { name: 'Cerrar' }).last().click();
    await expect(dialogs).toHaveCount(Math.max(0, openBefore - 1));
  }

  /** Activa o desactiva un `TouchSwitch` haciendo clic en su `<label>` accesible sin `force`. */
  async toggleSwitch(scope: Locator, labelPattern?: string | RegExp): Promise<void> {
    const base = scope.locator('label:has(input[type="checkbox"])');
    const target = labelPattern ? base.filter({ hasText: labelPattern }).first() : base.first();
    await target.click();
  }

  /** Simula pulsación sostenida (`HoldConfirmButton`) esperando la condición de salida real. */
  async holdToConfirm(button: Locator, waitForDone: () => Promise<void>): Promise<void> {
    await expect(button).toBeEnabled();
    await button.dispatchEvent('pointerdown', {
      button: 0,
      pointerType: 'mouse',
      bubbles: true,
    });
    await waitForDone();
  }

  /** Captura una descarga disparada por una acción de UI y lee sus bytes reales desde disco. */
  async captureDownload(triggerAction: () => Promise<void>): Promise<CapturedDownload> {
    const [download] = await Promise.all([
      this.page.waitForEvent('download'),
      triggerAction(),
    ]);
    const filePath = await download.path();
    if (!filePath) {
      throw new Error('La descarga finalizó sin ruta temporal legible.');
    }
    const bytes = await readFile(filePath);
    return {
      suggestedFilename: download.suggestedFilename(),
      bytes,
      text: bytes.toString('utf8'),
    };
  }

  /** Valida que una descarga sea un PDF real (`%PDF-`) con el nombre esperado. */
  async expectValidPdfDownload(
    triggerAction: () => Promise<void>,
    filenamePattern: RegExp,
  ): Promise<CapturedDownload> {
    const captured = await this.captureDownload(triggerAction);
    expect(captured.suggestedFilename).toMatch(filenamePattern);
    expect(captured.bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    return captured;
  }
}
