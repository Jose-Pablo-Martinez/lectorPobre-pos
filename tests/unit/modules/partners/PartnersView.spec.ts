/**
 * @file PartnersView.spec.ts
 * @description Prueba integral de `PartnersView.vue` sobre SQLite 3FN real:
 * alta/edición de aliado, envío en consignación, devolución, compra en firme con cobro en 2 pasos,
 * liquidación `LIQ-`, reporte cronológico filtrable, detalles y exportación PDF (`REM-`/`LIQ-`).
 * @satisfies RF-28, RF-29, RF-30, RF-31, RNF-06, RC-01..RC-03
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import PartnersView from '@/modules/partners/views/PartnersView.vue';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';
import { setViewport } from '../../../factories/posViewTestHelpers';

let ctx: PosTestContext;
const originalWidth = window.innerWidth;
const originalHeight = window.innerHeight;

beforeEach(async () => {
  setActivePinia(createPinia());
  ctx = await setupPosTestServices();
  await seedSamplePosCatalog(ctx.services);
});

afterEach(async () => {
  setViewport(originalWidth, originalHeight);
  await ctx.cleanup();
});

describe('PartnersView.vue — Flujos integrales sobre SQLite real', () => {
  it('crea aliado, envía/devuelve consignación, registra compra en firme, liquida y filtra reporte', async () => {
    setViewport(1024, 768);
    const cats = await ctx.services.repos.products.listCategories();
    await ctx.services.repos.products.createProduct({
      name: 'Pin Esmeralda',
      categoryId: cats[0]!.id,
      stock: 10,
      priceCents: 10000,
      costCents: 3000,
    });

    const wrapper = mount(PartnersView);
    await flushPromises();
    expect(wrapper.text()).toContain('Sin aliados registrados');

    // 1. Alta de Casa Esmeralda (ambos modelos, 20 %)
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Nuevo aliado'))
      ?.trigger('click');
    await flushPromises();
    await wrapper.find('input[placeholder="Ej. Casa Esmeralda"]').setValue('Casa Esmeralda');
    const formSheet = wrapper.findComponent({ name: 'PartnerFormSheet' });
    formSheet.findComponent({ name: 'TouchSelect' }).vm.$emit('update:modelValue', 'both');
    await flushPromises();
    await wrapper.find('input[placeholder="Ej. 20"]').setValue('20');
    await formSheet.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(wrapper.text()).toContain('Casa Esmeralda');

    // 2. Enviar 3 piezas en consignación
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Enviar consignación'))
      ?.trigger('click');
    await flushPromises();
    const dispatchSheet = wrapper.findComponent({ name: 'PartnerDispatchSheet' });
    const pickPin = () =>
      dispatchSheet.findAll('button').find((btn) => btn.text().includes('Pin Esmeralda'));
    await pickPin()?.trigger('click');
    await pickPin()?.trigger('click');
    await pickPin()?.trigger('click');
    await flushPromises();
    await dispatchSheet
      .findAll('button')
      .find((btn) => btn.text().includes('Registrar remisión'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('REM-');
    await dispatchSheet
      .findAll('button')
      .find((btn) => btn.text().includes('Compartir PDF'))
      ?.trigger('click');
    await flushPromises();
    await dispatchSheet
      .findAll('button')
      .filter((btn) => btn.text().trim() === 'Cerrar')
      .at(-1)
      ?.trigger('click');
    await flushPromises();

    // 3. Devolver 1 pieza de consignación mediante PartnerReturnSheet
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Devolver')
      ?.trigger('click');
    await flushPromises();
    const returnSheet = wrapper.findComponent({ name: 'PartnerReturnSheet' });
    await returnSheet.find('button[aria-label*="Aumentar"]').trigger('click');
    await returnSheet
      .findAll('button')
      .find((btn) => btn.text().includes('Registrar devolución'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Devolución registrada');
    await returnSheet
      .findAll('button')
      .filter((btn) => btn.text().trim() === 'Cerrar')
      .at(-1)
      ?.trigger('click');
    await flushPromises();

    // 4. Compra en firme pendiente con precio mayoreo y cobro en 2 pasos
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Compra en firme'))
      ?.trigger('click');
    await flushPromises();
    await pickPin()?.trigger('click');
    await flushPromises();
    await dispatchSheet.find('input[inputmode="decimal"]').setValue('75.00');
    await dispatchSheet
      .findAll('button')
      .find((btn) => btn.text().includes('Registrar remisión'))
      ?.trigger('click');
    await flushPromises();
    await dispatchSheet
      .findAll('button')
      .filter((btn) => btn.text().trim() === 'Cerrar')
      .at(-1)
      ?.trigger('click');
    await flushPromises();

    // Ver detalle rápido de nota pendiente, compartir PDF y cerrar
    const balanceCard = wrapper.findComponent({ name: 'PartnerConsignmentBalanceCard' });
    await balanceCard
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Ver detalle')
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Pin Esmeralda');
    await wrapper
      .findAll('button')
      .filter((btn) => btn.text().includes('Compartir PDF'))
      .at(-1)
      ?.trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .filter((btn) => btn.text().trim() === 'Cerrar')
      .at(-1)
      ?.trigger('click');
    await flushPromises();

    // Editar aliado desde tarjeta y alternar "Mostrar inactivos"
    await balanceCard
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Editar')
      ?.trigger('click');
    await flushPromises();
    await formSheet.find('form').trigger('submit.prevent');
    await flushPromises();
    await wrapper.find('input[type="checkbox"]').setValue(true);
    await flushPromises();
    await wrapper.find('button[aria-pressed]').trigger('click');
    await flushPromises();

    // Marcar compra en firme como pagada (diálogo en 2 pasos)
    await balanceCard
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Marcar como pagado')
      ?.trigger('click');
    await flushPromises();
    await balanceCard
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Confirmar cobro')
      ?.trigger('click');
    await flushPromises();
    expect(balanceCard.text()).toContain('Sin notas pendientes de cobro');

    // 5. Liquidar 2 piezas restantes
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Liquidar')
      ?.trigger('click');
    await flushPromises();
    const settleSheet = wrapper.findComponent({ name: 'PartnerSettlementSheet' });
    await settleSheet
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Todo')
      ?.trigger('click');
    await settleSheet.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(wrapper.text()).toContain('LIQ-');
    await settleSheet
      .findAll('button')
      .filter((btn) => btn.text().trim() === 'Cerrar')
      .at(-1)
      ?.trigger('click');
    await flushPromises();

    // 6. Buscar aliado en columna izquierda y cambiar a reporte cronológico filtrable
    const searchInput = wrapper.find('input[type="search"]');
    await searchInput.setValue('Esmeralda');
    expect(wrapper.text()).toContain('Casa Esmeralda');
    await wrapper.find('button[aria-label="Limpiar búsqueda"]').trigger('click');

    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().includes('Reporte cronológico'))
      ?.trigger('click');
    await flushPromises();

    const report = wrapper.findComponent({ name: 'PartnersChronologicalReport' });
    expect(report.text()).toContain('REM-');
    expect(report.text()).toContain('LIQ-');

    const selects = report.findAllComponents({ name: 'TouchSelect' });
    selects[0]?.vm.$emit('update:modelValue', 'settlement');
    await flushPromises();
    expect(report.text()).toContain('1 documento');

    // Abrir detalle de liquidación y compartir PDF
    await report
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Ver detalle')
      ?.trigger('click');
    await flushPromises();
    await report
      .findAll('button')
      .filter((btn) => btn.text().includes('Compartir PDF'))
      .at(-1)
      ?.trigger('click');
    await flushPromises();
    await report
      .findAll('button')
      .filter((btn) => btn.text().trim() === 'Cerrar')
      .at(-1)
      ?.trigger('click');
    await flushPromises();

    // Limpiar filtros, probar filtro por nota y abrir detalle de nota
    await report
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Limpiar filtros')
      ?.trigger('click');
    await flushPromises();
    selects[0]?.vm.$emit('update:modelValue', 'partner_consignment_out');
    await flushPromises();
    await report
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Ver detalle')
      ?.trigger('click');
    await flushPromises();
    expect(ctx.sharedBinaries.length).toBeGreaterThanOrEqual(2);
  });

  it('en móvil 360×800 usa navegación Maestro ↔ Detalle con botón Volver a aliados', async () => {
    setViewport(360, 800);
    await ctx.services.repos.partners.createPartner({
      name: 'Galería Centro',
      businessModel: 'consignment',
      defaultCommissionBps: 2500,
    });

    const wrapper = mount(PartnersView);
    await flushPromises();

    expect(wrapper.text()).toContain('Galería Centro');
    expect(wrapper.text()).not.toContain('Volver a aliados');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Galería Centro'))
      ?.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Volver a aliados');
    expect(wrapper.find('aside[aria-label="Lista de aliados comerciales"]').exists()).toBe(false);

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Volver a aliados'))
      ?.trigger('click');
    await flushPromises();

    expect(wrapper.find('aside[aria-label="Lista de aliados comerciales"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('Volver a aliados');
  });
});
