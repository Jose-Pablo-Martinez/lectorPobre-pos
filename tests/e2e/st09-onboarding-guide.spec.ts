/**
 * @file st09-onboarding-guide.spec.ts
 * @description Flujo E2E `ST-09` en móvil (`360×800`) y tableta (`1024×768`):
 * primera apertura automática de la guía rápida, salto no lineal entre pasos, omisión persistida,
 * reapertura manual desde Ajustes con navegación directa a módulo y desactivación permanente
 * (inmune a futuras actualizaciones de versión de la guía).
 * @satisfies ST-09, RC-01, RC-02, RC-06
 */
import { expect, test } from '@playwright/test';
import { AppShellPage } from './pages/AppShellPage';
import { OnboardingGuidePage } from './pages/OnboardingGuidePage';

const ONBOARDING_SEEN_KEY = 'lectorpobre:onboarding_seen_version';
const ONBOARDING_DISABLED_KEY = 'lectorpobre:onboarding_disabled';

test.describe('ST-09 — Guía rápida de primera apertura, salto por pasos y control en Ajustes', () => {
  test('abre automáticamente la primera vez, permite navegar/omitir y respeta la desactivación en Ajustes', async ({
    page,
  }) => {
    const shell = new AppShellPage(page);
    const guide = new OnboardingGuidePage(page);

    // 1. Primera apertura sin claves en localStorage: se abre automáticamente en paso 1
    await shell.gotoFirstRunApp();
    await guide.expectOpenOnStep(1, 'Cómo funciona el día a día');

    // Cero scroll horizontal en el viewport actual
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    // 2. Salto no lineal paso 1 -> 6 -> Anterior (5) -> Siguiente (6) -> salto 8 (Empezar)
    await guide.jumpToStep(6);
    await guide.expectOpenOnStep(6, 'Cortes y ventas del día');
    await guide.clickPrevious();
    await guide.expectOpenOnStep(5, 'Aliados y tiendas');
    await guide.clickNext();
    await guide.expectOpenOnStep(6, 'Cortes y ventas del día');
    await guide.jumpToStep(8);
    await guide.expectOpenOnStep(8, 'Ajustes y respaldos');
    await expect(guide.dialog().getByRole('button', { name: 'Empezar', exact: true })).toBeVisible();

    // 3. Omitir cierra el modal y persiste la versión vista
    await guide.clickSkip();
    await guide.expectClosed();
    const seenVersion = await page.evaluate((key) => window.localStorage.getItem(key), ONBOARDING_SEEN_KEY);
    expect(seenVersion).toBe('1');

    // 4. Recargar no vuelve a abrir la guía automáticamente
    await page.reload();
    await expect(page.getByText('Sticker Periquito Lector').first()).toBeVisible();
    await guide.expectClosed();

    // 5. Reapertura manual desde Ajustes y navegación directa al módulo Cortes
    await shell.navigateTo('Ajustes');
    await expect(page.getByRole('heading', { name: 'Ajustes', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Abrir guía rápida', exact: true }).click();
    await guide.expectOpenOnStep(1, 'Cómo funciona el día a día');
    await guide.jumpToStep(6);
    await guide.clickModuleLink('Ir a Cortes');
    await guide.expectClosed();
    await expect(page).toHaveURL(/\/sessions$/);

    // 6. Desactivar apertura automática desde Ajustes no ensucia el formulario ni bloquea salida
    await shell.navigateTo('Ajustes');
    const generalSection = page.locator('section[aria-label="Apariencia y umbral de inventario"]');
    await shell.toggleSwitch(generalSection, 'Mostrar guía al instalar o actualizar');
    const disabledFlag = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      ONBOARDING_DISABLED_KEY,
    );
    expect(disabledFlag).toBe('true');

    await shell.navigateTo('Punto de venta');
    await expect(page.getByText('¿Descartar cambios sin guardar?')).toHaveCount(0);
    await expect(page).toHaveURL(/\/pos$/);

    // 7. Simular actualización de versión de la guía: no debe reabrirse porque está desactivada
    await page.evaluate((key) => window.localStorage.setItem(key, '0'), ONBOARDING_SEEN_KEY);
    await page.reload();
    await expect(page.getByText('Sticker Periquito Lector').first()).toBeVisible();
    await guide.expectClosed();
  });
});
