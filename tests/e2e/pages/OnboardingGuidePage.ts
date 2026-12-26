/**
 * @file OnboardingGuidePage.ts
 * @description Page Object dedicado para `OnboardingGuideModal.vue` y `OnboardingGuideStepNav.vue`
 * (navegación no lineal por pasos, omisión, cierre y enlace directo a módulos).
 * @satisfies ST-09, RC-01, RC-02
 */
import { type Locator, type Page, expect } from '@playwright/test';

export class OnboardingGuidePage {
  constructor(private readonly page: Page) {}

  dialog(): Locator {
    return this.page.locator('dialog[open]').filter({ hasText: 'Guía rápida' });
  }

  stepNav(): Locator {
    return this.dialog().getByRole('navigation', { name: 'Pasos de la guía rápida' });
  }

  stepButton(stepNumber: number): Locator {
    return this.stepNav().locator('button').nth(stepNumber - 1);
  }

  async expectOpenOnStep(stepNumber: number, titleText: string): Promise<void> {
    await expect(this.dialog()).toBeVisible();
    await expect(this.stepButton(stepNumber)).toHaveAttribute('aria-current', 'step');
    await expect(this.dialog().getByRole('heading', { name: titleText, exact: true })).toBeVisible();
  }

  async expectClosed(): Promise<void> {
    await expect(this.dialog()).toHaveCount(0);
  }

  async jumpToStep(stepNumber: number): Promise<void> {
    await this.stepButton(stepNumber).click();
  }

  async clickNext(): Promise<void> {
    await this.dialog().getByRole('button', { name: 'Siguiente', exact: true }).click();
  }

  async clickPrevious(): Promise<void> {
    await this.dialog().getByRole('button', { name: 'Anterior', exact: true }).click();
  }

  async clickSkip(): Promise<void> {
    await this.dialog().getByRole('button', { name: 'Omitir', exact: true }).click();
  }

  async clickStart(): Promise<void> {
    await this.dialog().getByRole('button', { name: 'Empezar', exact: true }).click();
  }

  async clickModuleLink(label: string): Promise<void> {
    await this.dialog().getByRole('button', { name: label, exact: true }).click();
  }
}
