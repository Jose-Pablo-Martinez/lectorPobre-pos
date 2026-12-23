/**
 * @file SessionsView.spec.ts
 * @description Prueba integral de `SessionsView.vue` sobre SQLite 3FN real: edición de sesión y
 * fondo inicial, detalle y cancelación con elección obligatoria de stock, corte con advertencia
 * de borradores abiertos y consulta del historial archivado.
 * @satisfies RF-14, RF-16, RF-17..RF-23, RF-37, RC-01..RC-03
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import SessionsView from '@/modules/sessions/views/SessionsView.vue';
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
});

afterEach(async () => {
  setViewport(originalWidth, originalHeight);
  await ctx.cleanup();
});

describe('SessionsView.vue — Flujos integrales sobre SQLite real', () => {
  it('edita jornada, muestra detalle, cancela ticket eligiendo stock y cierra sesión con borrador', async () => {
    setViewport(1024, 768);
    const seeded = await seedSamplePosCatalog(ctx.services);
    const session = await ctx.services.repos.sessions.getOrCreateActiveSession({
      name: 'Bazar Centro',
      openingCashFloatCents: 30000,
    });
    const variantId = seeded.simplePin.variants[0]!.id;

    // 1 ticket confirmado, 1 borrador vacío (ignorado) y 1 borrador CON artículos (alertado)
    const confirmed = await ctx.services.repos.tickets.createDraftTicket({
      sessionId: session.id,
      customerLabel: 'Cliente 1',
    });
    await ctx.services.repos.tickets.upsertTicketItem({
      ticketId: confirmed.id,
      variantId,
      quantity: 1,
    });
    await ctx.services.repos.tickets.confirmTicket({
      ticketId: confirmed.id,
      payments: [{ paymentMethodCode: 'cash', amountCents: 6500 }],
    });
    await ctx.services.repos.tickets.createDraftTicket({ sessionId: session.id });
    const nonEmptyDraft = await ctx.services.repos.tickets.createDraftTicket({
      sessionId: session.id,
    });
    await ctx.services.repos.tickets.upsertTicketItem({
      ticketId: nonEmptyDraft.id,
      variantId: seeded.multiKeychain.variants[1]!.id,
      quantity: 2,
    });

    const wrapper = mount(SessionsView);
    await flushPromises();
    expect(wrapper.text()).toContain('Bazar Centro');
    expect(wrapper.text()).toContain('$300.00 MXN');

    // Editar sesión y fondo inicial
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Editar sesión'))
      ?.trigger('click');
    await flushPromises();
    const metaSheet = wrapper.findComponent({ name: 'SessionMetadataSheet' });
    await metaSheet.find('input[placeholder*="Santa Lucía"]').setValue('Bazar Editado');
    await metaSheet.find('input[inputmode="decimal"]').setValue('500.00');
    await metaSheet.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(wrapper.text()).toContain('Bazar Editado');
    expect(wrapper.text()).toContain('$500.00 MXN');

    // Abrir detalle del ticket, compartir PDF y abrir cancelación sin apilar modales
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Ver detalle')
      ?.trigger('click');
    await flushPromises();
    const detailModal = wrapper.findComponent({ name: 'TicketDetailModal' });
    await detailModal
      .findAll('button')
      .find((btn) => btn.text().includes('Compartir PDF'))
      ?.trigger('click');
    await flushPromises();
    expect(ctx.sharedBinaries[0]?.filename).toMatch(/^ticket-lp-/);

    await detailModal
      .findAll('button')
      .find((btn) => btn.text().includes('Cancelar ticket'))
      ?.trigger('click');
    await flushPromises();
    expect(detailModal.props('detail')).toBeNull();

    // CancelTicketModal exige elegir destino del stock + doble confirmación
    const cancelModal = wrapper.findComponent({ name: 'CancelTicketModal' });
    expect(cancelModal.props('open')).toBe(true);
    await cancelModal
      .findAll('button')
      .find((btn) => btn.text().includes('Devolver piezas al stock'))
      ?.trigger('click');
    await cancelModal.find('input[type="checkbox"]').setValue(true);
    await cancelModal.find('textarea').setValue('Error captura');
    await cancelModal
      .findAll('button')
      .filter((btn) => btn.text().includes('Cancelar ticket'))
      .at(-1)
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Cancelado');

    // Realizar corte con advertencia solo por el borrador CON artículos (2 piezas)
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Realizar corte'))
      ?.trigger('click');
    await flushPromises();
    const closeModal = wrapper.findComponent({ name: 'CloseSessionCutModal' });
    expect(closeModal.text()).toContain('1 ticket en borrador con artículos');
    expect(closeModal.text()).toContain('2 piezas reservadas');
    await closeModal.find('input[type="checkbox"]').setValue(true);
    await closeModal.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(wrapper.text()).toContain('Nueva jornada');

    // Ir a Historial archivado y seleccionar la sesión recién cerrada
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().includes('Historial archivado'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Bazar Editado');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Bazar Editado'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Retención hasta');

    // Ejercita handlers de cierre/cancelación en los 4 modales de SessionsView y purga
    await wrapper.findComponent({ name: 'SessionMetadataSheet' }).vm.$emit('close');
    await wrapper.findComponent({ name: 'CloseSessionCutModal' }).vm.$emit('close');
    await wrapper.findComponent({ name: 'TicketDetailModal' }).vm.$emit('close');
    await wrapper.findComponent({ name: 'CancelTicketModal' }).vm.$emit('cancel');
    await wrapper.findComponent({ name: 'ArchivedSessionsView' }).vm.$emit('purge', 'no-existe');
    await flushPromises();

    // Cambiar de vuelta a Sesión activa y verificar filtro + botón de conteo
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().includes('Sesión activa'))
      ?.trigger('click');
    await flushPromises();
    const cutCard = wrapper.findComponent({ name: 'SessionCutSummaryCard' });
    cutCard.vm.$emit('update:countedCashRaw', '500');
    await flushPromises();
    expect(cutCard.props('countedCashRaw')).toBe('500');
  });
});
