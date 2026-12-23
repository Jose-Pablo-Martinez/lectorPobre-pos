/**
 * @file SessionCutSummaryCard.spec.ts
 * @description Pruebas de componente de `SessionCutSummaryCard.vue`: separación de efectivo físico,
 * fondo inicial, arqueo en vivo (cuadre exacto, sobrante, faltante e inválido) y aviso de exclusión.
 * @satisfies RF-19, RF-20, RF-35, RF-37, RNF-06, RC-01, RC-02
 */
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { SessionCutSummary } from '@/core/services/cutCalculator';
import SessionCutSummaryCard from '@/modules/sessions/components/SessionCutSummaryCard.vue';

const BASE_SUMMARY: SessionCutSummary = {
  openingCashFloatCents: 50000,
  physicalCashGrossCents: 20000,
  expectedPhysicalCashCents: 70000,
  countedPhysicalCashCents: null,
  cashDiscrepancyCents: null,
  totalAllMethodsGrossCents: 50000,
  totalDiscountCents: 2500,
  totalCommissionCents: 1000,
  totalProductionCostCents: 15000,
  grossProfitBeforeFeesCents: 35000,
  netAfterCommissionCents: 49000,
  netProfitCents: 34000,
  confirmedTicketsCount: 3,
  cancelledTicketsCount: 1,
  breakdowns: [
    { paymentMethodCode: 'cash', grossCents: 20000, commissionCents: 0, netCents: 20000, ticketsCount: 2 },
    { paymentMethodCode: 'transfer', grossCents: 10000, commissionCents: 0, netCents: 10000, ticketsCount: 1 },
    { paymentMethodCode: 'terminal', grossCents: 20000, commissionCents: 1000, netCents: 19000, ticketsCount: 1 },
  ],
};

describe('SessionCutSummaryCard.vue', () => {
  it('muestra efectivo esperado, desglose, utilidad, ganancia neta y aviso de exclusión', async () => {
    const wrapper = mount(SessionCutSummaryCard, {
      props: { summary: BASE_SUMMARY, countedCashRaw: '', draftTicketsCount: 2 },
    });

    expect(wrapper.text()).toContain('$200.00 MXN');
    expect(wrapper.text()).toContain('$500.00 MXN');
    expect(wrapper.text()).toContain('$700.00 MXN');
    expect(wrapper.text()).toContain('2 borradores');
    expect(wrapper.text()).toContain('Comisión absorbida: -$10.00');
    expect(wrapper.text()).toContain('excluye entradas de almacén');

    await wrapper.setProps({ countedCashRaw: '700.00' });
    expect(wrapper.text()).toContain('Cuadre exacto');

    await wrapper.setProps({ countedCashRaw: '725.00' });
    expect(wrapper.text()).toContain('Sobrante en caja');
    expect(wrapper.text()).toContain('+$25.00 MXN');

    await wrapper.setProps({ countedCashRaw: '680.00' });
    expect(wrapper.text()).toContain('Faltante en caja');
    expect(wrapper.text()).toContain('-$20.00 MXN');

    await wrapper.setProps({ countedCashRaw: 'abc' });
    expect(wrapper.find('[role="alert"]').text()).toContain('importe MXN válido');

    await wrapper.find('input[inputmode="decimal"]').setValue('700');
    expect(wrapper.emitted('update:countedCashRaw')?.[0]).toEqual(['700']);

    await wrapper.setProps({ countedCashRaw: '700' });
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Cerrar sesión y hacer corte'))
      ?.trigger('click');
    expect(wrapper.emitted('request-close')).toHaveLength(1);
  });
});
