/**
 * @file SettingsView.spec.ts
 * @description Pruebas integrales `UT-UI-03` de `SettingsView.vue` y sus 5 tarjetas plegables:
 * acordeón inicial, tema Claro/Oscuro/Sistema, umbral, presets y desglose de comisión, CLABE y QR
 * sobre caja blanca fija (`bg-white`) con confirmación de 1 paso al quitarlo, respaldo con doble
 * confirmación, Modo Demo, limpieza temporal y guarda `onBeforeRouteLeave` contra cambios sin guardar.
 * @satisfies RF-24..RF-26, RF-35, RF-36, RC-01..RC-03, RC-07
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import SettingsView from '@/modules/settings/views/SettingsView.vue';
import {
  resetOnboardingGuideState,
  useOnboardingGuide,
} from '@/shared/composables/useOnboardingGuide';
import { resetThemeState } from '@/shared/composables/useTheme';
import { ONBOARDING_DISABLED_PREF_KEY } from '@/shared/utils/onboardingGuideSteps';
import {
  type PosTestContext,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

let ctx: PosTestContext;

function createSettingsTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/settings', component: SettingsView },
      { path: '/pos', component: { template: '<div>POS</div>' } },
    ],
  });
}

beforeEach(async () => {
  setActivePinia(createPinia());
  resetThemeState();
  resetOnboardingGuideState();
  ctx = await setupPosTestServices();
});

afterEach(async () => {
  resetThemeState();
  resetOnboardingGuideState();
  await ctx.cleanup();
});

describe('SettingsView.vue — acordeones, tema, comisiones, QR, backup y guarda sin guardar [UT-UI-03]', () => {
  it('mantiene General desplegada y demás plegadas, calcula desglose IVA, confirma quitar QR y protege salida', async () => {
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

    const router = createSettingsTestRouter();
    await router.push('/settings');
    await router.isReady();

    const wrapper = mount(
      { template: '<router-view />' },
      {
        global: { plugins: [router] },
      },
    );
    await flushPromises();

    // Estado inicial del acordeón: General abierta, las otras 4 plegadas
    const sectionKeys = [
      'Apariencia y umbral de inventario',
      'Comisiones de pago',
      'Datos y QR de transferencia offline',
      'Respaldo y restauración local',
      'Modo Demo y diagnóstico local',
    ] as const;
    const expandButton = (label: string) =>
      wrapper.get(`section[aria-label="${label}"] button[aria-expanded]`);

    expect(expandButton(sectionKeys[0]).attributes('aria-expanded')).toBe('true');
    for (const key of sectionKeys.slice(1)) {
      expect(expandButton(key).attributes('aria-expanded')).toBe('false');
    }
    // General desplegada muestra su botón (?) del umbral; las demás plegadas permanecen ocultas
    expect(wrapper.findAllComponents({ name: 'HelpTipButton' })).toHaveLength(1);

    // Desplegar las 4 secciones restantes muestra sus botones ? y los resalta brevemente
    for (const key of sectionKeys.slice(1)) {
      await expandButton(key).trigger('click');
    }
    await flushPromises();
    expect(wrapper.findAllComponents({ name: 'HelpTipButton' })).toHaveLength(3);
    expect(wrapper.findAll('[data-help-highlight="true"]').length).toBeGreaterThanOrEqual(1);

    // Tema Oscuro -> añade clase html.dark
    await wrapper.get('input[type="radio"][value="dark"]').setValue(true);
    await flushPromises();
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Guía rápida en General: abrir manualmente y desactivar apertura automática sin ensuciar Ajustes
    const generalSectionForGuide = wrapper.find('section[aria-label="Apariencia y umbral de inventario"]');
    await generalSectionForGuide
      .findAll('button')
      .find((btn) => btn.text().includes('Abrir guía rápida'))
      ?.trigger('click');
    await flushPromises();
    const guide = useOnboardingGuide();
    expect(guide.isGuideOpen.value).toBe(true);
    await guide.completeOrSkipGuide();

    const guideSwitch = generalSectionForGuide.get('input[type="checkbox"]');
    await guideSwitch.setValue(false);
    await flushPromises();
    expect(await ctx.services.preferences.get(ONBOARDING_DISABLED_PREF_KEY)).toBe('true');
    expect(guide.isAutoShowEnabled.value).toBe(false);

    // Preset Clip Tap calcula vista previa y desglose base + IVA sobre $100 MXN
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Clip Tap'))
      ?.trigger('click');
    await flushPromises();
    const feesSection = wrapper.find('section[aria-label="Comisiones de pago"]');
    expect(feesSection.text()).toContain('$4.63');
    expect(feesSection.text()).toContain('base +');
    expect(feesSection.text()).toContain('IVA');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Guardar comisiones'))
      ?.trigger('click');
    await flushPromises();

    // QR siempre dentro de caja blanca fija bg-white
    const qrBox = wrapper.get('[data-testid="settings-qr-preview"]');
    expect(qrBox.classes()).toContain('bg-white');

    // Quitar QR exige confirmación de 1 paso (cancelar conserva; confirmar elimina)
    const transferSection = wrapper.find('section[aria-label="Datos y QR de transferencia offline"]');
    await transferSection.get('button[aria-label="Quitar imagen QR"]').trigger('click');
    await flushPromises();
    const qrConfirmModal = transferSection.findComponent({ name: 'ConfirmModal' });
    expect(qrConfirmModal.props('open')).toBe(true);
    expect(qrConfirmModal.props('requireDoubleConfirm')).toBe(false);
    qrConfirmModal.vm.$emit('cancel');
    await flushPromises();
    expect(wrapper.find('[data-testid="settings-qr-preview"]').exists()).toBe(true);

    await transferSection.get('button[aria-label="Quitar imagen QR"]').trigger('click');
    await flushPromises();
    qrConfirmModal.vm.$emit('confirm');
    await flushPromises();
    expect(wrapper.find('[data-testid="settings-qr-preview"]').exists()).toBe(false);

    // Umbral inválido muestra error; válido guarda
    const generalSection = wrapper.find('section[aria-label="Apariencia y umbral de inventario"]');
    await generalSection.find('input[inputmode="numeric"]').setValue('1500');
    await generalSection.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(generalSection.text()).toContain('0 y 999');
    await generalSection.find('input[inputmode="numeric"]').setValue('7');
    await generalSection.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(await ctx.services.repos.settings.getLowStockThreshold()).toBe(7);

    // Validación de comisiones inválidas en PaymentFeesCard (porcentaje, cuota fija e IVA)
    const feeInputs = feesSection.findAll('input');
    await feeInputs[0]!.setValue('bad');
    await feeInputs[1]!.setValue('-5');
    await feeInputs[2]!.setValue('999');
    await feesSection.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(feesSection.findAll('[role="alert"]').length).toBeGreaterThanOrEqual(3);
    await feeInputs[0]!.setValue('2.99');
    await feeInputs[1]!.setValue('1.00');
    await feeInputs[2]!.setValue('16');
    await feesSection.find('form').trigger('submit.prevent');
    await flushPromises();

    // Validación de CLABE inválida y guardado válido en TransferQrCard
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

    const backupSection = wrapper.find('section[aria-label="Respaldo y restauración local"]');
    await backupSection
      .findAll('button')
      .find((btn) => btn.text().includes('Restaurar respaldo .db'))
      ?.trigger('click');
    await flushPromises();
    const restoreModal = backupSection.findComponent({ name: 'ConfirmModal' });
    expect(restoreModal.props('requireDoubleConfirm')).toBe(true);
    expect(restoreModal.props('message')).toContain('"respaldo-test.db"');
    expect(restoreModal.props('message')).not.toContain('&quot;');
    restoreModal.vm.$emit('cancel');
    await flushPromises();
    expect(restoreModal.props('open')).toBe(false);

    vi.spyOn(ctx.services.fileTransfer, 'pickDatabaseBackupFile').mockResolvedValueOnce({
      name: 'respaldo-test.db',
      localUri: 'file:///imports/respaldo-test.db',
      sizeBytes: 1024,
    });
    await backupSection
      .findAll('button')
      .find((btn) => btn.text().includes('Restaurar respaldo .db'))
      ?.trigger('click');
    await flushPromises();
    await restoreModal.find('input[type="checkbox"]').setValue(true);
    await restoreModal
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

    // Guarda onBeforeRouteLeave: modificar umbral, colapsar y tratar de salir
    await generalSection.find('input[inputmode="numeric"]').setValue('11');
    await expandButton(sectionKeys[0]).trigger('click');
    expect(expandButton(sectionKeys[0]).attributes('aria-expanded')).toBe('false');

    await router.push('/pos');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/settings');

    const leaveModals = wrapper.findAllComponents({ name: 'ConfirmModal' });
    const leaveModal = leaveModals.find(
      (modal) => modal.props('title') === '¿Descartar cambios sin guardar?',
    );
    expect(leaveModal?.props('open')).toBe(true);

    // Volver a editar despliega sección pendiente y resalta el campo sin guardar
    leaveModal?.vm.$emit('cancel');
    await flushPromises();
    expect(expandButton(sectionKeys[0]).attributes('aria-expanded')).toBe('true');
    expect(generalSection.find('[data-unsaved-field="true"]').exists()).toBe(true);
    expect(generalSection.text()).toContain('Cambio sin guardar');

    // Reintentar salir y confirmar "Descartar y salir"
    await router.push('/pos');
    await flushPromises();
    leaveModal?.vm.$emit('confirm');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/pos');

    wrapper.unmount();
  });

  it('muestra Reiniciar datos demo únicamente en Modo Demo y exige confirmación antes de reiniciar', async () => {
    const settingsStore = (await import('@/modules/settings/store/settingsStore')).useSettingsStore();
    const resetSpy = vi.spyOn(settingsStore, 'resetDemoData').mockResolvedValue(true);
    const router = createSettingsTestRouter();
    await router.push('/settings');
    await router.isReady();

    const wrapper = mount({ template: '<router-view />' }, { global: { plugins: [router] } });
    await flushPromises();
    const demoSectionBtn = wrapper.get(
      'section[aria-label="Modo Demo y diagnóstico local"] button[aria-expanded]',
    );
    await demoSectionBtn.trigger('click');
    await flushPromises();

    // En modo prod no debe mostrarse el botón de reinicio
    expect(wrapper.text()).not.toContain('Reiniciar datos demo');

    // Cambiar a demo: aparece botón y modal de confirmación
    settingsStore.dbMode = 'demo';
    await flushPromises();
    const resetBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Reiniciar datos demo'));
    expect(resetBtn?.exists()).toBe(true);
    expect(resetBtn?.classes()).toContain('text-status-danger');

    await resetBtn?.trigger('click');
    await flushPromises();
    const demoSection = wrapper.find('section[aria-label="Modo Demo y diagnóstico local"]');
    const confirmModal = demoSection.findComponent({ name: 'ConfirmModal' });
    expect(confirmModal.props('open')).toBe(true);
    expect(confirmModal.props('title')).toBe('¿Reiniciar datos demo?');

    confirmModal.vm.$emit('cancel');
    await flushPromises();
    expect(resetSpy).not.toHaveBeenCalled();

    await resetBtn?.trigger('click');
    await flushPromises();
    const confirmActionBtn = confirmModal
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Reiniciar');
    await confirmActionBtn?.trigger('click');
    await flushPromises();
    expect(resetSpy).toHaveBeenCalledOnce();
    wrapper.unmount();
  });
});
