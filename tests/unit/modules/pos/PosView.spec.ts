/**
 * @file PosView.spec.ts
 * @description Pruebas reales `UT-UI-02` de `PosView.vue`, `MultiTicketTabs.vue`,
 * `TicketsListSheet.vue`, `CreateTicketModal.vue` y `ActiveTicketPane.vue` sobre SQLite 3FN +
 * Pinia real en las 4 clases MD3 (`360×800`, `800×360`, `768×1024`, `1024×768`).
 * @satisfies RF-06..RF-12, RNF-09, RC-01, RC-02, RC-03
 */
import { createMemoryHistory, createRouter } from 'vue-router';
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

function createPosTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/pos', component: PosView },
      { path: '/promotions', component: { template: '<div />' } },
      { path: '/pos/promotions', redirect: '/promotions' },
      { path: '/settings', component: { template: '<div />' } },
    ],
  });
}

async function mountPosView() {
  const router = createPosTestRouter();
  await router.push('/pos');
  await router.isReady();
  return mount(PosView, { global: { plugins: [router] } });
}

function setViewport(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  window.dispatchEvent(new Event('resize'));
}

async function confirmModalAction(
  wrapper: ReturnType<typeof mount>,
  buttonText: string,
): Promise<void> {
  const dialog = wrapper.findAll('dialog').at(-1)!;
  const confirmBtn = dialog.findAll('button').find((btn) => btn.text() === buttonText)!;
  await confirmBtn.trigger('click');
  await flushPromises();
}

describe('PosView — 4 clases responsivas MD3, multi-ticket modal y cero buscador interno [UT-UI-02]', () => {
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

  it('en smartphone 360×800 usa selector compacto, lista vertical, modales de crear/eliminar y BottomSheet sin doble tarjeta', async () => {
    setViewport(360, 800);
    const wrapper = await mountPosView();
    wrappers.push(wrapper);
    await flushPromises();

    // Placeholder compacto en móvil vertical para evitar texto recortado
    expect(wrapper.get('input[type="search"]').attributes('placeholder')).toBe(
      'Buscar producto o SKU',
    );
    expect(wrapper.find('button[role="tab"]').exists()).toBe(false);
    expect(wrapper.find('button[aria-label="Ver tickets abiertos"]').exists()).toBe(true);

    // Producto agotado visible y deshabilitado; 1 toque simple y 2 toques variante
    const soldOutButton = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Pin Fantasma'))!;
    expect(soldOutButton.attributes('disabled')).toBeDefined();
    expect(soldOutButton.text()).toContain('Agotado');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Pin Zorro'))!
      .trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Llavero Dragón Acrílico'))!
      .trigger('click');
    await flushPromises();
    const radios = wrapper.findAll('input[type="radio"]');
    expect(radios[0]!.attributes('disabled')).toBeDefined();
    await radios[1]!.setValue(true);
    await flushPromises();

    // Botón "+ Nuevo" en móvil usa variante primaria azul para no perderse
    expect(wrapper.get('button[aria-label="Nuevo ticket"]').classes()).toContain(
      'bg-brand-primary',
    );
    // Crear 2º ticket mediante CreateTicketModal: primero probar cancelar, luego límite de 24 chars
    await wrapper.get('button[aria-label="Nuevo ticket"]').trigger('click');
    await flushPromises();
    await wrapper
      .findAll('dialog')
      .at(-1)!
      .findAll('button')
      .find((btn) => btn.text() === 'Cancelar')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.find('dialog').exists()).toBe(false);

    await wrapper.get('button[aria-label="Nuevo ticket"]').trigger('click');
    await flushPromises();
    const labelInput = wrapper.get('input[type="text"]');
    expect(labelInput.attributes('maxlength')).toBe('24');
    expect(wrapper.get('[data-testid="ticket-label-counter"]').text()).toBe('0 / 24');
    await labelInput.setValue('Referencia bastante!!');
    expect(wrapper.get('[data-testid="ticket-label-counter"]').classes()).toContain(
      'text-status-warn',
    );
    await labelInput.setValue('Mesa 2');
    expect(wrapper.get('[data-testid="ticket-label-counter"]').text()).toBe('6 / 24');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('button[aria-label="Ver tickets abiertos"]').text()).toContain('Mesa 2');
    expect(useToast().toasts.value.at(-1)?.message).toBe('Ticket "Mesa 2" creado');
    expect(useToast().toasts.value.at(-1)?.variant).toBe('success');

    // Abrir TicketsListSheet, eliminar borrador vacío sin mensaje de relleno y validar toast
    await wrapper.get('button[aria-label="Ver tickets abiertos"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('ul[aria-label="Lista de tickets abiertos"]').exists()).toBe(true);
    await wrapper.get('button[aria-label="Eliminar Mesa 2"]').trigger('click');
    await flushPromises();
    const deleteDialog = wrapper.findAll('dialog').at(-1)!;
    expect(deleteDialog.text()).toContain('¿Eliminar el ticket "Mesa 2"?');
    expect(deleteDialog.find('p').exists()).toBe(false);
    expect(deleteDialog.classes()).toContain('max-w-sm');
    expect(deleteDialog.classes()).not.toContain('h-dvh');
    expect(deleteDialog.find('[data-testid="sheet-drag-handle"]').exists()).toBe(false);
    await confirmModalAction(wrapper, 'Eliminar');
    expect(wrapper.text()).not.toContain('Mesa 2');
    expect(useToast().toasts.value.at(-1)?.message).toBe('Ticket "Mesa 2" eliminado');

    // Cerrar lista y abrir BottomSheet embebido del ticket activo (sin borde duplicado ni buscador)
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Crear ticket')!
      .trigger('click');
    await flushPromises();
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    await wrapper.get('button[aria-label="Ver tickets abiertos"]').trigger('click');
    await flushPromises();
    await wrapper
      .find('ul[aria-label="Lista de tickets abiertos"] li button')!
      .trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Ver ticket'))!
      .trigger('click');
    await flushPromises();

    const ticketPane = wrapper.get('section[aria-label="Ticket activo"]');
    expect(ticketPane.classes()).not.toContain('border');
    expect(ticketPane.findAll('input[type="search"]')).toHaveLength(0);
    expect(ticketPane.text()).toContain('$175.00');

    // Ajustar cantidad, eliminar renglón y abrir CheckoutSheet real
    await wrapper.get('button[aria-label="Aumentar pin zorro"]').trigger('click');
    await flushPromises();
    expect(ticketPane.text()).toContain('$240.00');
    await wrapper.get('button[aria-label="Eliminar Pin Zorro"]').trigger('click');
    await flushPromises();
    expect(ticketPane.text()).toContain('$110.00');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Cobrar $110.00'))!
      .trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Cobrar ticket');
    expect(wrapper.text()).toContain('Confirmar venta · $110.00');
    await wrapper
      .findAll('dialog')
      .at(-1)!
      .get('button[aria-label="Cerrar"]')
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Ver ticket'))!
      .trigger('click');
    await flushPromises();
    const reopenedPane = wrapper.get('section[aria-label="Ticket activo"]');

    // Botón texto "Eliminar" en ticket activo muestra pieza reservada en singular y cierra sheet
    const deleteActiveBtn = reopenedPane.findAll('button').find((btn) => btn.text() === 'Eliminar')!;
    await deleteActiveBtn.trigger('click');
    await flushPromises();
    const activeDeleteDialog = wrapper.findAll('dialog').at(-1)!;
    expect(activeDeleteDialog.text()).toContain('¿Eliminar el Ticket #');
    expect(activeDeleteDialog.text()).toContain('Se liberará 1 pieza reservada.');
    await confirmModalAction(wrapper, 'Eliminar');
    expect(wrapper.find('dialog').exists()).toBe(false);
    expect(useToast().toasts.value.at(-1)?.message).toMatch(/^Ticket #\d+ eliminado$/);
  });

  it('en celular horizontal 800×360 y tableta vertical 768×1024 abre el ticket en Side Sheet sin Split View apretado', async () => {
    setViewport(800, 360);
    const wrapper = await mountPosView();
    wrappers.push(wrapper);
    await flushPromises();

    expect(wrapper.find('aside[aria-label="Panel de ticket activo"]').exists()).toBe(false);
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Ver ticket'))!
      .trigger('click');
    await flushPromises();
    expect(wrapper.get('dialog').classes()).toContain('h-dvh');

    // En 800×360 CreateTicketModal abre como diálogo compacto centrado (no Side Sheet h-dvh)
    await wrapper.get('button[aria-label="Nuevo ticket"]').trigger('click');
    await flushPromises();
    const createDialog = wrapper.findAll('dialog').at(-1)!;
    expect(createDialog.classes()).toContain('max-w-md');
    expect(createDialog.classes()).not.toContain('h-dvh');
    await createDialog
      .findAll('button')
      .find((btn) => btn.text() === 'Cancelar')!
      .trigger('click');
    await flushPromises();

    setViewport(768, 1024);
    await flushPromises();
    expect(wrapper.find('aside[aria-label="Panel de ticket activo"]').exists()).toBe(false);
    expect(wrapper.get('dialog').classes()).toContain('h-dvh');

    // Al rotar a 1024×768 se cierra el sheet y activa Split View permanente
    setViewport(1024, 768);
    await flushPromises();
    expect(wrapper.find('dialog').exists()).toBe(false);
    expect(wrapper.find('aside[aria-label="Panel de ticket activo"]').exists()).toBe(true);
  });

  it('en tableta horizontal 1024×768 muestra tabs (máx 4 + "Ver todos"), Split View y vaciado confirmado', async () => {
    await ctx.services.repos.promotions.createPromotion({
      name: 'Bono evento $10',
      promoType: 'fixed_amount_off',
      scopeType: 'all',
      discountCents: 1000,
      isAutoApply: false,
      targets: [],
    });
    setViewport(1024, 768);
    const wrapper = await mountPosView();
    wrappers.push(wrapper);
    await flushPromises();

    const store = useTicketsStore();
    await store.createDraftTicket('Mesa 2');
    await store.createDraftTicket('Mesa 3');
    await store.createDraftTicket('Mesa 4');
    await store.createDraftTicket('Mesa 5');
    await flushPromises();

    expect(wrapper.get('input[type="search"]').attributes('placeholder')).toBe(
      'Buscar por producto, palabra clave o SKU',
    );
    expect(wrapper.findAll('button[role="tab"]')).toHaveLength(4);
    expect(wrapper.get('button[aria-label="Nuevo ticket"]').classes()).toContain(
      'bg-brand-primary',
    );
    expect(wrapper.get('button[role="tab"][aria-selected="true"]').classes()).toContain(
      'bg-brand-primary/15',
    );
    const showAllBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Ver todos (5)'))!;
    await showAllBtn.trigger('click');
    await flushPromises();
    expect(wrapper.find('ul[aria-label="Lista de tickets abiertos"]').exists()).toBe(true);
    await wrapper.get('button[aria-label="Cerrar"]').trigger('click');
    await flushPromises();

    await wrapper.findAll('button[role="tab"]')[1]!.trigger('click');
    await flushPromises();
    await wrapper.findAll('button[role="tab"]')[1]!.trigger('keydown', { key: 'ArrowLeft' });
    await flushPromises();
    expect(wrapper.findAll('button[role="tab"]')[0]!.attributes('aria-selected')).toBe('true');

    // Agregar 2 piezas, aplicar descuento 10 %, confirmar venta y compartir PDF desde PosView
    const pinZorroBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Pin Zorro'))!;
    await pinZorroBtn.trigger('click');
    await flushPromises();
    await pinZorroBtn.trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === '10 %')!
      .trigger('click');
    await wrapper
      .get('dialog')
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar descuento')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).toContain('Descuento 10 %');

    // Quitar descuento y volver a probar cortesía 100 % y navegación a promociones
    const removeDiscountBtn = wrapper.get('button[aria-label="Quitar Descuento 10 %"]');
    await removeDiscountBtn.trigger('click');
    await flushPromises();
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).not.toContain(
      'Descuento 10 %',
    );
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar cortesía 100 %')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).toContain('Cortesía 100 %');
    await wrapper.get('button[aria-label="Quitar Cortesía 100 %"]').trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === '10 %')!
      .trigger('click');
    await wrapper
      .get('dialog')
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar descuento')!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Cobrar $117.00'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Confirmar venta'))!
      .trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Venta registrada');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Compartir ticket PDF')!
      .trigger('click');
    await flushPromises();
    expect(ctx.sharedBinaries).toHaveLength(1);
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Nuevo ticket')!
      .trigger('click');
    await flushPromises();

    // Agregar 2 piezas y vaciar con ConfirmModal en plural + estado vacío impersonal
    const stockRefilled = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Llavero Dragón Acrílico'))!;
    await stockRefilled.trigger('click');
    await flushPromises();
    await wrapper.findAll('input[type="radio"]')[1]!.setValue(true);
    await flushPromises();
    await stockRefilled.trigger('click');
    await flushPromises();
    await wrapper.findAll('input[type="radio"]')[1]!.setValue(true);
    await flushPromises();
    // Probar promoción manual, cancelar hoja y accesos rápidos a Promociones y Ajustes
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).toContain('Bono evento $10');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('dialog')
      .find((dialog) => dialog.text().includes('Aplicar descuento'))!
      .findAll('button')
      .find((btn) => btn.text() === 'Cancelar')!
      .trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar descuento'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Administrar promociones')!
      .trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Cobrar'))!
      .trigger('click');
    await flushPromises();
    await wrapper.get('input[type="radio"][value="transfer"]').setValue(true);
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Mostrar datos / QR'))!
      .trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Ir a Ajustes')!
      .trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Vaciar ticket'))!
      .trigger('click');
    await flushPromises();
    const clearDialog = wrapper
      .findAll('dialog')
      .find((dialog) => dialog.text().includes('¿Vaciar el '))!;
    expect(clearDialog.text()).toContain('Se liberarán 2 piezas reservadas.');
    await clearDialog
      .findAll('button')
      .find((btn) => btn.text() === 'Vaciar')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).toContain('Ticket vacío');
    expect(wrapper.get('section[aria-label="Ticket activo"]').text()).toContain(
      'Sin artículos agregados',
    );
  });
});
