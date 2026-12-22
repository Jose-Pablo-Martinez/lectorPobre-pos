/**
 * @file StockAndKardex.spec.ts
 * @description Pruebas de componente de `StockAdjustModal.vue` y `KardexHistoryDrawer.vue`.
 * @satisfies RF-02, RC-01, RC-02
 */
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { InventoryMovement, ProductVariant, ProductWithVariants } from '@/core/domain';
import KardexHistoryDrawer from '@/modules/inventory/components/KardexHistoryDrawer.vue';
import StockAdjustModal from '@/modules/inventory/components/StockAdjustModal.vue';

const NOW = '2026-12-22T12:00:00.000Z';

const VARIANT: ProductVariant = {
  id: 'var-1',
  productId: 'prod-1',
  sanityVariantKey: null,
  sku: 'PIN-1',
  label: 'Dorado',
  isDefault: true,
  stock: 5,
  priceCents: 6500,
  costCents: 2000,
  isActive: true,
  lowStockThreshold: null,
  remoteImageUrl: null,
  localImagePath: null,
  sortOrder: 0,
  createdAt: NOW,
  updatedAt: NOW,
};

const PRODUCT: ProductWithVariants = {
  id: 'prod-1',
  sanityId: null,
  name: 'Pin Zorro',
  slug: 'pin-zorro',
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
  variants: [VARIANT],
};

describe('StockAdjustModal.vue y KardexHistoryDrawer.vue', () => {
  it('calcula vista previa en vivo, cambia entre reposición y manual y emite ajuste negativo', async () => {
    const wrapper = mount(StockAdjustModal, {
      props: { open: false, product: PRODUCT, variant: VARIANT },
    });
    await wrapper.setProps({ open: true });
    expect(wrapper.find('output').text()).toContain('5 → 6');

    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.find('[role="alert"]').text()).toContain('motivo');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Ajuste manual'))
      ?.trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Sumar'))
      ?.trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Descontar'))
      ?.trigger('click');

    await wrapper.find('input[inputmode="numeric"]').setValue('99');
    expect(wrapper.find('output').text()).toContain('5 → -94');

    await wrapper.find('input[inputmode="numeric"]').setValue('abc');
    expect(wrapper.find('output').text()).toContain('5 → —');

    await wrapper.find('input[inputmode="numeric"]').setValue('2');
    expect(wrapper.find('output').text()).toContain('5 → 3');

    await wrapper.find('textarea').setValue('Conteo físico');
    await wrapper.find('form').trigger('submit.prevent');

    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual({
      variantId: 'var-1',
      quantityDelta: -2,
      movementType: 'manual_adjust',
      reason: 'Conteo físico',
    });

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Reposición'))
      ?.trigger('click');
    await wrapper.setProps({ open: false });
  });

  it('renderiza historial cronológico Kardex con deltas positivos, negativos y cero', () => {
    const emptyWrapper = mount(KardexHistoryDrawer, {
      props: { open: true, product: PRODUCT, variant: VARIANT, movements: [] },
    });
    expect(emptyWrapper.text()).toContain('Sin movimientos registrados');

    const loadingWrapper = mount(KardexHistoryDrawer, {
      props: { open: true, product: PRODUCT, variant: VARIANT, movements: [], loading: true },
    });
    expect(loadingWrapper.text()).toContain('Cargando movimientos');

    const movements: readonly InventoryMovement[] = [
      {
        id: 'mov-1',
        variantId: 'var-1',
        movementType: 'restock',
        quantityDelta: 5,
        stockBefore: 0,
        stockAfter: 5,
        referenceType: 'manual',
        referenceId: null,
        reason: 'Lote inicial',
        createdAt: NOW,
      },
      {
        id: 'mov-2',
        variantId: 'var-1',
        movementType: 'ticket_sale',
        quantityDelta: -1,
        stockBefore: 5,
        stockAfter: 4,
        referenceType: 'ticket',
        referenceId: 't-1',
        reason: null,
        createdAt: NOW,
      },
      {
        id: 'mov-3',
        variantId: 'var-1',
        movementType: 'manual_adjust',
        quantityDelta: 0,
        stockBefore: 4,
        stockAfter: 4,
        referenceType: 'manual',
        referenceId: null,
        reason: 'Verificación',
        createdAt: NOW,
      },
    ];
    const wrapper = mount(KardexHistoryDrawer, {
      props: { open: true, product: PRODUCT, variant: VARIANT, movements },
    });
    expect(wrapper.text()).toContain('Reposición de existencias');
    expect(wrapper.text()).toContain('+5');
    expect(wrapper.text()).toContain('Venta confirmada');
    expect(wrapper.text()).toContain('-1');
    expect(wrapper.text()).toContain('Verificación');
  });
});
