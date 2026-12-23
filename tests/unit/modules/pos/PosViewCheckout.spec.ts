/**
 * @file PosViewCheckout.spec.ts
 * @description Pruebas reales `UT-UI-02` de `PosView.vue` en tableta horizontal (`1024×768`):
 * tabs (máx. 4 + `"Ver todos"`), Split View, descuentos/promociones/cortesía, cobro + PDF
 * y vaciado confirmado sobre SQLite 3FN + Pinia real.
 * @satisfies RF-08..RF-13, RF-16, RF-33, RF-34, RC-01, RC-02, RC-03
 */
import { flushPromises, type mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTicketsStore } from '@/modules/pos/store/ticketsStore';
import { clearOverlayStack } from '@/shared/composables/useModalStack';
import { clearToasts } from '@/shared/composables/useToast';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';
import { mountPosView, setViewport } from '../../../factories/posViewTestHelpers';

describe('PosView — tableta horizontal, descuentos, cobro y PDF [UT-UI-02]', () => {
  let ctx: PosTestContext;
  const wrappers: Array<ReturnType<typeof mount>> = [];
  const originalWidth = window.innerWidth;
  const originalHeight = window.innerHeight;

  beforeEach(async () => {
    setActivePinia(createPinia());
    clearToasts();
    clearOverlayStack();
    ctx = await setupPosTestServices();
    await seedSamplePosCatalog(ctx.services);
  });

  afterEach(async () => {
    while (wrappers.length > 0) {
      wrappers.pop()?.unmount();
    }
    clearToasts();
    clearOverlayStack();
    setViewport(originalWidth, originalHeight);
    await ctx.cleanup();
  });

  it('en tableta horizontal 1024×768 muestra tabs (máx 4 + "Ver todos"), Split View y vaciado confirmado', async () => {
    await ctx.services.repos.promotions.createPromotion({
      name: 'Bono evento $10',
      promoType: 'fixed_amount_off',
      scopeType: 'all',
      discountCents: 1000,
      isAutoApply: false,
      targets: [],
    });
    setViewport(1024, 768);
    const wrapper = await mountPosView();
    wrappers.push(wrapper);
    await flushPromises();

    const store = useTicketsStore();
    await store.createDraftTicket('Mesa 2');
    await store.createDraftTicket('Mesa 3');
    await store.createDraftTicket('Mesa 4');
    await store.createDraftTicket('Mesa 5');
    await flushPromises();

    expect(wrapper.get('input[type="search"]').attributes('placeholder')).toBe(
      'Buscar por producto, palabra clave o SKU',
    );
    expect(wrapper.findAll('button[role="tab"]')).toHaveLength(4);
    expect(wrapper.get('button[aria-label="Nuevo ticket"]').classes()).toContain(
      'bg-brand-primary',
    );
    expect(wrapper.get('button[role="tab"][aria-selected="true"]').classes()).toContain(
      'bg-brand-primary/15',
    );
    const showAllBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Ver todos (5)'))!;
    await showAllBtn.trigger('click');
    await flushPromises();
    expect(wrapper.find('ul[aria-label="Lista de tickets abiertos"]').exists()).toBe(true);
    await wrapper.get('button[aria-label="Cerrar"]').trigger('click');
    await flushPromises();

    await wrapper.findAll('button[role="tab"]')[1]!.trigger('click');
    await flushPromises();
    await wrapper.findAll('button[role="tab"]')[1]!.trigger('keydown', { key: 'ArrowLeft' });
    await flushPromises();
    expect(wrapper.findAll('button[role="tab"]')[0]!.attributes('aria-selected')).toBe('true');

    // Agregar 2 piezas, aplicar descuento 10 %, confirmar venta y compartir PDF desde PosView
    const pinZorroBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Pin Zorro'))!;
    await pinZorroBtn.trigger('click');
    await flushPromises();
    await pinZorroBtn.trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === '10 %')!
      .trigger('click');
    await wrapper
      .get('dialog')
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar descuento')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).toContain('Descuento 10 %');

    // Quitar descuento y volver a probar cortesía 100 % y navegación a promociones
    const removeDiscountBtn = wrapper.get('button[aria-label="Quitar Descuento 10 %"]');
    await removeDiscountBtn.trigger('click');
    await flushPromises();
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).not.toContain(
      'Descuento 10 %',
    );
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar cortesía 100 %')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).toContain('Cortesía 100 %');
    await wrapper.get('button[aria-label="Quitar Cortesía 100 %"]').trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === '10 %')!
      .trigger('click');
    await wrapper
      .get('dialog')
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar descuento')!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Cobrar $117.00'))!
      .trigger('click');
    await flushPromises();
    const confirmSaleBtn = wrapper
      .findAll('dialog')
      .at(-1)!
      .findAll('button')
      .find((btn) => btn.text().includes('Cobrar $117.00'))!;
    vi.useFakeTimers();
    try {
      await confirmSaleBtn.trigger('pointerdown', { pointerType: 'touch', button: 0 });
      vi.advanceTimersByTime(2000);
    } finally {
      vi.useRealTimers();
    }
    await flushPromises();
    expect(wrapper.text()).toContain('Venta registrada');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Compartir ticket PDF')!
      .trigger('click');
    await flushPromises();
    expect(ctx.sharedBinaries).toHaveLength(1);
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Nuevo ticket')!
      .trigger('click');
    await flushPromises();

    // Agregar 2 piezas y vaciar con ConfirmModal en plural + estado vacío impersonal
    const stockRefilled = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Llavero Dragón Acrílico'))!;
    await stockRefilled.trigger('click');
    await flushPromises();
    await wrapper.findAll('input[type="radio"]')[1]!.setValue(true);
    await flushPromises();
    await stockRefilled.trigger('click');
    await flushPromises();
    await wrapper.findAll('input[type="radio"]')[1]!.setValue(true);
    await flushPromises();
    // Probar promoción manual, cancelar hoja y accesos rápidos a Promociones y Ajustes
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).toContain('Bono evento $10');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('dialog')
      .find((dialog) => dialog.text().includes('Aplicar descuento'))!
      .findAll('button')
      .find((btn) => btn.text() === 'Cancelar')!
      .trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Administrar promociones')!
      .trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Cobrar'))!
      .trigger('click');
    await flushPromises();
    await wrapper.get('input[type="radio"][value="transfer"]').setValue(true);
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Mostrar datos'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Ir a Ajustes')!
      .trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Vaciar ticket'))!
      .trigger('click');
    await flushPromises();
    const clearDialog = wrapper
      .findAll('dialog')
      .find((dialog) => dialog.text().includes('¿Vaciar el '))!;
    expect(clearDialog.text()).toContain('Se liberarán 2 piezas reservadas.');
    await clearDialog
      .findAll('button')
      .find((btn) => btn.text() === 'Vaciar')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).toContain('Ticket vacío');
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).toContain(
      'Sin artículos agregados',
    );
  });
});
