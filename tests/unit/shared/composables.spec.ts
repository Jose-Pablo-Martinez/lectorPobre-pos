import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import type { IAppLifecycleAdapter, IPreferencesAdapter } from '@/core/ports';
import { resetBodyScrollLock, useBodyScrollLock } from '@/shared/composables/useBodyScrollLock';
import { useFocusTrap } from '@/shared/composables/useFocusTrap';
import { useMasterDetailOverlay } from '@/shared/composables/useMasterDetailOverlay';
import {
  clearOverlayStack,
  closeTopOverlay,
  registerOverlayCloser,
  unregisterOverlayCloser,
} from '@/shared/composables/useModalStack';
import { usePagination } from '@/shared/composables/usePagination';
import { THEME_PREF_KEY, resetThemeState, useTheme } from '@/shared/composables/useTheme';
import { clearToasts, dismissToast, showToast, useToast } from '@/shared/composables/useToast';
import { useTransientFormError } from '@/shared/composables/useTransientFormError';
import { classifyViewport, useViewportLayout } from '@/shared/composables/useViewportLayout';

function createPrefs(initial: Record<string, string> = {}): IPreferencesAdapter {
  const data = new Map(Object.entries(initial));
  return {
    get: (key) => Promise.resolve(data.get(key) ?? null),
    set: (key, value) => {
      data.set(key, value);
      return Promise.resolve();
    },
    remove: (key) => {
      data.delete(key);
      return Promise.resolve();
    },
  };
}

describe('Composables compartidos — tema, foco, toasts y pila modal', () => {
  afterEach(() => {
    resetThemeState();
    clearToasts();
    clearOverlayStack();
    resetBodyScrollLock();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it('useTheme inicia en light, persiste dark/system, sincroniza barra de estado y limpia listener', async () => {
    let mediaHandler: ((event: MediaQueryListEvent) => void) | null = null;
    const removeListener = vi.fn();
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: true,
        addEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => {
          mediaHandler = cb;
        },
        removeEventListener: removeListener,
      }),
    );

    const preferences = createPrefs({ [THEME_PREF_KEY]: 'dark' });
    const appLifecycle: IAppLifecycleAdapter = {
      onBackButton: () => Promise.resolve(() => undefined),
      setStatusBarTheme: vi.fn().mockResolvedValue(undefined),
    };

    const scope = effectScope();
    await scope.run(async () => {
      const { themePreference, resolvedTheme, isDark, initTheme, setTheme, toggleLightDark } =
        useTheme({ preferences, appLifecycle });
      await initTheme();
      expect(themePreference.value).toBe('dark');
      expect(isDark.value).toBe(true);
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(appLifecycle.setStatusBarTheme).toHaveBeenCalledWith('dark');

      await toggleLightDark();
      expect(resolvedTheme.value).toBe('light');
      expect(await preferences.get(THEME_PREF_KEY)).toBe('light');

      await setTheme('system');
      expect(resolvedTheme.value).toBe('dark');
      expect(mediaHandler).not.toBeNull();
      mediaHandler!({ matches: false } as MediaQueryListEvent);
      expect(resolvedTheme.value).toBe('light');
    });
    scope.stop();
    expect(removeListener).toHaveBeenCalledOnce();

    // Respaldo seguro cuando no hay matchMedia ni preferencias inyectadas
    vi.stubGlobal('matchMedia', undefined);
    const bareTheme = useTheme();
    await bareTheme.initTheme();
    await bareTheme.setTheme('system');
    expect(bareTheme.resolvedTheme.value).toBe('light');
  });

  it('useFocusTrap cicla Tab/Shift+Tab, cierra con Escape y restaura foco previo', async () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();

    const container = document.createElement('div');
    container.tabIndex = -1;
    const first = document.createElement('button');
    const last = document.createElement('button');
    container.append(first, last);
    document.body.append(container);

    const containerRef = ref<HTMLElement | null>(container);
    const isOpen = ref(false);
    const onEscape = vi.fn(() => {
      isOpen.value = false;
    });

    const scope = effectScope();
    scope.run(() => {
      useFocusTrap(containerRef, isOpen, onEscape);
    });

    // Ignora teclas cuando el diálogo está cerrado
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onEscape).not.toHaveBeenCalled();

    isOpen.value = true;
    await nextTick();
    await nextTick();
    expect(document.activeElement).toBe(first);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    last.focus();
    const tabForward = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    document.dispatchEvent(tabForward);
    expect(document.activeElement).toBe(first);

    const tabBack = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true });
    document.dispatchEvent(tabBack);
    expect(document.activeElement).toBe(last);

    const esc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    document.dispatchEvent(esc);
    expect(onEscape).toHaveBeenCalledOnce();
    await nextTick();
    expect(document.activeElement).toBe(trigger);

    // Contenedor sin elementos enfocables mantiene el foco en el propio diálogo
    const emptyBox = document.createElement('div');
    emptyBox.tabIndex = -1;
    document.body.append(emptyBox);
    containerRef.value = emptyBox;
    isOpen.value = true;
    await nextTick();
    await nextTick();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
    expect(document.activeElement).toBe(emptyBox);

    scope.stop();
  });

  it('useToast limita cola a 3 elementos, cierra por temporizador y limpia en onScopeDispose', () => {
    vi.useFakeTimers();
    const scope = effectScope();
    scope.run(() => {
      const { toasts } = useToast(true);
      const firstId = showToast('Uno', 'info', 1000);
      showToast('Dos', 'success', 2000);
      showToast('Tres', 'warning', 2000);
      showToast('Cuatro', 'error', 0);
      expect(toasts.value).toHaveLength(3);
      expect(toasts.value.some((item) => item.id === firstId)).toBe(false);

      vi.advanceTimersByTime(2000);
      expect(toasts.value).toHaveLength(1);
      expect(toasts.value[0]?.message).toBe('Cuatro');
      dismissToast(toasts.value[0]!.id);
      expect(toasts.value).toHaveLength(0);
      showToast('Pendiente', 'info', 5000);
    });
    scope.stop();
    expect(useToast().toasts.value).toHaveLength(0);
  });

  it('useModalStack cierra en orden LIFO y tolera pila vacía o desregistro', () => {
    const order: string[] = [];
    const idA = registerOverlayCloser(() => order.push('A'));
    const idB = registerOverlayCloser(() => order.push('B'));
    unregisterOverlayCloser(idA);
    expect(closeTopOverlay()).toBe(true);
    expect(order).toEqual(['B']);
    expect(closeTopOverlay()).toBe(false);
    expect(idB).toBeGreaterThan(idA);
  });

  it('useBodyScrollLock aplica conteo de referencias para modales anidados y libera al desmontar', () => {
    document.body.style.overflow = 'auto';
    document.documentElement.style.overflow = '';

    const outerOpen = ref(false);
    const innerOpen = ref(false);

    const outerScope = effectScope();
    const innerScope = effectScope();
    outerScope.run(() => useBodyScrollLock(outerOpen));
    innerScope.run(() => useBodyScrollLock(innerOpen));

    expect(document.body.style.overflow).toBe('auto');

    outerOpen.value = true;
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.documentElement.style.overflow).toBe('hidden');

    innerOpen.value = true;
    expect(document.body.style.overflow).toBe('hidden');

    // Al cerrar solo la capa interna, el fondo permanece bloqueado hasta cerrar la externa
    innerOpen.value = false;
    expect(document.body.style.overflow).toBe('hidden');

    innerOpen.value = true;
    innerScope.stop();
    expect(document.body.style.overflow).toBe('hidden');

    outerScope.stop();
    expect(document.body.style.overflow).toBe('auto');
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('useViewportLayout clasifica las 4 clases MD3 (vertical/horizontal en celular y tableta) y limpia resize', () => {
    expect(classifyViewport(360, 800)).toBe('phone-portrait');
    expect(classifyViewport(360, 430)).toBe('phone-portrait');
    expect(classifyViewport(205, 457)).toBe('phone-portrait');
    expect(classifyViewport(800, 360)).toBe('phone-landscape');
    expect(classifyViewport(768, 1024)).toBe('tablet-portrait');
    expect(classifyViewport(1024, 768)).toBe('tablet-landscape');
    expect(classifyViewport(1024, 450)).toBe('tablet-landscape');
    expect(classifyViewport(1376, 1032)).toBe('tablet-landscape');

    const originalWidth = window.innerWidth;
    const originalHeight = window.innerHeight;
    const setSize = (width: number, height: number): void => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
      window.dispatchEvent(new Event('resize'));
    };

    try {
      setSize(360, 800);
      const scope = effectScope();
      let api: ReturnType<typeof useViewportLayout>;
      scope.run(() => {
        api = useViewportLayout();
      });
      expect(api!.isPhonePortrait.value).toBe(true);
      expect(api!.usesSplitView.value).toBe(false);

      setSize(800, 360);
      expect(api!.isPhoneLandscape.value).toBe(true);
      expect(api!.isCompactHeight.value).toBe(true);
      expect(api!.hasNavRail.value).toBe(false);

      setSize(768, 1024);
      expect(api!.isTabletPortrait.value).toBe(true);
      expect(api!.hasNavRail.value).toBe(true);
      expect(api!.usesSplitView.value).toBe(false);

      setSize(1024, 768);
      expect(api!.isTabletLandscape.value).toBe(true);
      expect(api!.usesSplitView.value).toBe(true);

      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
      window.dispatchEvent(new Event('orientationchange'));
      expect(api!.isPhonePortrait.value).toBe(true);

      scope.stop();
      setSize(800, 360);
      expect(api!.isPhonePortrait.value).toBe(true);
    } finally {
      setSize(originalWidth, originalHeight);
    }
  });

  it('usePagination pagina, salta a la última página, reinicia y reajusta si la lista se reduce', async () => {
    const items = ref([1, 2, 3, 4, 5, 6, 7]);
    const scope = effectScope();
    await scope.run(async () => {
      const pager = usePagination(() => items.value, 3);
      expect(pager.totalPages.value).toBe(3);
      expect(pager.paginatedItems.value).toEqual([1, 2, 3]);

      pager.goToLastPage();
      expect(pager.currentPage.value).toBe(3);
      expect(pager.paginatedItems.value).toEqual([7]);

      items.value = [1, 2, 3, 4];
      await nextTick();
      expect(pager.totalPages.value).toBe(2);
      expect(pager.currentPage.value).toBe(2);
      expect(pager.paginatedItems.value).toEqual([4]);

      pager.resetPage();
      expect(pager.currentPage.value).toBe(1);

      items.value = [1, 2];
      await nextTick();
      expect(pager.totalPages.value).toBe(1);
      expect(pager.currentPage.value).toBe(1);
    });
    scope.stop();
  });

  it('useTransientFormError muestra error + toast, reinicia timer, limpia y libera al desmontar', () => {
    vi.useFakeTimers();
    const scope = effectScope();
    scope.run(() => {
      const formError = useTransientFormError(2000);
      formError.showFormError('Error 1', new Set(['name']), { name: 'Obligatorio' });
      expect(formError.errorText.value).toBe('Error 1');
      expect(formError.invalidFields.value.has('name')).toBe(true);
      expect(formError.fieldErrors.value.name).toBe('Obligatorio');
      expect(useToast().toasts.value[0]?.message).toBe('Error 1');

      // Un segundo error reinicia el temporizador previo
      vi.advanceTimersByTime(1500);
      formError.showFormError('Error 2');
      expect(formError.errorText.value).toBe('Error 2');
      expect(formError.invalidFields.value.size).toBe(0);
      expect(formError.fieldErrors.value).toEqual({});

      vi.advanceTimersByTime(1999);
      expect(formError.errorText.value).toBe('Error 2');
      vi.advanceTimersByTime(1);
      expect(formError.errorText.value).toBeNull();

      // Deja un timer pendiente para comprobar limpieza en onScopeDispose
      formError.showFormError('Error final');
    });
    scope.stop();
    vi.advanceTimersByTime(5000);
  });

  it('useMasterDetailOverlay coordina Maestro-Detalle móvil, botón Atrás y transición a Split View', async () => {
    const usesSplitView = ref(false);
    const scope = effectScope();
    const controller = scope.run(() => useMasterDetailOverlay(usesSplitView))!;

    expect(controller.showListPane.value).toBe(true);
    expect(controller.showDetailPane.value).toBe(false);

    controller.openMobileDetail();
    await nextTick();
    expect(controller.mobileDetailOpen.value).toBe(true);
    expect(controller.showListPane.value).toBe(false);
    expect(controller.showDetailPane.value).toBe(true);

    // El botón Atrás global cierra el panel móvil y libera la pila
    expect(closeTopOverlay()).toBe(true);
    await nextTick();
    expect(controller.mobileDetailOpen.value).toBe(false);
    expect(controller.showListPane.value).toBe(true);

    // Reabrir y cambiar a Split View cierra el overlay móvil automáticamente
    controller.openMobileDetail();
    await nextTick();
    usesSplitView.value = true;
    await nextTick();
    expect(controller.mobileDetailOpen.value).toBe(false);
    expect(controller.showListPane.value).toBe(true);
    expect(controller.showDetailPane.value).toBe(true);
    expect(closeTopOverlay()).toBe(false);

    // En Split View no marca el overlay móvil como abierto
    controller.openMobileDetail();
    expect(controller.mobileDetailOpen.value).toBe(false);

    // En móvil deja un overlay registrado para validar limpieza en onScopeDispose
    usesSplitView.value = false;
    await nextTick();
    controller.openMobileDetail();
    await nextTick();
    scope.stop();
    expect(closeTopOverlay()).toBe(false);
  });
});
