/**
 * @file PromotionsAdminView.spec.ts
 * @description Pruebas reales sobre SQLite 3FN para `PromotionsAdminView.vue` y `PromotionFormSheet.vue`.
 * @satisfies RF-32, RC-01, RC-03
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import PromotionsAdminView from '@/modules/pos/views/PromotionsAdminView.vue';
import { clearOverlayStack } from '@/shared/composables/useModalStack';
import { clearToasts } from '@/shared/composables/useToast';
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
      { path: '/pos/promotions', component: PromotionsAdminView },
    ],
  });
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

  it('crea, desactiva, edita y elimina promociones locales con confirmación modal', async () => {
    const router = createTestRouter();
    await router.push('/pos/promotions');
    await router.isReady();

    const wrapper = mount(PromotionsAdminView, { global: { plugins: [router] } });
    await flushPromises();
    expect(wrapper.text()).toContain('Sin promociones registradas');

    // Alta de paquete precio fijo 3 × $50.00
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Nueva promoción'))!
      .trigger('click');
    await flushPromises();

    await wrapper.get('input[placeholder="Ej. 3 stickers por $50"]').setValue('3 Pines por $150');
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

    // Probar las demás modalidades, objetivos, combo y validación de importe inválido
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Nueva promoción'))!
      .trigger('click');
    await flushPromises();
    await wrapper.get('input[placeholder="Ej. 3 stickers por $50"]').setValue('Combo Bazar');
    const typeSelect = wrapper.get('select');
    await typeSelect.setValue('buy_x_get_y');
    expect(wrapper.text()).toContain('Lleva (X)');
    await wrapper.get('input[placeholder="3"]').setValue('3');
    await wrapper.get('input[placeholder="2"]').setValue('2');
    await typeSelect.setValue('percent_off');
    expect(wrapper.text()).toContain('Porcentaje (%)');
    await wrapper.get('input[placeholder="15"]').setValue('15');
    await wrapper.get('input[placeholder="Opcional"]').setValue('2');
    await typeSelect.setValue('fixed_amount_off');
    expect(wrapper.text()).toContain('Descuento ($ MXN)');
    await wrapper.get('input[placeholder="20.00"]').setValue('25');
    await wrapper.get('input[placeholder="Opcional"]').setValue('3');
    await typeSelect.setValue('combo');
    await wrapper.get('input[placeholder="120.00"]').setValue('invalido');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);

    // Agregar (validando no-op vacío, cambio de tipo y cantidad) y quitar objetivo de combo
    await wrapper.get('input[placeholder="120.00"]').setValue('120');
    const addTargetBtn = wrapper.get('button[aria-label="Agregar objetivo"]');
    await addTargetBtn.trigger('click');
    expect(wrapper.find('button[aria-label="Quitar objetivo"]').exists()).toBe(false);

    const comboTypeSelect = wrapper.get('select[aria-label="Tipo de objetivo"]');
    await comboTypeSelect.setValue('product');
    await comboTypeSelect.setValue('category');
    const comboQtyInput = wrapper.get('input[aria-label="Cantidad requerida"]');
    await comboQtyInput.setValue('2');
    const comboEntitySelect = wrapper.get('select[aria-label="Entidad objetivo"]');
    const firstOptionVal = comboEntitySelect.findAll('option')[1]!.attributes('value')!;
    await comboEntitySelect.setValue(firstOptionVal);
    await addTargetBtn.trigger('click');
    await flushPromises();
    expect(wrapper.find('button[aria-label="Quitar objetivo"]').exists()).toBe(true);
    await wrapper.get('button[aria-label="Quitar objetivo"]').trigger('click');
    await comboEntitySelect.setValue(firstOptionVal);
    await addTargetBtn.trigger('click');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Combo Bazar');

    // Probar alcances subcategory / product / variant y campos opcionales
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Nueva promoción'))!
      .trigger('click');
    await flushPromises();
    const formSelects = wrapper.findAll('form select');
    await formSelects[0]!.setValue('percent_off');
    await wrapper.get('input[placeholder="15"]').setValue('10');
    await formSelects[1]!.setValue('subcategory');
    await formSelects[1]!.setValue('product');
    await formSelects[1]!.setValue('variant');
    await wrapper.get('input[placeholder="100"]').setValue('50');
    await wrapper.get('input[placeholder="0.00"]').setValue('20');
    const dateInputs = wrapper.findAll('input[type="date"]');
    await dateInputs[0]!.setValue('2026-12-01');
    await dateInputs[1]!.setValue('2026-12-31');
    const checkboxes = wrapper.findAll('input[type="checkbox"]');
    await checkboxes[0]!.setValue(false);
    await checkboxes[1]!.setValue(true);
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Cancelar')!
      .trigger('click');

    wrapper.unmount();
  });
});
