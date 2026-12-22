/**
 * @file DiscountQuickSheet.spec.ts
 * @description Pruebas reales de `DiscountQuickSheet.vue`: chips rápidos %, modo $ MXN,
 * alcance por renglón vs ticket completo, promoción manual y cortesía 100 %.
 * @satisfies RF-32, RF-33, RC-01, RC-02
 */
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import DiscountQuickSheet from '@/modules/pos/components/DiscountQuickSheet.vue';
import { useCatalogStore } from '@/modules/pos/store/catalogStore';
import { usePromotionsStore } from '@/modules/pos/store/promotionsStore';
import { useTicketsStore } from '@/modules/pos/store/ticketsStore';
import { clearOverlayStack } from '@/shared/composables/useModalStack';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

describe('DiscountQuickSheet — descuentos de la casa, promos manuales y cortesía', () => {
  let ctx: PosTestContext;

  beforeEach(async () => {
    setActivePinia(createPinia());
    clearOverlayStack();
    ctx = await setupPosTestServices();
    const seeded = await seedSamplePosCatalog(ctx.services);
    const promosStore = usePromotionsStore();
    await promosStore.savePromotion({
      name: 'Promo bazar manual',
      promoType: 'fixed_amount_off',
      scopeType: 'all',
      discountCents: 1500,
      isAutoApply: false,
      targets: [],
    });
    const catalogStore = useCatalogStore();
    const ticketsStore = useTicketsStore();
    await catalogStore.loadCatalog();
    await ticketsStore.initializeSessionDrafts();
    await ticketsStore.addVariantToActiveTicket(seeded.simplePin.variants[0]!.id, 2);
    await ticketsStore.addVariantToActiveTicket(seeded.multiKeychain.variants[1]!.id, 1);
  });

  afterEach(async () => {
    clearOverlayStack();
    await ctx.cleanup();
  });

  it('permite elegir porcentaje rápido, monto fijo, alcance por renglón, promo manual y cortesía', async () => {
    const ticketsStore = useTicketsStore();
    const promosStore = usePromotionsStore();
    const wrapper = mount(DiscountQuickSheet, {
      props: {
        open: true,
        ticketDetail: ticketsStore.activeTicket!,
        manualPromotions: promosStore.manualPromotions,
      },
    });

    // Chip rápido 10 % sobre total $240.00 -> estimado $216.00
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === '10 %')!
      .trigger('click');
    expect(wrapper.get('output').text()).toContain('$216.00');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar descuento')!
      .trigger('click');
    expect(wrapper.emitted('apply-house')?.[0]).toEqual([
      { mode: 'percent_bps', value: 1000, ticketItemId: null, reason: null },
    ]);

    // Cambiar a alcance de renglón y monto fijo $20
    const radios = wrapper.findAll('input[type="radio"]');
    await radios[1]!.setValue(true);
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Monto ($ MXN)')!
      .trigger('click');
    await wrapper.get('input[inputmode="decimal"]').setValue('20');
    await wrapper.get('input[maxlength="40"]').setValue('Cliente VIP');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar descuento')!
      .trigger('click');
    expect(wrapper.emitted('apply-house')?.[1]).toEqual([
      {
        mode: 'fixed_cents',
        value: 2000,
        ticketItemId: ticketsStore.activeTicket!.items[0]!.id,
        reason: 'Cliente VIP',
      },
    ]);

    // Aplicar promoción manual y cortesía 100 %
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar')!
      .trigger('click');
    expect(wrapper.emitted('apply-manual-promo')?.[0]).toEqual([
      promosStore.manualPromotions[0]!.id,
    ]);

    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar cortesía 100 %')!
      .trigger('click');
    expect(wrapper.emitted('apply-courtesy')?.[0]).toEqual(['Cliente VIP']);

    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Administrar promociones')!
      .trigger('click');
    expect(wrapper.emitted('open-promos-admin')).toHaveLength(1);

    // Valor inválido muestra mensaje inline específico y borde rojo
    await wrapper.get('input[inputmode="decimal"]').setValue('abc');
    expect(wrapper.get('[role="alert"]').text()).toContain('no es válido');
    expect(wrapper.get('input[inputmode="decimal"]').attributes('aria-invalid')).toBe('true');
    expect(wrapper.get('output').text()).toContain('$240.00');

    await wrapper.get('input[inputmode="decimal"]').setValue('999');
    expect(wrapper.get('[role="alert"]').text()).toContain('supera el total aplicable');

    await radios[0]!.setValue(true);
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Porcentaje (%)')!
      .trigger('click');
    await wrapper.get('input[inputmode="decimal"]').setValue('150');
    expect(wrapper.get('[role="alert"]').text()).toContain('0.01 % y 100 %');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Cancelar')!
      .trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);

    wrapper.unmount();
  });
});
