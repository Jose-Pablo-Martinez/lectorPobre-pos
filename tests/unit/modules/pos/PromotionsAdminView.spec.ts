/**
 * @file PromotionsAdminView.spec.ts
 * @description Pruebas reales sobre SQLite 3FN para `PromotionsAdminView.vue`, `PromotionFormSheet.vue`
 * y los controles Neo-Pop (`TouchSelect`, `TouchSwitch`, `DateRangePicker`).
 * @satisfies RF-32, RC-01, RC-02, RC-03
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PromotionsAdminView from '@/modules/pos/views/PromotionsAdminView.vue';
import { clearOverlayStack } from '@/shared/composables/useModalStack';
import { clearToasts, useToast } from '@/shared/composables/useToast';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/pos', component: { template: '<div />' } },
      { path: '/promotions', component: PromotionsAdminView },
      { path: '/pos/promotions', redirect: '/promotions' },
    ],
  });
}

async function pickTouchSelectOption(
  wrapper: ReturnType<typeof mount>,
  triggerSelector: string,
  optionLabel: string,
): Promise<void> {
  await wrapper.get(triggerSelector).trigger('click');
  await flushPromises();
  const dialog = wrapper.findAll('dialog').at(-1)!;
  const targetBtn = dialog
    .findAll('ul li button')
    .find((btn) => btn.text().includes(optionLabel));
  if (!targetBtn) {
    throw new Error(`No se encontró la opción "${optionLabel}" en ${triggerSelector}`);
  }
  await targetBtn.trigger('click');
  await flushPromises();
}

describe('PromotionsAdminView — CRUD táctil de promociones locales', () => {
  let ctx: PosTestContext;

  beforeEach(async () => {
    setActivePinia(createPinia());
    clearToasts();
    clearOverlayStack();
    ctx = await setupPosTestServices();
    await seedSamplePosCatalog(ctx.services);
  });

  afterEach(async () => {
    clearToasts();
    clearOverlayStack();
    await ctx.cleanup();
  });

  it('crea, desactiva, edita y elimina promociones locales usando controles Neo-Pop', async () => {
    const router = createTestRouter();
    await router.push('/promotions');
    await router.isReady();

    const wrapper = mount(PromotionsAdminView, { global: { plugins: [router] } });
    await flushPromises();
    expect(wrapper.find('a[aria-label="Volver a ventas"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Sin promociones registradas');

    // Alta de paquete precio fijo 4 × $150.00 (no debe ofrecer alcance "Todo el ticket")
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Nueva promoción'))!
      .trigger('click');
    await flushPromises();

    const initialScopeBtn = wrapper
      .findAll('form label')
      .find((label) => label.text().trim() === 'Alcance')!
      .attributes('for')!;
    await wrapper.get(`#${initialScopeBtn}`).trigger('click');
    await flushPromises();
    const scopeDialog = wrapper.findAll('dialog').at(-1)!;
    expect(scopeDialog.text()).not.toContain('Todo el ticket');
    expect(scopeDialog.text()).not.toContain('Todo el catálogo');
    await scopeDialog
      .findAll('ul li button')
      .find((btn) => btn.text().includes('Categoría'))!
      .trigger('click');
    await flushPromises();

    const initialTargetBtn = wrapper
      .findAll('form label')
      .find((label) => label.text().trim() === 'Categoría objetivo')!
      .attributes('for')!;
    await pickTouchSelectOption(wrapper, `#${initialTargetBtn}`, 'Pines');

    await wrapper.get('input[placeholder="Ej. 3 stickers por $50"]').setValue('3 Pines por $150');
    expect(wrapper.get('[data-testid="promo-name-counter"]').text()).toBe('16 / 60');
    await wrapper.get('input[placeholder="3"]').setValue('4');
    await wrapper.get('input[placeholder="50.00"]').setValue('150');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('3 Pines por $150');
    expect(wrapper.text()).toContain('4 × $150.00');
    expect(wrapper.text()).toContain('Activa');

    // Desactivar
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Desactivar')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Inactiva');

    // Editar
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Editar')!
      .trigger('click');
    await flushPromises();
    await wrapper
      .get('input[placeholder="Ej. 3 stickers por $50"]')
      .setValue('3 Pines Especiales');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('3 Pines Especiales');

    // Eliminar con ConfirmModal
    await wrapper.get('button[aria-label="Eliminar 3 Pines Especiales"]').trigger('click');
    await flushPromises();
    const dialog = wrapper.findAll('dialog').at(-1)!;
    await dialog
      .findAll('button')
      .find((btn) => btn.text() === 'Eliminar')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Sin promociones registradas');

    // Probar las demás modalidades, TouchSelect, TouchSwitch y validación de importe inválido
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Nueva promoción'))!
      .trigger('click');
    await flushPromises();
    await wrapper.get('input[placeholder="Ej. 3 stickers por $50"]').setValue('Combo Bazar');

    const getFieldButton = (labelText: string) =>
      wrapper
        .findAll('form label')
        .find((label) => label.text().trim() === labelText)!
        .attributes('for')!;

    await pickTouchSelectOption(wrapper, `#${getFieldButton('Tipo')}`, 'Compra X paga Y');
    expect(wrapper.text()).toContain('Lleva (X)');
    await wrapper.get('input[placeholder="3"]').setValue('3');
    await wrapper.get('input[placeholder="2"]').setValue('2');

    await pickTouchSelectOption(wrapper, `#${getFieldButton('Tipo')}`, 'Porcentaje de descuento');
    expect(wrapper.text()).toContain('Porcentaje (%)');
    expect(wrapper.text()).toContain('Todo el ticket');
    await wrapper.get('input[placeholder="15"]').setValue('15');
    await wrapper.get('input[placeholder="Opcional"]').setValue('2');

    await pickTouchSelectOption(wrapper, `#${getFieldButton('Tipo')}`, 'Descuento fijo ($ MXN)');
    expect(wrapper.text()).toContain('Descuento ($ MXN)');
    await wrapper.get('input[placeholder="20.00"]').setValue('25');
    await wrapper.get('input[placeholder="Opcional"]').setValue('3');

    await pickTouchSelectOption(wrapper, `#${getFieldButton('Tipo')}`, 'Combo mixto');
    await wrapper.get('input[placeholder="120.00"]').setValue('invalido');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);

    // Agregar (validando errores inline en entidad/cantidad, cambio de tipo y toasts)
    await wrapper.get('input[placeholder="120.00"]').setValue('120');
    const addTargetBtn = wrapper.get('button[aria-label="Agregar objetivo"]');
    await addTargetBtn.trigger('click');
    expect(wrapper.find('button[aria-label="Quitar objetivo"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Falta seleccionar la entidad del objetivo');

    await pickTouchSelectOption(wrapper, 'button[aria-label="Tipo de objetivo"]', 'Producto');
    await pickTouchSelectOption(wrapper, 'button[aria-label="Tipo de objetivo"]', 'Categoría');
    await pickTouchSelectOption(wrapper, 'button[aria-label="Entidad objetivo"]', 'Llaveros');
    await wrapper.get('input[aria-label="Cantidad requerida"]').setValue('0');
    await addTargetBtn.trigger('click');
    expect(wrapper.text()).toContain('entre 1 y 9,999');

    await wrapper.get('input[aria-label="Cantidad requerida"]').setValue('2');
    await addTargetBtn.trigger('click');
    await flushPromises();
    expect(useToast().toasts.value.at(-1)?.message).toBe('Objetivo agregado');
    expect(wrapper.find('button[aria-label="Quitar objetivo"]').exists()).toBe(true);
    expect(wrapper.get('button[aria-label="Quitar objetivo"]').classes()).toContain('min-h-touch');
    await wrapper.get('button[aria-label="Quitar objetivo"]').trigger('click');
    expect(useToast().toasts.value.at(-1)?.message).toBe('Objetivo quitado');
    await pickTouchSelectOption(wrapper, 'button[aria-label="Entidad objetivo"]', 'Llaveros');
    await addTargetBtn.trigger('click');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Combo Bazar');

    // Probar alcances secundarios, TouchSwitch y vigencia con DateRangePicker
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Nueva promoción'))!
      .trigger('click');
    await flushPromises();
    await pickTouchSelectOption(wrapper, `#${getFieldButton('Tipo')}`, 'Porcentaje de descuento');
    await wrapper.get('input[placeholder="15"]').setValue('10');
    await pickTouchSelectOption(wrapper, `#${getFieldButton('Alcance')}`, 'Subcategoría');
    await pickTouchSelectOption(wrapper, `#${getFieldButton('Alcance')}`, 'Producto');
    await pickTouchSelectOption(wrapper, `#${getFieldButton('Alcance')}`, 'Variante');
    await wrapper.get('input[placeholder="100"]').setValue('50');
    await wrapper.get('input[placeholder="0.00"]').setValue('20');

    // Abrir DateRangePicker y aplicar hoy
    await wrapper.get(`#${getFieldButton('Vigencia')}`).trigger('click');
    await flushPromises();
    const dateDialog = wrapper.findAll('dialog').at(-1)!;
    await dateDialog.get('button[aria-current="date"]').trigger('click');
    await dateDialog
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar 1 día')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.get(`#${getFieldButton('Vigencia')}`).text()).toContain('1 día');

    const checkboxes = wrapper.findAll('input[type="checkbox"]');
    await checkboxes[0]!.setValue(false);
    await checkboxes[1]!.setValue(true);
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Cancelar')!
      .trigger('click');

    // Coherencia de precios y validación estricta de enteros/porcentaje/prioridad
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Nueva promoción'))!
      .trigger('click');
    await flushPromises();
    await wrapper.get('input[placeholder="Ej. 3 stickers por $50"]').setValue('Promo incoherente');
    await pickTouchSelectOption(wrapper, `#${getFieldButton('Tipo')}`, 'Paquete precio fijo');
    await pickTouchSelectOption(wrapper, `#${getFieldButton('Alcance')}`, 'Producto');
    await pickTouchSelectOption(wrapper, `#${getFieldButton('Producto objetivo')}`, 'Pin Zorro');
    await wrapper.get('input[placeholder="3"]').setValue('2');
    await wrapper.get('input[placeholder="50.00"]').setValue('200');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('$130.00 MXN');

    await pickTouchSelectOption(wrapper, `#${getFieldButton('Tipo')}`, 'Descuento fijo ($ MXN)');
    await pickTouchSelectOption(wrapper, `#${getFieldButton('Alcance')}`, 'Variante');
    await pickTouchSelectOption(wrapper, `#${getFieldButton('Variante objetivo')}`, 'Pin Zorro');
    await wrapper.get('input[placeholder="Opcional"]').setValue('1');
    await wrapper.get('input[placeholder="20.00"]').setValue('200');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('$65.00 MXN');

    await pickTouchSelectOption(wrapper, `#${getFieldButton('Tipo')}`, 'Porcentaje de descuento');
    await wrapper.get('input[placeholder="15"]').setValue('0');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('0.01 % y 100 %');

    await wrapper.get('input[placeholder="15"]').setValue('10');
    await wrapper.get('input[placeholder="100"]').setValue('abc');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('entero válido');

    // Al editar un campo, el error de validación se limpia de inmediato
    await wrapper.get('input[placeholder="100"]').setValue('100');
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);

    // Y sin editar, errores múltiples resaltan campos obligatorios y se ocultan tras 4500 ms
    vi.useFakeTimers();
    try {
      await pickTouchSelectOption(wrapper, `#${getFieldButton('Tipo')}`, 'Paquete precio fijo');
      await pickTouchSelectOption(wrapper, `#${getFieldButton('Alcance')}`, 'Producto');
      await wrapper.get('input[placeholder="Ej. 3 stickers por $50"]').setValue('');
      await wrapper.get('input[placeholder="3"]').setValue('');
      await wrapper.get('input[placeholder="50.00"]').setValue('');
      await wrapper.get('form').trigger('submit');
      await flushPromises();
      const multiAlert = wrapper.get('[role="alert"]');
      expect(multiAlert.text()).toContain('Faltan campos obligatorios:');
      expect(multiAlert.text()).toContain('Nombre');
      expect(multiAlert.text()).toContain('Cantidad (N)');
      expect(multiAlert.text()).toContain('Precio paquete ($ MXN)');
      expect(multiAlert.text()).toContain('Producto objetivo');
      expect(
        wrapper.get('input[placeholder="Ej. 3 stickers por $50"]').attributes('aria-invalid'),
      ).toBe('true');
      expect(wrapper.get('input[placeholder="3"]').attributes('aria-invalid')).toBe('true');
      expect(wrapper.get('input[placeholder="50.00"]').attributes('aria-invalid')).toBe('true');
      expect(wrapper.get(`#${getFieldButton('Producto objetivo')}`).attributes('aria-invalid')).toBe(
        'true',
      );
      vi.advanceTimersByTime(4500);
      await flushPromises();
      expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    } finally {
      vi.useRealTimers();
    }

    wrapper.unmount();
  });
});
