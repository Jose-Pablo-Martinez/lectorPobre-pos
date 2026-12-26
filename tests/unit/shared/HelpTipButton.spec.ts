/**
 * @file HelpTipButton.spec.ts
 * @description Pruebas unitarias de `HelpTipButton.vue`: popover en hover exclusivo con puntero
 * `mouse` (ignorado en `touch`), apertura/cierre de diálogo por clic, `CloseButton` y tecla `Escape`.
 * @satisfies RC-01, RC-02, RC-03
 */
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import { clearOverlayStack } from '@/shared/composables/useModalStack';

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
  clearOverlayStack();
});

describe('HelpTipButton.vue — hover mouse en PC y diálogo táctil accesible', () => {
  it('muestra popover únicamente con pointerType mouse y lo oculta al salir', async () => {
    const wrapper = mount(HelpTipButton, {
      props: {
        title: 'Ayuda CSV',
        description: 'Explicación breve para el operador.',
        details: ['Detalle uno', 'Detalle dos'],
      },
      attachTo: document.body,
    });

    const btn = wrapper.get('button');
    // Evento táctil NO abre tooltip hover
    const touchEnter = new Event('pointerenter');
    Object.defineProperty(touchEnter, 'pointerType', { value: 'touch' });
    btn.element.dispatchEvent(touchEnter);
    await wrapper.vm.$nextTick();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();

    // Evento mouse SÍ abre tooltip hover
    const mouseEnter = new Event('pointerenter');
    Object.defineProperty(mouseEnter, 'pointerType', { value: 'mouse' });
    btn.element.dispatchEvent(mouseEnter);
    await wrapper.vm.$nextTick();
    const tooltip = document.body.querySelector('[role="tooltip"]');
    expect(tooltip).not.toBeNull();
    expect(tooltip?.textContent).toContain('Explicación breve para el operador.');
    expect(tooltip?.textContent).toContain('Detalle uno');

    // touch leave se ignora; mouse leave cierra tooltip
    const touchLeave = new Event('pointerleave');
    Object.defineProperty(touchLeave, 'pointerType', { value: 'touch' });
    btn.element.dispatchEvent(touchLeave);
    await wrapper.vm.$nextTick();
    expect(document.body.querySelector('[role="tooltip"]')).not.toBeNull();

    const mouseLeave = new Event('pointerleave');
    Object.defineProperty(mouseLeave, 'pointerType', { value: 'mouse' });
    btn.element.dispatchEvent(mouseLeave);
    await wrapper.vm.$nextTick();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();

    wrapper.unmount();
  });

  it('abre diálogo modal al hacer clic y cierra con CloseButton o Escape', async () => {
    const wrapper = mount(HelpTipButton, {
      props: {
        title: 'Respaldo .db',
        description: 'Archivo SQLite 3 estándar.',
        details: ['Abrir en DB Browser for SQLite.'],
      },
      attachTo: document.body,
    });

    await wrapper.get('button').trigger('click');
    await flushPromises();
    const dialog = document.body.querySelector('dialog');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('Archivo SQLite 3 estándar.');
    expect(dialog?.textContent).toContain('DB Browser for SQLite.');

    // Cerrar con Escape (BottomSheet escucha keydown en document vía useFocusTrap)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flushPromises();
    expect(document.body.querySelector('dialog')).toBeNull();

    // Reabrir y cerrar con CloseButton
    await wrapper.get('button').trigger('click');
    await flushPromises();
    const closeBtn = document.body.querySelector<HTMLButtonElement>('button[aria-label="Cerrar ayuda"]');
    expect(closeBtn).not.toBeNull();
    closeBtn?.click();
    await flushPromises();
    expect(document.body.querySelector('dialog')).toBeNull();

    wrapper.unmount();
  });

  it('se resalta durante 1 segundo al aparecer y luego vuelve a estado reposo', async () => {
    vi.useFakeTimers();
    const wrapper = mount(HelpTipButton, {
      props: {
        title: 'Ayuda destacada',
        description: 'Se resalta al aparecer por primera vez.',
      },
      attachTo: document.body,
    });

    const btn = wrapper.get('button');
    expect(btn.attributes('data-help-highlight')).toBe('true');

    vi.advanceTimersByTime(1000);
    await wrapper.vm.$nextTick();
    expect(btn.attributes('data-help-highlight')).toBeUndefined();

    // Verifica diseño Azul Maya tonal, objetivo táctil 48×48 px y foco accesible
    expect(btn.classes()).toContain('h-6');
    expect(btn.classes()).toContain('w-6');
    expect(btn.classes()).toContain('text-brand-primary');
    expect(btn.classes()).not.toContain('bg-brand-cta');
    expect(btn.classes()).not.toContain('focus-visible:outline-none');

    wrapper.unmount();
  });

  it('cierra el popover hover al hacer scroll o redimensionar la ventana', async () => {
    const wrapper = mount(HelpTipButton, {
      props: {
        title: 'Ayuda contextual',
        description: 'Se cierra al desplazarse para no quedar flotando.',
      },
      attachTo: document.body,
    });

    const btn = wrapper.get('button');
    const openHover = async () => {
      const mouseEnter = new Event('pointerenter');
      Object.defineProperty(mouseEnter, 'pointerType', { value: 'mouse' });
      btn.element.dispatchEvent(mouseEnter);
      await wrapper.vm.$nextTick();
    };

    await openHover();
    expect(document.body.querySelector('[role="tooltip"]')).not.toBeNull();
    window.dispatchEvent(new Event('scroll'));
    await wrapper.vm.$nextTick();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();

    await openHover();
    expect(document.body.querySelector('[role="tooltip"]')).not.toBeNull();
    window.dispatchEvent(new Event('resize'));
    await wrapper.vm.$nextTick();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();

    wrapper.unmount();
  });
});
