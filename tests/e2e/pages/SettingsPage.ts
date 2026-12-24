/**
 * @file SettingsPage.ts
 * @description Page Object para `SettingsView.vue`: despliegue de acordeones y conmutación
 * reactiva de **Modo Demo** (`lectorpobre_demo.db` aislado, `RC-07`).
 * @satisfies ST-05, RF-26, RC-07
 */
import { type Page, expect } from '@playwright/test';

export class SettingsPage {
  constructor(private readonly page: Page) {}

  async expandSection(sectionAriaLabel: string): Promise<void> {
    const button = this.page.locator(`section[aria-label="${sectionAriaLabel}"] button[aria-expanded]`);
    if ((await button.getAttribute('aria-expanded')) === 'false') {
      await button.click();
    }
    await expect(button).toHaveAttribute('aria-expanded', 'true');
  }

  async toggleDemoMode(enabled: boolean): Promise<void> {
    await this.expandSection('Modo Demo y diagnóstico local');
    const switchLabel = this.page
      .locator('label:has(input[type="checkbox"])')
      .filter({ hasText: 'Activar Modo Demo' })
      .first();
    const isCurrentlyChecked = await switchLabel.locator('input[type="checkbox"]').isChecked();
    if (isCurrentlyChecked !== enabled) {
      await switchLabel.click();
    }
  }
}
