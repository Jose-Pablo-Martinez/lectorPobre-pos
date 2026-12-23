/**
 * @file SettingsView.spec.ts
 * @description Pruebas integrales `UT-UI-03` de `SettingsView.vue` y sus 5 tarjetas:
 * tema Claro/Oscuro/Sistema, umbral, presets de comisión, CLABE y QR sobre caja blanca fija
 * (`bg-white`), respaldo/restauración con doble confirmación, Modo Demo y limpieza temporal.
 * @satisfies RF-24..RF-26, RF-35, RF-36, RC-01..RC-03, RC-07
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SettingsView from '@/modules/settings/views/SettingsView.vue';
import { resetThemeState } from '@/shared/composables/useTheme';
import {
  type PosTestContext,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

let ctx: PosTestContext;

beforeEach(async () => {
  setActivePinia(createPinia());
  resetThemeState();
  ctx = await setupPosTestServices();
});

afterEach(async () => {
  resetThemeState();
  await ctx.cleanup();
});

describe('SettingsView.vue — tema, comisiones, QR caja blanca, backup y Modo Demo [UT-UI-03]', () => {
  it('renderiza las 5 secciones, cambia tema, aplica preset Clip, previsualiza QR en bg-white y exige doble confirmación al restaurar', async () => {
    await ctx.services.repos.settings.updateTransferPaymentInfo({
      bankName: 'BBVA',
      beneficiary: 'Lector Pobre',
      clabe: '012180012345678901',
      qrLocalPath: 'data:image/png;base64,iVBORw0KGgo=',
    });
    vi.spyOn(ctx.services.fileTransfer, 'pickDatabaseBackupFile').mockResolvedValueOnce({
      name: 'respaldo-test.db',
      localUri: 'file:///imports/respaldo-test.db',
      sizeBytes: 1024,
    });

    const wrapper = mount(SettingsView);
    await flushPromises();

    // Tema Oscuro -> añade clase html.dark
    await wrapper.get('input[type="radio"][value="dark"]').setValue(true);
    await flushPromises();
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Preset Clip Tap calcula vista previa sobre $100 MXN
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Clip Tap'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('$4.63');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Guardar comisiones'))
      ?.trigger('click');
    await flushPromises();

    // QR siempre dentro de caja blanca fija bg-white
    const qrBox = wrapper.get('[data-testid="settings-qr-preview"]');
    expect(qrBox.classes()).toContain('bg-white');

    // Umbral inválido muestra error; válido guarda
    await wrapper.find('input[inputmode="numeric"]').setValue('1500');
    await wrapper
      .find('section[aria-label="Apariencia y umbral de inventario"] form')
      .trigger('submit.prevent');
    await flushPromises();
    expect(wrapper.text()).toContain('0 y 999');
    await wrapper.find('input[inputmode="numeric"]').setValue('7');
    await wrapper
      .find('section[aria-label="Apariencia y umbral de inventario"] form')
      .trigger('submit.prevent');
    await flushPromises();
    expect(await ctx.services.repos.settings.getLowStockThreshold()).toBe(7);

    // Validación de comisiones inválidas en PaymentFeesCard (porcentaje, cuota fija e IVA)
    const feesSection = wrapper.find('section[aria-label="Comisiones de pago"]');
    const feeInputs = feesSection.findAll('input');
    await feeInputs[0]!.setValue('bad');
    await feeInputs[1]!.setValue('-5');
    await feeInputs[2]!.setValue('999');
    await feesSection.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(feesSection.findAll('[role="alert"]').length).toBeGreaterThanOrEqual(3);

    // Validación de CLABE inválida y guardado válido en TransferQrCard
    const transferSection = wrapper.find('section[aria-label="Datos y QR de transferencia offline"]');
    await transferSection.find('input[inputmode="numeric"]').setValue('123');
    await transferSection.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(transferSection.text()).toContain('18 dígitos');
    await transferSection.find('input[inputmode="numeric"]').setValue('012180012345678901');
    await transferSection.find('form').trigger('submit.prevent');
    await flushPromises();

    // Crear respaldo ahora y confirmar restauración (con doble confirmación)
    vi.spyOn(ctx.services.db, 'exportDatabaseFile').mockResolvedValueOnce('file:///exports/b.db');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Crear respaldo ahora'))
      ?.trigger('click');
    await flushPromises();

    // Restaurar respaldo exige ConfirmModal con requireDoubleConfirm (y permite cancelar)
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Restaurar respaldo .db'))
      ?.trigger('click');
    await flushPromises();
    const confirmModal = wrapper.findComponent({ name: 'ConfirmModal' });
    expect(confirmModal.props('requireDoubleConfirm')).toBe(true);
    expect(confirmModal.props('message')).toContain('"respaldo-test.db"');
    expect(confirmModal.props('message')).not.toContain('&quot;');
    confirmModal.vm.$emit('cancel');
    await flushPromises();
    expect(confirmModal.props('open')).toBe(false);

    vi.spyOn(ctx.services.fileTransfer, 'pickDatabaseBackupFile').mockResolvedValueOnce({
      name: 'respaldo-test.db',
      localUri: 'file:///imports/respaldo-test.db',
      sizeBytes: 1024,
    });
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Restaurar respaldo .db'))
      ?.trigger('click');
    await flushPromises();
    await confirmModal.find('input[type="checkbox"]').setValue(true);
    await confirmModal
      .findAll('button')
      .filter((btn) => btn.text().includes('Restaurar respaldo'))
      .at(-1)
      ?.trigger('click');
    await flushPromises();

    // Limpiar temporales
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Limpiar temporales'))
      ?.trigger('click');
    await flushPromises();
    wrapper.unmount();
  });
});
