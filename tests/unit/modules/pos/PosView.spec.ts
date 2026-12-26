/**
 * @file PosView.spec.ts
 * @description Pruebas reales `UT-UI-02` de `PosView.vue` en celular vertical (`360×800`),
 * celular horizontal (`800×360`) y tableta vertical (`768×1024`) sobre SQLite 3FN + Pinia real.
 * @satisfies RF-06..RF-12, RNF-09, RC-01, RC-02, RC-03
 */
import { flushPromises, type mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearOverlayStack } from '@/shared/composables/useModalStack';
import { clearToasts, useToast } from '@/shared/composables/useToast';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';
import {
  confirmModalAction,
  mountPosView,
  setViewport,
} from '../../../factories/posViewTestHelpers';

describe('PosView — flujos móviles y responsividad vertical/horizontal [UT-UI-02]', () => {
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

    // Verificar que ningún botón de ActiveTicketPane reciba disabled al sumar (evita destello blanco)
    const increaseBtn = wrapper.get('button[aria-label="Aumentar pin zorro"]');
    await increaseBtn.trigger('click');
    expect(wrapper.get('button[aria-label="Nuevo ticket"]').attributes('disabled')).toBeUndefined();
    expect(ticketPane.get('button[aria-label="Eliminar Pin Zorro"]').attributes('disabled')).toBeUndefined();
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
    expect(wrapper.text()).toContain('Cobrar $110.00');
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

  it('pagina el catálogo de PosView en 8 productos por página en 360×800 y vuelve a página 1 al buscar', async () => {
    const categories = await ctx.services.repos.products.listCategories();
    const catId = categories[0]!.id;
    for (let i = 1; i <= 8; i += 1) {
      await ctx.services.repos.products.createProduct({
        name: `Sticker Extra ${String(i).padStart(2, '0')}`,
        categoryId: catId,
        stock: 5,
        priceCents: 2000,
        sku: `STK-EXT-${i}`,
      });
    }

    setViewport(360, 800);
    const wrapper = await mountPosView();
    wrappers.push(wrapper);
    await flushPromises();

    // 3 productos base + 8 extras = 11 => página 1 muestra 8 (Mostrando 1–8 de 11)
    expect(wrapper.text()).toContain('Mostrando 1–8 de 11');
    expect(wrapper.text()).toContain('Página 1 de 2');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Siguiente'))!
      .trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Mostrando 9–11 de 11');
    expect(wrapper.text()).toContain('Página 2 de 2');

    await wrapper.get('input[type="search"]').setValue('Extra 01');
    await flushPromises();
    expect(wrapper.text()).toContain('Sticker Extra 01');
    expect(wrapper.find('nav[aria-label="Paginación"]').exists()).toBe(false);
  });
});
