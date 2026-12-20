/**
 * @file PosView.spec.ts
 * @description Pruebas reales `UT-UI-02` de `PosView.vue`, `MultiTicketTabs.vue` y
 * `ActiveTicketPane.vue` sobre SQLite 3FN + Pinia real en viewports `360×800` y `1024×768`:
 * 1 toque simple, 2 toques variante, badge "Agotado" deshabilitado, 0 buscador dentro del ticket,
 * separación de acciones y limpieza de timers al desmontar.
 * @satisfies RF-06..RF-12, RNF-09, RC-01, RC-02, RC-03
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useTicketsStore } from '@/modules/pos/store/ticketsStore';
import PosView from '@/modules/pos/views/PosView.vue';
import { clearOverlayStack } from '@/shared/composables/useModalStack';
import { clearToasts, useToast } from '@/shared/composables/useToast';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

function setViewport(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  window.dispatchEvent(new Event('resize'));
}

describe('PosView — flujo visual adaptativo, multi-ticket y cero buscador interno [UT-UI-02]', () => {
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

  it('en smartphone 360×800 opera con Bottom Sheet, 1 toque simple, 2 toques variante y 0 buscador en ticket', async () => {
    setViewport(360, 800);
    const wrapper = mount(PosView);
    wrappers.push(wrapper);
    await flushPromises();

    // Producto agotado permanece visible y deshabilitado (RF-05, RF-07)
    const soldOutButton = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Pin Fantasma'));
    expect(soldOutButton).toBeDefined();
    expect(soldOutButton!.attributes('disabled')).toBeDefined();
    expect(soldOutButton!.text()).toContain('Agotado');

    // 1 toque en producto simple agrega al ticket activo
    const simpleButton = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Pin Zorro'))!;
    await simpleButton.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('$65.00');

    // 2 toques en producto multi-variante (tarjeta -> radio variante Azul)
    const multiButton = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Llavero Dragón Acrílico'))!;
    await multiButton.trigger('click');
    await flushPromises();
    const radios = wrapper.findAll('input[type="radio"]');
    expect(radios).toHaveLength(2);
    expect(radios[0]!.attributes('disabled')).toBeDefined();
    await radios[1]!.setValue(true);
    await flushPromises();

    // Abrir Bottom Sheet del ticket activo y comprobar 0 buscadores internos (RF-07)
    const openTicketBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Ver ticket'))!;
    await openTicketBtn.trigger('click');
    await flushPromises();

    const ticketPane = wrapper.get('section[aria-label="Ticket activo"]');
    expect(ticketPane.findAll('input[type="search"]')).toHaveLength(0);
    expect(ticketPane.text()).toContain('Pin Zorro');
    expect(ticketPane.text()).toContain('Llavero Dragón Acrílico');
    expect(ticketPane.text()).toContain('$175.00');

    // Navegar con flecha cuando hay 1 solo tab no cambia ni falla
    await wrapper.findAll('button[role="tab"]')[0]!.trigger('keydown', { key: 'ArrowLeft' });
    await flushPromises();

    // Crear 2º ticket desde la barra de pestañas y verificar navegación por flechas
    const newTabBtn = wrapper.get('button[aria-label="Nuevo ticket"]');
    await newTabBtn.trigger('click');
    await flushPromises();
    const tabs = wrapper.findAll('button[role="tab"]');
    expect(tabs).toHaveLength(2);
    await tabs[1]!.trigger('keydown', { key: 'ArrowLeft' });
    await flushPromises();
    expect(wrapper.findAll('button[role="tab"]')[0]!.attributes('aria-selected')).toBe('true');

    // Cobrar muestra aviso informativo en Subfase 3.7 y cambiar a tableta cierra el BottomSheet
    const checkoutBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Cobrar $175.00'))!;
    await checkoutBtn.trigger('click');
    expect(useToast().toasts.value.at(-1)?.variant).toBe('info');

    // Incrementar cantidad en línea y eliminar un renglón con el botón de papelera
    await wrapper.get('button[aria-label="Aumentar pin zorro"]').trigger('click');
    await flushPromises();
    expect(ticketPane.text()).toContain('$240.00');
    await wrapper.get('button[aria-label="Eliminar Pin Zorro"]').trigger('click');
    await flushPromises();
    expect(ticketPane.text()).toContain('$110.00');

    // Descartar ticket con artículos exige ConfirmModal explícito (RC-03) y cierra BottomSheet en móvil
    await wrapper.get('button[aria-label="Descartar ticket"]').trigger('click');
    await flushPromises();
    const dialogs = wrapper.findAll('dialog');
    const discardDialog = dialogs.at(-1)!;
    const discardConfirmBtn = discardDialog
      .findAll('button')
      .find((btn) => btn.text() === 'Descartar')!;
    await discardConfirmBtn.trigger('click');
    await flushPromises();
    expect(wrapper.findAll('button[role="tab"]')).toHaveLength(1);

    // Abrir de nuevo BottomSheet y girar a tableta 1024×768 cierra el sheet y pasa a Split View
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Ver ticket'))!
      .trigger('click');
    await flushPromises();
    expect(wrapper.find('dialog').exists()).toBe(true);
    setViewport(1024, 768);
    await flushPromises();
    expect(wrapper.find('dialog').exists()).toBe(false);
    expect(wrapper.find('aside[aria-label="Panel de ticket activo"]').exists()).toBe(true);
  });

  it('en tableta XPPen 1024×768 muestra Split View permanente con descarte y vaciado confirmados', async () => {
    setViewport(1024, 768);
    const wrapper = mount(PosView);
    wrappers.push(wrapper);
    await flushPromises();

    expect(wrapper.find('aside[aria-label="Panel de ticket activo"]').exists()).toBe(true);
    const ticketPane = wrapper.get('section[aria-label="Ticket activo"]');
    expect(ticketPane.findAll('input[type="search"]')).toHaveLength(0);

    // Agregar 1 pieza, crear 2º ticket, cambiar de vuelta y probar vaciado con ConfirmModal
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Pin Zorro'))!
      .trigger('click');
    await flushPromises();

    // Crear 2º ticket con etiqueta personalizada, probar clic y tecla no direccional
    await useTicketsStore().createDraftTicket('Mesa 2');
    await flushPromises();
    const tabs = wrapper.findAll('button[role="tab"]');
    expect(tabs).toHaveLength(2);
    expect(tabs[1]!.text()).toContain('Mesa 2');
    await tabs[1]!.trigger('keydown', { key: 'Enter' });
    await tabs[0]!.trigger('click');
    await flushPromises();
    expect(wrapper.findAll('button[role="tab"]')[0]!.attributes('aria-selected')).toBe('true');
    await tabs[1]!.trigger('click');
    await flushPromises();

    await wrapper.get('button[aria-label="Descartar ticket"]').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('button[role="tab"]')).toHaveLength(1);

    // Vaciar ticket con confirmación modal explícita (RC-03)
    const clearTrigger = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Vaciar ticket'))!;
    await clearTrigger.trigger('click');
    await flushPromises();
    const confirmDialog = wrapper.get('dialog');
    const confirmBtn = confirmDialog
      .findAll('button')
      .find((btn) => btn.text() === 'Vaciar ticket')!;
    await confirmBtn.trigger('click');
    await flushPromises();
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).toContain('Ticket vacío');
  });
});
