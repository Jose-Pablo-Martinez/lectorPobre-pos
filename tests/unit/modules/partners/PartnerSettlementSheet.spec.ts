/**
 * @file PartnerSettlementSheet.spec.ts
 * @description Pruebas de componente de `PartnerSettlementSheet.vue`: cálculo en vivo con
 * `calculateConsignmentSettlement`, botón `Todo`, validación de formulario, emisión y PDF `LIQ-`.
 * @satisfies RF-30, RNF-06, RC-01, RC-02
 */
import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { PartnerConsignmentBalance, PartnerLocation } from '@/core/domain';
import type { PartnerSettlementPdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import PartnerSettlementSheet from '@/modules/partners/components/PartnerSettlementSheet.vue';
import type { PartnerVariantDisplayInfo } from '@/modules/partners/store/partnersStore';

const NOW = '2026-12-22T12:00:00.000Z';

const PARTNER: PartnerLocation = {
  id: 'par-1',
  name: 'Casa Esmeralda',
  businessModel: 'both',
  defaultCommissionBps: 2000,
  contactName: 'Sofía',
  contactPhone: null,
  address: null,
  notes: null,
  isActive: true,
  createdAt: NOW,
  updatedAt: NOW,
};

const BALANCES: readonly PartnerConsignmentBalance[] = [
  {
    partnerId: 'par-1',
    variantId: 'var-1',
    shippedQty: 6,
    returnedQty: 2,
    settledQty: 0,
    currentConsignmentStock: 4,
  },
];

const VARIANT_INFO: Readonly<Record<string, PartnerVariantDisplayInfo>> = {
  'var-1': {
    variantId: 'var-1',
    productName: 'Pin Luna',
    variantLabel: 'Dorado',
    sku: 'PIN-1',
    priceCents: 10000,
    costCents: 3000,
    localStock: 6,
    imagePath: null,
  },
};

const SETTLEMENT_DETAIL: PartnerSettlementPdfDetail = {
  settlement: {
    id: 'set-1',
    folio: 'LIQ-20261222-0001',
    partnerId: 'par-1',
    paymentMethodCode: 'transfer',
    appliedPartnerCommissionBps: 2000,
    grossSalesCents: 40000,
    partnerCommissionCents: 8000,
    netPayoutCents: 32000,
    totalProductionCostCents: 12000,
    netProfitCents: 20000,
    periodStartAt: null,
    periodEndAt: null,
    settledAt: NOW,
    notes: null,
    createdAt: NOW,
  },
  partner: { name: 'Casa Esmeralda' },
  items: [],
};

describe('PartnerSettlementSheet.vue — Liquidación de consignación y vista previa real', () => {
  it('valida vacío, calcula resumen contable en vivo con Todo, emite y comparte PDF', async () => {
    const onSettle = vi.fn(() => Promise.resolve(SETTLEMENT_DETAIL));
    const onSharePdf = vi.fn(() => Promise.resolve(true));
    const wrapper = mount(PartnerSettlementSheet, {
      props: {
        open: false,
        partner: PARTNER,
        balances: BALANCES,
        variantInfoById: VARIANT_INFO,
        onSettle,
        onSharePdf,
      },
    });
    await wrapper.setProps({ open: true });

    // Validación con 0 piezas vendidas
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.find('[role="alert"]').text()).toContain('al menos una pieza vendida');

    // Seleccionar todas las piezas (4 × $100 = $400 bruto, -$80 comisión, $320 neto, $200 ganancia)
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Todo')
      ?.trigger('click');
    await wrapper.find('input[inputmode="decimal"]').setValue('20');
    wrapper.findComponent({ name: 'TouchSelect' }).vm.$emit('update:modelValue', 'cash');
    wrapper
      .findComponent({ name: 'DateRangePicker' })
      .vm.$emit('update:range', { startDate: '2026-12-01', endDate: '2026-12-15' });
    await flushPromises();
    expect(wrapper.text()).toContain('$400.00 MXN');
    expect(wrapper.text()).toContain('-$80.00 MXN');
    expect(wrapper.text()).toContain('$320.00 MXN');
    expect(wrapper.text()).toContain('$200.00 MXN');

    await wrapper.find('textarea').setValue('Corte diciembre');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(onSettle).toHaveBeenCalledWith(
      expect.objectContaining({
        partnerId: 'par-1',
        commissionBpsOverride: 2000,
        paymentMethodCode: 'cash',
        items: [{ variantId: 'var-1', quantitySold: 4 }],
      }),
    );
    expect(wrapper.text()).toContain('LIQ-20261222-0001');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Compartir PDF'))
      ?.trigger('click');
    await flushPromises();
    expect(onSharePdf).toHaveBeenCalledOnce();
    await wrapper.setProps({ open: false });
  });

  it('muestra explicación operativa y recalcula en vivo al elegir recargo del aliado', async () => {
    const onSettle = vi.fn(() => Promise.resolve(SETTLEMENT_DETAIL));
    const wrapper = mount(PartnerSettlementSheet, {
      props: {
        open: false,
        partner: PARTNER,
        balances: BALANCES,
        variantInfoById: VARIANT_INFO,
        onSettle,
        onSharePdf: vi.fn(() => Promise.resolve(true)),
      },
    });
    await wrapper.setProps({ open: true });

    expect(wrapper.text()).toContain('piezas vendidas del inventario en consignación');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Todo')
      ?.trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Recargo del aliado'))
      ?.trigger('click');
    await flushPromises();

    // 4 × $100 = $400 base + 20 % ($80 recargo) = $480 bruto, $400 pago neto, $280 ganancia
    expect(wrapper.text()).toContain('$480.00 MXN');
    expect(wrapper.text()).toContain('+$80.00 MXN');
    expect(wrapper.text()).toContain('$400.00 MXN');
    expect(wrapper.text()).toContain('$280.00 MXN');

    // Alternar ida y vuelta a Descontar del precio y volver a Recargo del aliado
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Descontar del precio'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('$320.00 MXN');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Recargo del aliado'))
      ?.trigger('click');
    await flushPromises();

    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(onSettle).toHaveBeenCalledWith(
      expect.objectContaining({
        commissionMode: 'markup_on_base',
      }),
    );
    await wrapper.setProps({ open: false });
  });

  it('pagina más de 6 renglones preservando las cantidades marcadas entre páginas', async () => {
    const manyBalances: readonly PartnerConsignmentBalance[] = Array.from(
      { length: 8 },
      (_, idx) => ({
        partnerId: 'par-1',
        variantId: `var-${idx + 1}`,
        shippedQty: 5,
        returnedQty: 0,
        settledQty: 0,
        currentConsignmentStock: 5,
      }),
    );
    const manyInfo: Record<string, PartnerVariantDisplayInfo> = {};
    for (let idx = 0; idx < 8; idx += 1) {
      manyInfo[`var-${idx + 1}`] = {
        variantId: `var-${idx + 1}`,
        productName: `Pin ${idx + 1}`,
        variantLabel: 'Dorado',
        sku: `PIN-${idx + 1}`,
        priceCents: 10000,
        costCents: 3000,
        localStock: 6,
        imagePath: null,
      };
    }
    const onSettle = vi.fn(() => Promise.resolve(SETTLEMENT_DETAIL));
    const wrapper = mount(PartnerSettlementSheet, {
      props: {
        open: false,
        partner: PARTNER,
        balances: manyBalances,
        variantInfoById: manyInfo,
        onSettle,
        onSharePdf: vi.fn(() => Promise.resolve(true)),
      },
    });
    await wrapper.setProps({ open: true });

    expect(wrapper.text()).toContain('Página 1 de 2');
    // Marcar primera pieza (var-1) con Todo en página 1
    await wrapper.findAll('button').find((btn) => btn.text().trim() === 'Todo')?.trigger('click');
    expect(wrapper.text()).toContain('5 piezas marcadas');

    // Cambiar a página 2 y marcar var-7 con Todo
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Siguiente'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Página 2 de 2');
    expect(wrapper.text()).toContain('Pin 7');
    await wrapper.findAll('button').find((btn) => btn.text().trim() === 'Todo')?.trigger('click');
    expect(wrapper.text()).toContain('10 piezas marcadas');

    // Al enviar incluye cantidades de ambas páginas
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(onSettle).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          { variantId: 'var-1', quantitySold: 5 },
          { variantId: 'var-7', quantitySold: 5 },
        ],
      }),
    );
    await wrapper.setProps({ open: false });
  });
});
