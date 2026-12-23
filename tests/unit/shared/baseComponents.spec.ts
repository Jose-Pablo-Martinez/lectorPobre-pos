import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import CachedThumbnail from '@/shared/components/CachedThumbnail.vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import CloseButton from '@/shared/components/CloseButton.vue';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import DemoBanner from '@/shared/components/DemoBanner.vue';
import HoldConfirmButton from '@/shared/components/HoldConfirmButton.vue';
import PaginationBar from '@/shared/components/PaginationBar.vue';
import QuantityStepper from '@/shared/components/QuantityStepper.vue';
import StockBadge from '@/shared/components/StockBadge.vue';
import ToastRegion from '@/shared/components/ToastRegion.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { resetBodyScrollLock } from '@/shared/composables/useBodyScrollLock';
import { clearOverlayStack, closeTopOverlay } from '@/shared/composables/useModalStack';
import { clearToasts, showToast } from '@/shared/composables/useToast';

describe('Componentes base táctiles accesibles (`src/shared/components/`)', () => {
  const wrappers: Array<ReturnType<typeof mount>> = [];

  const track = <T extends ReturnType<typeof mount>>(wrapper: T): T => {
    wrappers.push(wrapper);
    return wrapper;
  };

  afterEach(() => {
    while (wrappers.length > 0) {
      wrappers.pop()?.unmount();
    }
    clearToasts();
    clearOverlayStack();
    resetBodyScrollLock();
    vi.restoreAllMocks();
  });

  it('renderiza DemoBanner literal con icono Lucide y contraste alto [UT-UI-03]', () => {
    const wrapper = track(mount(DemoBanner));
    expect(wrapper.text()).toBe('MODO DEMO — Datos ficticios');
    expect(wrapper.get('output').classes()).toContain('bg-demo-bg');
  });

  it('TouchButton y StockBadge respetan variantes, altura >= 48/56 px y codificación multimodal', () => {
    const cta = track(
      mount(TouchButton, {
        props: { variant: 'cta', fullWidth: true },
        slots: { default: 'Cobrar $120.00' },
      }),
    );
    expect(cta.get('button').classes()).toContain('min-h-cta');
    expect(cta.get('button').classes()).toContain('w-full');
    expect(cta.get('button').classes()).toContain('border-2');
    expect(cta.get('button').classes()).toContain('rounded-lg');
    expect(cta.get('button').classes()).toContain('disabled:shadow-none');

    const primary = track(
      mount(TouchButton, {
        props: { variant: 'primary' },
        slots: { default: 'Crear ticket' },
      }),
    );
    expect(primary.get('button').classes()).toContain('bg-brand-primary');
    expect(primary.get('button').classes()).toContain('shadow-hard-sm');
    expect(primary.get('button').classes()).toContain('border-[1.5px]');

    const dangerSolid = track(
      mount(TouchButton, {
        props: { variant: 'danger' },
        slots: { default: 'Eliminar' },
      }),
    );
    expect(dangerSolid.get('button').classes()).toContain('bg-status-danger-bg');
    expect(dangerSolid.get('button').classes()).toContain('shadow-hard-sm');
    expect(dangerSolid.get('button').classes()).toContain('rounded-lg');

    const dangerSubtle = track(
      mount(TouchButton, {
        props: { variant: 'danger-subtle' },
        slots: { default: 'Vaciar ticket' },
      }),
    );
    expect(dangerSubtle.get('button').classes()).toContain('bg-status-danger/10');
    expect(dangerSubtle.get('button').classes()).toContain('border-status-danger');
    expect(dangerSubtle.get('button').classes()).toContain('shadow-hard-danger');
    expect(dangerSubtle.get('button').classes()).toContain('text-status-danger');

    const iconOnly = track(
      mount(TouchButton, {
        props: { variant: 'danger-subtle', iconOnly: true },
        slots: { default: '×' },
      }),
    );
    expect(iconOnly.get('button').classes()).toContain('px-0');
    expect(iconOnly.get('button').classes()).toContain('min-w-touch');

    const loading = track(
      mount(TouchButton, { props: { loading: true }, slots: { default: 'Guardando' } }),
    );
    expect(loading.get('button').attributes('disabled')).toBeDefined();
    expect(loading.get('button').attributes('aria-busy')).toBe('true');

    const availableBadge = track(mount(StockBadge, { props: { status: 'available', quantity: 10 } }));
    expect(availableBadge.text()).toBe('10 disponibles');
    expect(availableBadge.find('svg').exists()).toBe(false);
    expect(availableBadge.get('span').classes()).toContain('text-sm');

    const lowBadge = track(mount(StockBadge, { props: { status: 'low_stock', quantity: 2 } }));
    expect(lowBadge.text()).toBe('2 disponibles');
    expect(lowBadge.find('svg').exists()).toBe(false);

    const singleLowBadge = track(mount(StockBadge, { props: { status: 'low_stock', quantity: 1 } }));
    expect(singleLowBadge.text()).toBe('1 disponible');

    const fallbackLowBadge = track(mount(StockBadge, { props: { status: 'low_stock' } }));
    expect(fallbackLowBadge.text()).toBe('Pocas piezas');

    expect(
      track(
        mount(StockBadge, { props: { status: 'low_stock', quantity: 2, compact: true } }),
      ).text(),
    ).toBe('2');

    const soldOutBadge = track(mount(StockBadge, { props: { status: 'out_of_stock' } }));
    expect(soldOutBadge.text()).toContain('Agotado');
    expect(soldOutBadge.find('svg').exists()).toBe(false);
  });

  it('QuantityStepper actualiza v-model respetando límites min/max y disabled', async () => {
    const wrapper = track(
      mount(QuantityStepper, {
        props: {
          modelValue: 2,
          min: 1,
          max: 3,
          label: 'Piezas',
          'onUpdate:modelValue': (val: number) => {
            void wrapper.setProps({ modelValue: val });
          },
        },
      }),
    );

    const buttons = wrapper.findAll('button');
    await buttons[1]!.trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([3]);
    expect(buttons[1]!.attributes('disabled')).toBeDefined();

    await buttons[0]!.trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[1]).toEqual([2]);

    await wrapper.setProps({ modelValue: 1 });
    expect(buttons[0]!.attributes('disabled')).toBeDefined();
    await wrapper.setProps({ disabled: true, modelValue: 2 });
    await buttons[0]!.trigger('click');
    await buttons[1]!.trigger('click');
    expect(wrapper.emitted('update:modelValue')).toHaveLength(2);
  });

  it('CachedThumbnail usa fallback ante error y revoca URL blob al cambiar o desmontar', async () => {
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const wrapper = track(
      mount(CachedThumbnail, {
        props: { src: 'blob:http://localhost/test-1', alt: 'Llavero gato', revokeOnUnmount: true },
      }),
    );
    expect(wrapper.find('img').attributes('decoding')).toBe('async');
    expect(wrapper.find('img').attributes('loading')).toBeUndefined();
    await wrapper.setProps({ src: 'blob:http://localhost/test-2' });
    expect(revokeSpy).toHaveBeenCalledWith('blob:http://localhost/test-1');
    await wrapper.get('img').trigger('error');
    expect(wrapper.find('img').exists()).toBe(false);
    wrapper.unmount();
    expect(revokeSpy).toHaveBeenCalledWith('blob:http://localhost/test-2');

    const empty = track(
      mount(CachedThumbnail, { props: { src: '   ', alt: 'Sin foto', size: 'lg' } }),
    );
    expect(empty.find('img').exists()).toBe(false);
  });

  it('BottomSheet, ConfirmModal y ToastRegion gestionan diálogo, doble confirmación y pila Atrás', async () => {
    const sheet = track(
      mount(BottomSheet, {
        props: { open: true, title: 'Detalle', description: 'Resumen' },
        slots: { default: '<p>Cuerpo</p>' },
      }),
    );
    expect(sheet.get('dialog').attributes('aria-modal')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(closeTopOverlay()).toBe(true);
    expect(sheet.emitted('close')).toHaveLength(1);
    await sheet.setProps({ open: false });
    expect(document.body.style.overflow).toBe('');

    const modal = track(
      mount(ConfirmModal, {
        props: {
          open: true,
          title: 'Purgar sesiones',
          message: 'Esta acción elimina sesiones antiguas.',
          confirmLabel: 'Purgar',
          requireDoubleConfirm: true,
        },
      }),
    );
    const buttons = modal.findAll('button');
    const confirmBtn = buttons.find((btn) => btn.text() === 'Purgar')!;
    const cancelBtn = buttons.find((btn) => btn.text() === 'Cancelar')!;
    expect(confirmBtn.attributes('disabled')).toBeDefined();
    await modal.get('input[type="checkbox"]').setValue(true);
    expect(confirmBtn.attributes('disabled')).toBeUndefined();
    await confirmBtn.trigger('click');
    expect(modal.emitted('confirm')).toHaveLength(1);
    await cancelBtn.trigger('click');
    expect(modal.emitted('cancel')).toHaveLength(1);
    await modal.setProps({ open: false });
    await modal.setProps({ open: true });
    expect((modal.get('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(false);

    showToast('Venta confirmada', 'success', 0);
    const region = track(mount(ToastRegion));
    expect(region.text()).toContain('Venta confirmada');
    expect(region.get('output[aria-label="Notificaciones"]').classes()).toContain('z-[60]');
    expect(region.find('span.truncate').exists()).toBe(false);
    expect(region.get('div.pointer-events-auto').classes()).toContain('bg-toast-ok');
    expect(region.get('div.pointer-events-auto').classes()).toContain('border-status-ok');
    await region.get('button[aria-label="Cerrar notificación"]').trigger('click');
    expect(region.find('output[aria-label="Notificaciones"]').exists()).toBe(false);

    showToast('Error al guardar', 'error', 0);
    await region.vm.$nextTick();
    expect(region.get('div.pointer-events-auto').classes()).toContain('bg-toast-danger');
    expect(region.get('div.pointer-events-auto').classes()).toContain('border-status-danger');
    await region.get('button[aria-label="Cerrar notificación"]').trigger('click');

    const closeBtn = track(mount(CloseButton, { props: { label: 'Cerrar hoja', variant: 'bordered' } }));
    await closeBtn.get('button[aria-label="Cerrar hoja"]').trigger('click');
    expect(closeBtn.emitted('click')).toHaveLength(1);

    const compactConfirm = track(
      mount(ConfirmModal, {
        props: {
          open: true,
          title: '¿Eliminar el ticket "Mesa 2"?',
          confirmLabel: 'Eliminar',
        },
      }),
    );
    expect(compactConfirm.find('p').exists()).toBe(false);
    await compactConfirm
      .findAll('button')
      .find((btn) => btn.text() === 'Eliminar')!
      .trigger('click');
    expect(compactConfirm.emitted('confirm')).toHaveLength(1);
    await compactConfirm
      .findAll('button')
      .find((btn) => btn.text() === 'Cancelar')!
      .trigger('click');
    expect(compactConfirm.emitted('cancel')).toHaveLength(1);
  });

  it('BottomSheet soporta manija arrastrable en vertical y Side Sheet en celular horizontal', async () => {
    const originalWidth = window.innerWidth;
    const originalHeight = window.innerHeight;
    const setSize = (width: number, height: number): void => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
      window.dispatchEvent(new Event('resize'));
    };

    try {
      setSize(360, 800);
      const bottom = track(
        mount(BottomSheet, {
          props: { open: true, title: 'Hoja móvil' },
          slots: { default: '<p>Contenido</p>' },
        }),
      );
      const handle = bottom.get('[data-testid="sheet-drag-handle"]');
      await handle.trigger('pointerdown', { clientY: 100 });
      await handle.trigger('pointermove', { clientY: 130 });
      await handle.trigger('pointerup');
      expect(bottom.emitted('close')).toBeUndefined();

      await handle.trigger('pointerdown', { clientY: 100 });
      await handle.trigger('pointermove', { clientY: 220 });
      await handle.trigger('pointerup');
      expect(bottom.emitted('close')).toHaveLength(1);

      setSize(800, 360);
      await bottom.vm.$nextTick();
      expect(bottom.find('[data-testid="sheet-drag-handle"]').exists()).toBe(false);
      expect(bottom.get('dialog').classes()).toContain('h-dvh');

      // placement="form" se centra en tableta vertical (evita espacio blanco muerto)
      const formSheet = track(
        mount(BottomSheet, {
          props: { open: true, title: 'Formulario', placement: 'form' },
          slots: { default: '<p>Campos</p>' },
        }),
      );
      expect(formSheet.get('dialog').classes()).toContain('h-dvh');
      setSize(768, 1024);
      await formSheet.vm.$nextTick();
      expect(formSheet.get('dialog').classes()).not.toContain('h-dvh');
      expect(formSheet.get('dialog').classes()).toContain('rounded-2xl');

      setSize(360, 800);
      await formSheet.vm.$nextTick();
      expect(formSheet.find('[data-testid="sheet-drag-handle"]').exists()).toBe(true);

      const alertDialog = track(
        mount(ConfirmModal, {
          props: {
            open: true,
            title: '¿Eliminar el Ticket #9?',
            confirmLabel: 'Eliminar',
          },
        }),
      );
      expect(alertDialog.get('div.fixed.inset-0').classes()).toContain('z-50');
      expect(alertDialog.get('dialog').classes()).toContain('max-w-sm');
      expect(alertDialog.get('dialog').classes()).not.toContain('h-dvh');
      expect(alertDialog.find('[data-testid="sheet-drag-handle"]').exists()).toBe(false);
    } finally {
      setSize(originalWidth, originalHeight);
    }
  });

  it('HoldConfirmButton exige mantener 2 s, progresa de amarillo a verde y cancela al soltar antes', async () => {
    vi.useFakeTimers();
    try {
      const wrapper = track(
        mount(HoldConfirmButton, {
          props: { fullWidth: true },
          slots: { default: 'Confirmar venta' },
        }),
      );
      const btn = wrapper.get('button');
      const bar = () => wrapper.get('[data-testid="hold-progress-bar"]');

      // Clic secundario del mouse se ignora
      await btn.trigger('pointerdown', { pointerType: 'mouse', button: 2 });
      vi.advanceTimersByTime(2000);
      expect(wrapper.emitted('confirm')).toBeUndefined();

      // Toque corto (500 ms) y soltar cancela sin emitir
      await btn.trigger('pointerdown', { pointerType: 'touch', button: 0 });
      vi.advanceTimersByTime(500);
      await wrapper.vm.$nextTick();
      expect(bar().classes()).toContain('bg-demo-bg');
      await btn.trigger('pointerup');
      await wrapper.vm.$nextTick();
      expect(wrapper.emitted('confirm')).toBeUndefined();
      expect(bar().attributes('style')).toContain('width: 0%');

      // Mantener 2 s completos: pasa de amarillo (<50 %) a verde (>=50 %) y confirma 1 vez
      await btn.trigger('pointerdown', { pointerType: 'touch', button: 0 });
      vi.advanceTimersByTime(1200);
      await wrapper.vm.$nextTick();
      expect(bar().classes()).toContain('bg-[#22c55e]');
      expect(wrapper.text()).toContain('60%');
      expect(wrapper.text()).not.toContain('Manteniendo');
      vi.advanceTimersByTime(800);
      await wrapper.vm.$nextTick();
      expect(wrapper.emitted('confirm')).toHaveLength(1);
      expect(bar().classes()).toContain('bg-status-ok');
      expect(wrapper.text()).toContain('Confirmando...');

      // Al pasar loading true -> false permite volver a usar el botón
      await wrapper.setProps({ loading: true });
      await wrapper.setProps({ loading: false });
      expect(wrapper.text()).toContain('Mantener 2s');

      // Soporte teclado: Space sostenido 2 s confirma; soltar antes cancela
      await btn.trigger('keydown', { key: 'a' });
      await btn.trigger('keydown', { key: ' ', repeat: false });
      vi.advanceTimersByTime(400);
      await btn.trigger('keyup', { key: ' ' });
      expect(wrapper.emitted('confirm')).toHaveLength(1);

      await btn.trigger('keydown', { key: 'Enter', repeat: false });
      vi.advanceTimersByTime(2000);
      await wrapper.vm.$nextTick();
      expect(wrapper.emitted('confirm')).toHaveLength(2);

      // disabled ignora pulsación y limpia progreso activo
      await wrapper.setProps({ disabled: true, loading: false });
      await btn.trigger('pointerdown', { pointerType: 'touch', button: 0 });
      vi.advanceTimersByTime(2000);
      expect(wrapper.emitted('confirm')).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('HoldConfirmButton en variante danger usa rojo progresivo y confirmingText personalizado', async () => {
    vi.useFakeTimers();
    try {
      const wrapper = track(
        mount(HoldConfirmButton, {
          props: { variant: 'danger', confirmingText: 'Eliminando...' },
          slots: { default: 'Eliminar producto' },
        }),
      );
      const btn = wrapper.get('button');
      expect(btn.classes()).toContain('bg-status-danger');
      await btn.trigger('pointerdown', { pointerType: 'touch', button: 0 });
      vi.advanceTimersByTime(1200);
      await wrapper.vm.$nextTick();
      expect(wrapper.get('[data-testid="hold-progress-bar"]').classes()).toContain(
        'bg-status-danger',
      );
      vi.advanceTimersByTime(800);
      await wrapper.vm.$nextTick();
      expect(wrapper.emitted('confirm')).toHaveLength(1);
      expect(wrapper.text()).toContain('Eliminando...');
    } finally {
      vi.useRealTimers();
    }
  });

  it('CharCounter aplica progresión gris (<80 %), ámbar (>=80 %) y rojo (100 %)', async () => {
    const wrapper = track(mount(CharCounter, { props: { current: 5, max: 10 } }));
    expect(wrapper.text()).toBe('5 / 10');
    expect(wrapper.classes()).toContain('text-ink-muted');

    await wrapper.setProps({ current: 8 });
    expect(wrapper.classes()).toContain('text-status-warn');

    await wrapper.setProps({ current: 10 });
    expect(wrapper.classes()).toContain('text-status-danger');
  });

  it('PaginationBar se oculta con 1 página y navega entre páginas válidas', async () => {
    const single = track(mount(PaginationBar, { props: { currentPage: 1, totalPages: 1 } }));
    expect(single.find('nav').exists()).toBe(false);

    const multi = track(mount(PaginationBar, { props: { currentPage: 1, totalPages: 3 } }));
    const buttons = multi.findAll('button');
    expect(buttons[0]!.attributes('disabled')).toBeDefined();
    expect(buttons[1]!.attributes('disabled')).toBeUndefined();

    await buttons[1]!.trigger('click');
    expect(multi.emitted('update:currentPage')?.[0]).toEqual([2]);

    await multi.setProps({ currentPage: 2 });
    await multi.findAll('button')[0]!.trigger('click');
    expect(multi.emitted('update:currentPage')?.[1]).toEqual([1]);

    // Ignora navegación fuera de rango o hacia la misma página
    (multi.vm as unknown as { goToPage: (p: number) => void }).goToPage?.(2);
    expect(multi.emitted('update:currentPage')).toHaveLength(2);
  });
});
