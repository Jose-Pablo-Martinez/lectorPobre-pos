/**
 * @file CheckoutSheet.spec.ts
 * @description Pruebas reales `UT-UI-04` de `CheckoutSheet.vue`, `CashChangeCalculator.vue` y
 * `TransferPaymentInfoModal.vue`: pago único, Pago Mixto, calculadora de cambio, QR sobre caja
 * blanca fija en Modo Oscuro, botón `"Copiar monto"` (`copyText`) y post-venta con PDF.
 * @satisfies RF-13, RF-16, RF-35, RF-36, RF-38, RC-01, RC-02
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaymentMethod, TransferPaymentInfo } from '@/core/domain';
import CheckoutSheet from '@/modules/pos/components/CheckoutSheet.vue';
import { useCatalogStore } from '@/modules/pos/store/catalogStore';
import { useTicketsStore } from '@/modules/pos/store/ticketsStore';
import { clearOverlayStack } from '@/shared/composables/useModalStack';
import { clearToasts, useToast } from '@/shared/composables/useToast';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

const SAMPLE_TRANSFER: TransferPaymentInfo = {
  bankName: 'BBVA',
  clabe: '012180012345678901',
  beneficiary: 'Lector Pobre Estudio',
  qrLocalPath: 'data:image/png;base64,iVBORw0KGgo=',
};

async function holdButtonToConfirm(
  button: ReturnType<ReturnType<typeof mount>['find']>,
  ms = 2000,
): Promise<void> {
  vi.useFakeTimers();
  try {
    await button.trigger('pointerdown', { pointerType: 'touch', button: 0 });
    vi.advanceTimersByTime(ms);
    await flushPromises();
  } finally {
    vi.useRealTimers();
  }
}

describe('CheckoutSheet — pago único, Pago Mixto y asistentes offline [UT-UI-04]', () => {
  let ctx: PosTestContext;
  let paymentMethods: readonly PaymentMethod[];

  beforeEach(async () => {
    setActivePinia(createPinia());
    clearToasts();
    clearOverlayStack();
    ctx = await setupPosTestServices();
    const seeded = await seedSamplePosCatalog(ctx.services);
    paymentMethods = await ctx.services.repos.settings.listPaymentMethods();

    const catalogStore = useCatalogStore();
    const ticketsStore = useTicketsStore();
    await catalogStore.loadCatalog();
    await ticketsStore.initializeSessionDrafts();
    // 1× Pin Zorro ($65) + 1× Llavero Azul ($110) = $175.00
    await ticketsStore.addVariantToActiveTicket(seeded.simplePin.variants[0]!.id, 1);
    await ticketsStore.addVariantToActiveTicket(seeded.multiKeychain.variants[1]!.id, 1);
  });

  afterEach(async () => {
    clearToasts();
    clearOverlayStack();
    await ctx.cleanup();
  });

  it('asiste en efectivo (cambio/faltante), transferencia (QR caja blanca + CLABE) y terminal (copiar monto)', async () => {
    const ticketsStore = useTicketsStore();
    const wrapper = mount(CheckoutSheet, {
      props: {
        open: true,
        ticketDetail: ticketsStore.activeTicket,
        paymentMethods,
        transferInfo: SAMPLE_TRANSFER,
      },
    });

    // Efectivo: inicia con "Exacto" iluminado y muestra Pago exacto
    const exactBtn = wrapper.findAll('button').find((btn) => btn.text() === 'Exacto')!;
    const bill200Btn = wrapper.findAll('button').find((btn) => btn.text() === '$200')!;
    const bill100Btn = wrapper.findAll('button').find((btn) => btn.text() === '$100')!;
    expect(exactBtn.attributes('aria-pressed')).toBe('true');
    expect(wrapper.get('output[aria-live="polite"]').text()).toContain('Pago exacto');
    expect(wrapper.get('output[aria-live="polite"]').text()).toContain('$0.00');

    // $200.00 -> ilumina $200 y cambio $25.00; $100.00 -> faltante $75.00
    await bill200Btn.trigger('click');
    expect(exactBtn.attributes('aria-pressed')).toBe('false');
    expect(bill200Btn.attributes('aria-pressed')).toBe('true');
    expect(wrapper.get('output[aria-live="polite"]').text()).toContain('$25.00');
    await bill100Btn.trigger('click');
    expect(wrapper.get('output[aria-live="polite"]').text()).toContain('Faltante');
    expect(wrapper.get('output[aria-live="polite"]').text()).toContain('$75.00');
    // Borrar el campo regresa a modo Exacto automáticamente
    const tenderedInput = wrapper.get('section[aria-label="Calculadora de cambio"] input');
    await tenderedInput.setValue('180');
    expect(bill100Btn.attributes('aria-pressed')).toBe('false');
    expect(exactBtn.attributes('aria-pressed')).toBe('false');
    expect(wrapper.get('output[aria-live="polite"]').text()).toContain('$5.00');
    await tenderedInput.setValue('');
    expect(exactBtn.attributes('aria-pressed')).toBe('true');
    await exactBtn.trigger('click');
    expect(wrapper.get('output[aria-live="polite"]').text()).toContain('Pago exacto');
    expect(wrapper.get('output[aria-live="polite"]').text()).toContain('$0.00');
    // Actualiza el importe exacto si cambia el total a pagar (ej. Pago Mixto)
    await wrapper.setProps({ ticketDetail: { ...ticketsStore.activeTicket!, totals: { ...ticketsStore.activeTicket!.totals, grossTotalCents: 15000 } } });
    await flushPromises();
    expect((tenderedInput.element as HTMLInputElement).value).toBe('150.00');
    await wrapper.setProps({ ticketDetail: ticketsStore.activeTicket });
    await flushPromises();

    // Transferencia: abrir modal QR (caja blanca fija bg-white) y copiar CLABE
    await wrapper.get('input[type="radio"][value="transfer"]').setValue(true);
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Mostrar datos'))!
      .trigger('click');
    await flushPromises();
    const qrBox = wrapper.get('[data-testid="transfer-qr-container"]');
    expect(qrBox.classes()).toContain('bg-white');
    expect(wrapper.text()).toContain('012 180 01234567890 1');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Copiar CLABE'))!
      .trigger('click');
    await flushPromises();
    expect(ctx.copiedTexts).toContain('012180012345678901');
    await wrapper
      .findAll('dialog')
      .at(-1)!
      .findAll('button')
      .find((btn) => btn.text() === 'Cerrar')!
      .trigger('click');

    // Terminal: comisión 5 % ($8.75) y botón "Copiar monto" exacto ("175.00")
    await wrapper.get('input[type="radio"][value="terminal"]').setValue(true);
    expect(wrapper.text()).toContain('$8.75');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Copiar monto'))!
      .trigger('click');
    await flushPromises();
    expect(ctx.copiedTexts).toContain('175.00');
    expect(useToast().toasts.value.at(-1)?.message).toBe('Monto copiado');

    // Toque corto NO confirma venta; mantener 2 s sí confirma pago único en Terminal
    const confirmBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Cobrar $175.00'))!;
    expect(confirmBtn.text()).not.toContain('·');
    await confirmBtn.trigger('click');
    expect(wrapper.emitted('confirm')).toBeUndefined();
    await holdButtonToConfirm(confirmBtn);
    expect(wrapper.emitted('confirm')?.[0]).toEqual([
      [{ paymentMethodCode: 'terminal', amountCents: 17500 }],
    ]);

    wrapper.unmount();
  });

  it('configura Pago Mixto ($100 Efectivo + $75 Terminal), copia "75.00" y muestra pantalla post-venta con PDF', async () => {
    const ticketsStore = useTicketsStore();
    const wrapper = mount(CheckoutSheet, {
      props: {
        open: true,
        ticketDetail: ticketsStore.activeTicket,
        paymentMethods,
        transferInfo: { bankName: '', clabe: '', beneficiary: '', qrLocalPath: '' },
      },
    });

    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Dividir pago')!
      .trigger('click');

    const cashInput = wrapper.get('input[aria-label="Monto en Efectivo"]');
    await cashInput.setValue('abc');
    expect(wrapper.text()).toContain('Importe no válido en Efectivo');
    expect(cashInput.attributes('aria-invalid')).toBe('true');
    await cashInput.setValue('100');
    expect(wrapper.text()).toContain('Saldo restante');
    expect(wrapper.text()).toContain('$75.00');

    // Completar resto en Terminal
    const fillButtons = wrapper.findAll('button').filter((btn) => btn.text() === 'Completar resto');
    await fillButtons[1]!.trigger('click');
    expect(wrapper.text()).toContain('$0.00');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Copiar monto'))!
      .trigger('click');
    await flushPromises();
    expect(ctx.copiedTexts).toContain('75.00');

    await holdButtonToConfirm(
      wrapper
        .findAll('button')
        .find((btn) => btn.text().includes('Cobrar $175.00'))!,
    );
    expect(wrapper.emitted('confirm')?.[0]).toEqual([
      [
        { paymentMethodCode: 'cash', amountCents: 10000 },
        { paymentMethodCode: 'terminal', amountCents: 7500 },
      ],
    ]);

    // Activar y desactivar 3er método (Transferencia)
    const transferCheckbox = wrapper.findAll('input[type="checkbox"]')[1]!;
    await transferCheckbox.setValue(true);
    expect(wrapper.find('input[aria-label="Monto en Transferencia"]').exists()).toBe(true);
    await transferCheckbox.setValue(false);
    expect(wrapper.find('input[aria-label="Monto en Transferencia"]').exists()).toBe(false);

    // Ejecutar confirmación real en SQLite y pasar a pantalla post-venta
    const confirmed = await ticketsStore.confirmActiveTicket([
      { paymentMethodCode: 'cash', amountCents: 10000 },
      { paymentMethodCode: 'terminal', amountCents: 7500 },
    ]);
    await wrapper.setProps({ confirmedTicket: confirmed });
    expect(wrapper.text()).toContain('Venta registrada');
    expect(wrapper.text()).toContain('Pago mixto (2 métodos)');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Compartir ticket PDF')!
      .trigger('click');
    expect(wrapper.emitted('share-pdf')?.[0]).toEqual([confirmed]);

    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Nuevo ticket')!
      .trigger('click');
    expect(wrapper.emitted('next-sale')).toHaveLength(1);

    wrapper.unmount();
  });

  it('muestra estado vacío en TransferPaymentInfoModal cuando no hay datos configurados', async () => {
    const ticketsStore = useTicketsStore();
    const wrapper = mount(CheckoutSheet, {
      props: {
        open: true,
        ticketDetail: ticketsStore.activeTicket,
        paymentMethods,
        transferInfo: { bankName: '', clabe: '', beneficiary: '', qrLocalPath: '' },
      },
    });
    await wrapper.get('input[type="radio"][value="transfer"]').setValue(true);
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Mostrar datos'))!
      .trigger('click');
    expect(wrapper.text()).toContain('Sin datos de transferencia configurados');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Ir a Ajustes')!
      .trigger('click');
    expect(wrapper.emitted('go-settings')).toHaveLength(1);
    wrapper.unmount();
  });

  it('muestra toast de error cuando copyText falla al copiar CLABE o monto en terminal', async () => {
    const originalCopyText = ctx.services.feedback.copyText.bind(ctx.services.feedback);
    ctx.services.feedback.copyText = () => Promise.resolve(false);
    const ticketsStore = useTicketsStore();
    const wrapper = mount(CheckoutSheet, {
      props: {
        open: true,
        ticketDetail: ticketsStore.activeTicket,
        paymentMethods,
        transferInfo: SAMPLE_TRANSFER,
      },
    });
    try {
      await wrapper.get('input[type="radio"][value="transfer"]').setValue(true);
      await wrapper
        .findAll('button')
        .find((btn) => btn.text().includes('Mostrar datos'))!
        .trigger('click');
      await wrapper
        .findAll('button')
        .find((btn) => btn.text().includes('Copiar CLABE'))!
        .trigger('click');
      await flushPromises();
      expect(useToast().toasts.value.at(-1)?.message).toBe('No fue posible copiar');
      expect(useToast().toasts.value.at(-1)?.variant).toBe('error');

      await wrapper
        .findAll('dialog')
        .at(-1)!
        .findAll('button')
        .find((btn) => btn.text() === 'Cerrar')!
        .trigger('click');
      clearToasts();
      await wrapper.get('input[type="radio"][value="terminal"]').setValue(true);
      await wrapper
        .findAll('button')
        .find((btn) => btn.text().includes('Copiar monto'))!
        .trigger('click');
      await flushPromises();
      expect(useToast().toasts.value.at(-1)?.message).toBe('No fue posible copiar');
    } finally {
      ctx.services.feedback.copyText = originalCopyText;
      wrapper.unmount();
    }
  });

  it('expone HelpTipButton de Pago Mixto y marca aria-invalid en CashChangeCalculator', async () => {
    const ticketsStore = useTicketsStore();
    const wrapper = mount(CheckoutSheet, {
      props: {
        open: true,
        ticketDetail: ticketsStore.activeTicket,
        paymentMethods,
        transferInfo: SAMPLE_TRANSFER,
      },
    });
    expect(wrapper.findComponent({ name: 'HelpTipButton' }).exists()).toBe(true);
    const receivedInput = wrapper.get('section[aria-label="Calculadora de cambio"] input');
    await receivedInput.setValue('abc');
    expect(receivedInput.attributes('aria-invalid')).toBe('true');
    expect(wrapper.text()).toContain('Importe no válido');
    wrapper.unmount();
  });
});
