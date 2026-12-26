/**
 * @file PartnerForms.spec.ts
 * @description Pruebas de componente de `PartnerFormSheet.vue`, `PartnerDispatchSheet.vue` y
 * `PartnersChronologicalReport.vue` cubriendo validaciones inline, edición, modo devolución
 * (`Todo`), pago inmediato en compra en firme, filtros por fecha/aliado y compartición PDF.
 * @satisfies RF-29, RF-30, RF-31, RNF-06, RC-01, RC-02
 */
import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type {
  InventoryNote,
  PartnerConsignmentBalance,
  PartnerLocation,
  PartnerSettlement,
  ProductWithVariants,
} from '@/core/domain';
import type {
  InventoryNotePdfDetail,
  PartnerSettlementPdfDetail,
} from '@/core/services/inventoryNotePdfBuilder';
import PartnerConsignmentBalanceCard from '@/modules/partners/components/PartnerConsignmentBalanceCard.vue';
import PartnerDispatchSheet from '@/modules/partners/components/PartnerDispatchSheet.vue';
import PartnerFormSheet from '@/modules/partners/components/PartnerFormSheet.vue';
import PartnerReturnSheet from '@/modules/partners/components/PartnerReturnSheet.vue';
import PartnersChronologicalReport from '@/modules/partners/components/PartnersChronologicalReport.vue';
import type { PartnerVariantDisplayInfo } from '@/modules/partners/store/partnersStore';

const NOW = '2026-12-22T12:00:00.000Z';

const PARTNER: PartnerLocation = {
  id: 'par-1',
  name: 'Casa Esmeralda',
  businessModel: 'both',
  defaultCommissionBps: 2000,
  contactName: 'Sofía',
  contactPhone: '9991112233',
  address: 'Montejo',
  notes: 'Galería',
  isActive: true,
  createdAt: NOW,
  updatedAt: NOW,
};

const PRODUCT: ProductWithVariants = {
  id: 'prod-1',
  sanityId: null,
  name: 'Pin Galería',
  slug: 'pin-galeria',
  description: null,
  categoryId: 'cat-1',
  isActive: true,
  productScope: 'pos_only',
  remoteImageUrl: null,
  localImagePath: null,
  sanityRev: null,
  sanityUpdatedAt: null,
  createdAt: NOW,
  updatedAt: NOW,
  subcategoryIds: [],
  keywords: [],
  variants: [
    {
      id: 'var-1',
      productId: 'prod-1',
      sanityVariantKey: null,
      sku: 'PIN-1',
      label: 'Dorado',
      isDefault: true,
      stock: 2,
      priceCents: 10000,
      costCents: 3000,
      isActive: true,
      lowStockThreshold: null,
      remoteImageUrl: null,
      localImagePath: null,
      sortOrder: 0,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
};

const BALANCES: readonly PartnerConsignmentBalance[] = [
  {
    partnerId: 'par-1',
    variantId: 'var-1',
    shippedQty: 5,
    returnedQty: 0,
    settledQty: 0,
    currentConsignmentStock: 5,
  },
];

const VARIANT_INFO: Readonly<Record<string, PartnerVariantDisplayInfo>> = {
  'var-1': {
    variantId: 'var-1',
    productName: 'Pin Galería',
    variantLabel: 'Dorado',
    sku: 'PIN-1',
    priceCents: 10000,
    costCents: 3000,
    localStock: 2,
    imagePath: null,
  },
};

const NOTE_DETAIL: InventoryNotePdfDetail = {
  note: {
    id: 'n-1',
    folio: 'REM-20261222-0001',
    noteType: 'partner_wholesale_out',
    partnerId: 'par-1',
    source: 'manual',
    syncLogId: null,
    paymentMethodCode: 'cash',
    paymentStatus: 'paid',
    paidAt: NOW,
    notes: 'Entrega directa',
    createdAt: NOW,
    updatedAt: NOW,
  },
  partner: { name: 'Casa Esmeralda', businessModel: 'both' },
  items: [
    {
      id: 'ni-1',
      noteId: 'n-1',
      variantId: 'var-1',
      productNameSnapshot: 'Pin Galería',
      variantLabelSnapshot: 'Dorado',
      skuSnapshot: 'PIN-1',
      quantity: 2,
      unitPriceCentsSnapshot: 8000,
      unitCostCentsSnapshot: 3000,
    },
  ],
};

const SETTLEMENT_DETAIL: PartnerSettlementPdfDetail = {
  settlement: {
    id: 's-1',
    folio: 'LIQ-20261222-0001',
    partnerId: 'par-1',
    paymentMethodCode: 'transfer',
    appliedPartnerCommissionBps: 2000,
    grossSalesCents: 20000,
    partnerCommissionCents: 4000,
    netPayoutCents: 16000,
    totalProductionCostCents: 6000,
    netProfitCents: 10000,
    periodStartAt: null,
    periodEndAt: null,
    settledAt: NOW,
    notes: 'Quincena',
    createdAt: NOW,
  },
  partner: { name: 'Casa Esmeralda' },
  items: [
    {
      id: 'si-1',
      settlementId: 's-1',
      variantId: 'var-1',
      productNameSnapshot: 'Pin Galería',
      variantLabelSnapshot: 'Dorado',
      quantitySold: 2,
      unitPriceCentsSnapshot: 10000,
      unitCostCentsSnapshot: 3000,
    },
  ],
};

describe('PartnerFormSheet, PartnerDispatchSheet y PartnersChronologicalReport', () => {
  it('PartnerFormSheet valida errores, edita todos los campos y alterna estado activo', async () => {
    const wrapper = mount(PartnerFormSheet, {
      props: { open: false, partner: null },
    });
    await wrapper.setProps({ open: true });

    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);

    // Abrir en modo edición e interactuar con contacto, teléfono, dirección, notas y switch
    await wrapper.setProps({ partner: PARTNER });
    await wrapper.find('input[placeholder="Nombre de contacto"]').setValue('Ana');
    await wrapper.find('input[placeholder="Ej. 999 123 4567"]').setValue('9990001111');
    await wrapper.find('input[placeholder="Calle, colonia o referencia"]').setValue('Centro');
    await wrapper.find('textarea').setValue('Actualizado');
    await wrapper.find('input[type="checkbox"]').setValue(false);
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.emitted('save')?.[0]?.[0]).toMatchObject({
      mode: 'update',
      partnerId: 'par-1',
      patch: { contactName: 'Ana', contactPhone: '9990001111', address: 'Centro', isActive: false },
    });

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Cancelar')
      ?.trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);
    await wrapper.setProps({ open: false });
  });

  it('PartnerDispatchSheet cubre validación vacía, tope local, removeLine y pagado al entregar', async () => {
    const onDispatch = vi.fn(() => Promise.resolve(NOTE_DETAIL));
    const onSharePdf = vi.fn(() => Promise.resolve(true));

    const wrapper = mount(PartnerDispatchSheet, {
      props: {
        open: false,
        mode: 'wholesale_out',
        partner: PARTNER,
        products: [PRODUCT],
        categories: [{ id: 'cat-1', sanityId: null, name: 'Pines', slug: 'pines', sortOrder: 1, updatedAt: '' }],
        subcategories: [],
        defaultLowStockThreshold: 1,
        onDispatch,
        onSharePdf,
      },
    });
    await wrapper.setProps({ open: true });

    // Submit vacío muestra alerta
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Confirmar compra'))
      ?.trigger('click');
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);

    // Agregar hasta el tope (2) e intentar 3ra vez; probar Ver lista y quitar línea
    const pick = () => wrapper.findAll('button').find((btn) => btn.text().includes('Pin Galería'));
    await pick()?.trigger('click');
    await pick()?.trigger('click');
    await pick()?.trigger('click');
    expect(wrapper.find('[role="alert"]').text()).toContain('existencias locales');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Ver lista'))
      ?.trigger('click');
    await wrapper.find('button[aria-label="Quitar Pin Galería"]').trigger('click');

    // Agregar de nuevo, probar precio inválido y luego Pagado al entregar + notas
    await pick()?.trigger('click');
    await wrapper.find('input[inputmode="decimal"]').setValue('abc');
    expect(wrapper.find('input[inputmode="decimal"]').attributes('aria-invalid')).toBe('true');
    expect(wrapper.text()).toContain('Revisar los precios de mayoreo marcados');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Confirmar compra'))
      ?.trigger('click');
    expect(wrapper.find('[role="alert"]').text()).toContain('importe');

    await wrapper.find('input[inputmode="decimal"]').setValue('80.00');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Pagado al entregar'))
      ?.trigger('click');
    await wrapper.find('textarea').setValue('Pagado en efectivo');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Confirmar compra'))
      ?.trigger('click');
    await flushPromises();
    expect(onDispatch).toHaveBeenCalledOnce();
    await wrapper.setProps({ open: false });
  });

  it('PartnerReturnSheet valida vacío, usa atajo Todo, emite devolución y comparte PDF', async () => {
    const onReturn = vi.fn(() => Promise.resolve(NOTE_DETAIL));
    const onSharePdf = vi.fn(() => Promise.resolve(true));
    const wrapper = mount(PartnerReturnSheet, {
      props: {
        open: false,
        partner: PARTNER,
        balances: BALANCES,
        variantInfoById: VARIANT_INFO,
        onReturn,
        onSharePdf,
      },
    });
    await wrapper.setProps({ open: true });

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Registrar devolución'))
      ?.trigger('click');
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Todo')
      ?.trigger('click');
    await wrapper.find('textarea').setValue('Retiro total');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Registrar devolución'))
      ?.trigger('click');
    await flushPromises();
    expect(onReturn).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ variantId: 'var-1', quantity: 5 }] }),
    );

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Compartir PDF'))
      ?.trigger('click');
    await flushPromises();
    expect(onSharePdf).toHaveBeenCalledOnce();
    await wrapper.setProps({ open: false });
  });

  it('PartnersChronologicalReport filtra por fecha/aliado, muestra vacío y comparte PDF directo', async () => {
    const note: InventoryNote = NOTE_DETAIL.note;
    const settlement: PartnerSettlement = SETTLEMENT_DETAIL.settlement;
    const loadNoteDetail = vi.fn(() => Promise.resolve(NOTE_DETAIL));
    const loadSettlementDetail = vi.fn(() => Promise.resolve(SETTLEMENT_DETAIL));
    const shareNotePdf = vi.fn(() => Promise.resolve(true));
    const shareSettlementPdf = vi.fn(() => Promise.resolve(true));

    const wrapper = mount(PartnersChronologicalReport, {
      props: {
        notes: [note],
        settlements: [settlement],
        partners: [PARTNER],
        loadNoteDetail,
        loadSettlementDetail,
        shareNotePdf,
        shareSettlementPdf,
      },
    });

    // Compartir directo en ambas tarjetas
    const shareButtons = wrapper
      .findAll('button')
      .filter((btn) => btn.text().includes('Compartir PDF'));
    await shareButtons[0]?.trigger('click');
    await shareButtons[1]?.trigger('click');
    await flushPromises();
    expect(shareNotePdf).toHaveBeenCalledOnce();
    expect(shareSettlementPdf).toHaveBeenCalledOnce();

    // Filtrar por rango de fechas vacío y aliado
    const selects = wrapper.findAllComponents({ name: 'TouchSelect' });
    selects[1]?.vm.$emit('update:modelValue', 'par-1');
    wrapper.findComponent({ name: 'DateRangePicker' }).vm.$emit('update:range', {
      startDate: '2099-01-01',
      endDate: '2099-01-02',
    });
    await flushPromises();
    expect(wrapper.text()).toContain('Sin movimientos con los filtros actuales');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Limpiar filtros')
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('REM-20261222-0001');
  });

  it('PartnersChronologicalReport pagina automáticamente cuando hay más de 6 documentos', async () => {
    const manyNotes: InventoryNote[] = Array.from({ length: 8 }, (_, idx) => ({
      ...NOTE_DETAIL.note,
      id: `n-${idx + 1}`,
      folio: `REM-20261222-000${idx + 1}`,
      createdAt: `2026-12-22T12:0${idx}:00.000Z`,
    }));

    const wrapper = mount(PartnersChronologicalReport, {
      props: {
        notes: manyNotes,
        settlements: [],
        partners: [PARTNER],
        loadNoteDetail: vi.fn(() => Promise.resolve(NOTE_DETAIL)),
        loadSettlementDetail: vi.fn(() => Promise.resolve(SETTLEMENT_DETAIL)),
        shareNotePdf: vi.fn(() => Promise.resolve(true)),
        shareSettlementPdf: vi.fn(() => Promise.resolve(true)),
      },
    });

    expect(wrapper.text()).toContain('Página 1 de 2');
    expect(wrapper.findAll('ul[aria-label="Documentos del reporte cronológico"] > li')).toHaveLength(6);

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Siguiente'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Página 2 de 2');
    expect(wrapper.findAll('ul[aria-label="Documentos del reporte cronológico"] > li')).toHaveLength(2);
  });

  it('PartnerReturnSheet pagina más de 6 renglones preservando piezas a devolver entre páginas', async () => {
    const manyBalances: readonly PartnerConsignmentBalance[] = Array.from(
      { length: 8 },
      (_, idx) => ({
        partnerId: 'par-1',
        variantId: `var-${idx + 1}`,
        shippedQty: 4,
        returnedQty: 0,
        settledQty: 0,
        currentConsignmentStock: 4,
      }),
    );
    const manyInfo: Record<string, PartnerVariantDisplayInfo> = {};
    for (let idx = 0; idx < 8; idx += 1) {
      manyInfo[`var-${idx + 1}`] = {
        variantId: `var-${idx + 1}`,
        productName: `Pieza ${idx + 1}`,
        variantLabel: 'Estándar',
        sku: `PZ-${idx + 1}`,
        priceCents: 5000,
        costCents: 1500,
        localStock: 2,
        imagePath: null,
      };
    }
    const onReturn = vi.fn(() => Promise.resolve(NOTE_DETAIL));
    const wrapper = mount(PartnerReturnSheet, {
      props: {
        open: false,
        partner: PARTNER,
        balances: manyBalances,
        variantInfoById: manyInfo,
        onReturn,
        onSharePdf: vi.fn(() => Promise.resolve(true)),
      },
    });
    await wrapper.setProps({ open: true });

    expect(wrapper.text()).toContain('Página 1 de 2');
    await wrapper.findAll('button').find((btn) => btn.text().trim() === 'Todo')?.trigger('click');
    expect(wrapper.text()).toContain('4 a devolver');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Siguiente'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Página 2 de 2');
    await wrapper.findAll('button').find((btn) => btn.text().trim() === 'Todo')?.trigger('click');
    expect(wrapper.text()).toContain('8 a devolver');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Registrar devolución'))
      ?.trigger('click');
    await flushPromises();
    expect(onReturn).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          { variantId: 'var-1', quantity: 4 },
          { variantId: 'var-7', quantity: 4 },
        ],
      }),
    );
    await wrapper.setProps({ open: false });
  });

  it('PartnerConsignmentBalanceCard pagina saldos y notas pendientes y reinicia al cambiar aliado', async () => {
    const manyBalances: readonly PartnerConsignmentBalance[] = Array.from(
      { length: 7 },
      (_, idx) => ({
        partnerId: 'par-1',
        variantId: `var-${idx + 1}`,
        shippedQty: 3,
        returnedQty: 0,
        settledQty: 0,
        currentConsignmentStock: 3,
      }),
    );
    const manyNotes: readonly InventoryNote[] = Array.from({ length: 6 }, (_, idx) => ({
      ...NOTE_DETAIL.note,
      id: `ws-${idx + 1}`,
      folio: `REM-20261222-001${idx}`,
      paymentStatus: 'pending',
      paymentMethodCode: null,
      paidAt: null,
    }));

    const wrapper = mount(PartnerConsignmentBalanceCard, {
      props: {
        partner: PARTNER,
        balances: manyBalances,
        pendingWholesaleNotes: manyNotes,
        variantInfoById: VARIANT_INFO,
      },
    });

    const pagers = wrapper.findAllComponents({ name: 'PaginationBar' });
    expect(pagers).toHaveLength(2);
    pagers[0]!.vm.$emit('update:currentPage', 2);
    pagers[1]!.vm.$emit('update:currentPage', 2);
    await flushPromises();
    expect(wrapper.text()).toContain('Página 2 de 2');

    await wrapper.setProps({ partner: { ...PARTNER, id: 'par-2', name: 'Otro Aliado' } });
    await flushPromises();
    expect(wrapper.text()).toContain('Página 1 de 2');
  });
});
