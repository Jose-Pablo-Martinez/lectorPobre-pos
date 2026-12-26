/**
 * @file SessionModals.spec.ts
 * @description Pruebas focalizadas de `SessionMetadataSheet`, `CloseSessionCutModal`,
 * `CancelTicketModal`, `TicketDetailModal` y `ActiveSessionTicketsList` (validaciones inline,
 * buscador, filtros, paginación y cierre limpio sin mocks sobre lógica crítica).
 * @satisfies RF-14, RF-16, RF-17, RF-18, RF-37, RC-01..RC-03
 */
import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { TicketDetail, WorkSession } from '@/core/domain';
import type { SessionCutSummary } from '@/core/services/cutCalculator';
import ActiveSessionTicketsList from '@/modules/sessions/components/ActiveSessionTicketsList.vue';
import CancelTicketModal from '@/modules/sessions/components/CancelTicketModal.vue';
import CloseSessionCutModal from '@/modules/sessions/components/CloseSessionCutModal.vue';
import SessionMetadataSheet from '@/modules/sessions/components/SessionMetadataSheet.vue';
import TicketDetailModal from '@/modules/sessions/components/TicketDetailModal.vue';

const NOW = '2026-12-23T12:00:00.000Z';

const ACTIVE_SESSION: WorkSession = {
  id: 'ses-1',
  name: 'Bazar Mérida',
  sessionType: 'bazar',
  location: 'Centro',
  openingCashFloatCents: 20000,
  status: 'active',
  startedAt: NOW,
  closedAt: null,
  retentionExpiresAt: null,
  notes: null,
};

const CUT_SUMMARY: SessionCutSummary = {
  openingCashFloatCents: 20000,
  physicalCashGrossCents: 10000,
  expectedPhysicalCashCents: 30000,
  countedPhysicalCashCents: null,
  cashDiscrepancyCents: null,
  totalAllMethodsGrossCents: 10000,
  totalDiscountCents: 1500,
  totalCommissionCents: 0,
  totalProductionCostCents: 3000,
  grossProfitBeforeFeesCents: 7000,
  netAfterCommissionCents: 10000,
  netProfitCents: 7000,
  confirmedTicketsCount: 1,
  cancelledTicketsCount: 0,
  breakdowns: [
    { paymentMethodCode: 'cash', grossCents: 10000, commissionCents: 0, netCents: 10000, ticketsCount: 1 },
  ],
};

function makeTicketDetail(idx: number, status: 'confirmed' | 'cancelled' = 'confirmed'): TicketDetail {
  return {
    ticket: {
      id: `t-${idx}`,
      folio: `LP-20261223-000${idx}`,
      sessionId: 'ses-1',
      customerLabel: `Cliente ${idx}`,
      status,
      notes: null,
      stockRestoredOnCancel: status === 'cancelled' ? false : null,
      cancelReason: status === 'cancelled' ? 'Merma' : null,
      createdAt: NOW,
      updatedAt: NOW,
      confirmedAt: NOW,
      cancelledAt: status === 'cancelled' ? NOW : null,
    },
    items: [
      {
        id: `i-${idx}`,
        ticketId: `t-${idx}`,
        variantId: 'v-1',
        productNameSnapshot: 'Pin Zorro',
        variantLabelSnapshot: 'Dorado',
        unitPriceCentsSnapshot: 10000,
        unitCostCentsSnapshot: 3000,
        quantity: 1,
      },
    ],
    discounts:
      idx === 1
        ? [
            {
              id: 'd-1',
              ticketId: 't-1',
              ticketItemId: null,
              promotionId: null,
              sourceType: 'house_discount',
              discountKind: 'fixed_cents',
              labelSnapshot: 'Descuento amigo',
              discountBps: null,
              reason: null,
              appliedAmountCents: 1500,
              createdAt: NOW,
            },
          ]
        : [],
    payments: [
      {
        id: `pay-${idx}`,
        ticketId: `t-${idx}`,
        paymentMethodCode: 'cash',
        amountCents: 8500,
        appliedCommissionBps: 0,
        appliedFixedFeeCents: 0,
        appliedCommissionTaxBps: 0,
        createdAt: NOW,
      },
    ],
    totals: {
      ticketId: `t-${idx}`,
      sessionId: 'ses-1',
      status,
      paymentMethodCode: 'cash',
      paymentLegsCount: 1,
      subtotalCents: 10000,
      discountCents: idx === 1 ? 1500 : 0,
      grossTotalCents: idx === 1 ? 8500 : 10000,
      paidCents: idx === 1 ? 8500 : 10000,
      commissionCents: 0,
      productionCostCents: 3000,
    },
  };
}

describe('Modales y lista de tickets de Sesiones y Cortes', () => {
  it('SessionMetadataSheet valida errores inline, edita tipo/ubicación y emite save', async () => {
    const wrapper = mount(SessionMetadataSheet, {
      props: { open: true, session: ACTIVE_SESSION },
    });

    await wrapper.find('input[placeholder*="Santa Lucía"]').setValue('a');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);

    await wrapper.find('input[placeholder*="Santa Lucía"]').setValue('Tienda Sur');
    wrapper.findComponent({ name: 'TouchSelect' }).vm.$emit('update:modelValue', 'workshop');
    await wrapper.find('input[placeholder*="Stand"]').setValue('Estudio Sur');
    await wrapper.find('input[inputmode="decimal"]').setValue('350.00');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.emitted('save')?.[0]?.[0]).toEqual({
      name: 'Tienda Sur',
      sessionType: 'workshop',
      location: 'Estudio Sur',
      openingCashFloatCents: 35000,
    });
  });

  it('CloseSessionCutModal muestra fondo inicial actual, valida errores y advierte borradores con artículos', async () => {
    const wrapper = mount(CloseSessionCutModal, {
      props: {
        open: false,
        summary: CUT_SUMMARY,
        countedCashRaw: 'bad',
        draftTicketsCount: 0,
      },
    });
    await wrapper.setProps({ open: true });
    expect(wrapper.text()).toContain('Realizar corte');
    expect(wrapper.text()).toContain('Fondo inicial actual');
    expect(wrapper.text()).toContain('$200.00 MXN');
    expect(wrapper.text()).toContain('Fondo inicial siguiente ($ MXN)');

    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.find('[role="alert"]').text()).toContain('efectivo contado');

    await wrapper.setProps({ countedCashRaw: '300.00' });
    await wrapper.find('input[type="text"]').setValue('x');
    await wrapper.find('input[inputmode="decimal"]').setValue('abc');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.find('input[inputmode="decimal"]').attributes('aria-invalid')).toBe('true');

    await wrapper.find('input[type="text"]').setValue('Nueva Jornada');
    await wrapper.find('input[inputmode="decimal"]').setValue('200.00');
    wrapper.findComponent({ name: 'TouchSelect' }).vm.$emit('update:modelValue', 'other');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.emitted('confirm')?.[0]?.[0]).toMatchObject({
      countedPhysicalCashCents: 30000,
      nextSessionName: 'Nueva Jornada',
      nextSessionType: 'other',
    });

    await wrapper.setProps({ draftTicketsCount: 1, draftReservedPiecesCount: 3 });
    expect(wrapper.text()).toContain('1 ticket en borrador con artículos');
    expect(wrapper.text()).toContain('3 piezas reservadas');
  });

  it('CancelTicketModal y TicketDetailModal cubren no devolver stock, descuentos y cierre', async () => {
    const cancelled = makeTicketDetail(1, 'cancelled');
    const detailWrapper = mount(TicketDetailModal, {
      props: { detail: cancelled, allowCancel: true },
    });
    expect(detailWrapper.text()).toContain('Descuento amigo');
    expect(detailWrapper.text()).toContain('Merma');
    detailWrapper.findComponent({ name: 'BottomSheet' }).vm.$emit('close');
    expect(detailWrapper.emitted('close')).toHaveLength(1);

    const cancelWrapper = mount(CancelTicketModal, {
      props: { open: false, detail: makeTicketDetail(2) },
    });
    await cancelWrapper.setProps({ open: true });
    await cancelWrapper
      .findAll('button')
      .find((btn) => btn.text().includes('No devolver al stock'))
      ?.trigger('click');
    await cancelWrapper.find('input[type="checkbox"]').setValue(true);
    await cancelWrapper
      .findAll('button')
      .filter((btn) => btn.text().includes('Cancelar ticket'))
      .at(-1)
      ?.trigger('click');
    expect(cancelWrapper.emitted('confirm')?.[0]?.[0]).toMatchObject({
      ticketId: 't-2',
      restoreStock: false,
    });
  });

  it('ActiveSessionTicketsList busca por folio/cliente, filtra por estado, pagina y emite PDF / cancelar', async () => {
    const tickets = [
      ...Array.from({ length: 6 }, (_, i) => makeTicketDetail(i + 1, 'confirmed')),
      makeTicketDetail(7, 'cancelled'),
    ];
    const wrapper = mount(ActiveSessionTicketsList, {
      props: { tickets, allowCancel: true },
    });

    expect(wrapper.text()).toContain('Página 1 de 2');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Siguiente'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Página 2 de 2');

    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().trim() === 'Cancelados')
      ?.trigger('click');
    expect(wrapper.text()).toContain('1 ticket');
    expect(wrapper.text()).toContain('LP-20261223-0007');

    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().trim() === 'Confirmados')
      ?.trigger('click');
    await wrapper.find('input[placeholder*="folio"]').setValue('0002');
    expect(wrapper.text()).toContain('1 ticket');
    expect(wrapper.text()).toContain('LP-20261223-0002');
    await wrapper.find('input[placeholder*="folio"]').setValue('zzz-no-match');
    expect(wrapper.text()).toContain('Sin tickets que coincidan con la búsqueda');
    await wrapper.get('button[aria-label="Limpiar búsqueda de tickets"]').trigger('click');
    expect(wrapper.text()).toContain('6 tickets');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'PDF')
      ?.trigger('click');
    expect(wrapper.emitted('share-pdf')?.[0]).toEqual(['t-1']);

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Cancelar')
      ?.trigger('click');
    expect(wrapper.emitted('request-cancel')?.[0]?.[0]).toMatchObject({
      ticket: { id: 't-1' },
    });
  });
});
