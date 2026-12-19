/**
 * @file useViewportLayout.ts
 * @description Clasificador adaptativo por ancho Y alto (*Material Design 3 Window Size Classes*)
 * para evitar desbordamientos en celulares en modo horizontal (`height <= 500 px`) sin bloquear
 * la orientación (`WCAG 2.2 AA 1.3.4`).
 * @satisfies RC-01, RC-02
 */
import { computed, getCurrentScope, onScopeDispose, ref } from 'vue';

/** Ancho mínimo para activar el Navigation Rail de tableta XPPen / escritorio. */
export const TABLET_MIN_WIDTH_PX = 768;

/** Alto máximo considerado *Compact Height* (smartphone en orientación horizontal). */
export const COMPACT_MAX_HEIGHT_PX = 500;

/** Clases estructurales de navegación soportadas por el shell adaptativo. */
export type ViewportLayoutClass = 'phone-portrait' | 'compact-height' | 'tablet-desktop';

/**
 * Clasifica un viewport combinando ancho y alto para distinguir celular vertical,
 * celular horizontal (*compact height*) y tableta/escritorio.
 *
 * @param width - Ancho interior actual del viewport en píxeles.
 * @param height - Alto interior actual del viewport en píxeles.
 * @returns Clase de layout MD3 correspondiente.
 * @satisfies RC-01, RC-02
 */
export function classifyViewport(width: number, height: number): ViewportLayoutClass {
  if (height <= COMPACT_MAX_HEIGHT_PX) {
    return 'compact-height';
  }
  if (width >= TABLET_MIN_WIDTH_PX) {
    return 'tablet-desktop';
  }
  return 'phone-portrait';
}

function readCurrentViewportClass(): ViewportLayoutClass {
  if (globalThis.window === undefined) {
    return 'phone-portrait';
  }
  return classifyViewport(globalThis.window.innerWidth, globalThis.window.innerHeight);
}

/**
 * Observa el tamaño real de la ventana y actualiza la clase de layout al rotar o redimensionar,
 * limpiando el listener `resize` en `onScopeDispose`.
 *
 * @returns Estado reactivo con `layoutClass` y banderas booleanas de conveniencia.
 * @satisfies RC-01, RC-02
 */
export function useViewportLayout() {
  const layoutClass = ref<ViewportLayoutClass>(readCurrentViewportClass());

  const update = (): void => {
    layoutClass.value = readCurrentViewportClass();
  };

  if (globalThis.window !== undefined) {
    globalThis.window.addEventListener('resize', update);
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      if (globalThis.window !== undefined) {
        globalThis.window.removeEventListener('resize', update);
      }
    });
  }

  const isPhonePortrait = computed(() => layoutClass.value === 'phone-portrait');
  const isCompactHeight = computed(() => layoutClass.value === 'compact-height');
  const isTabletDesktop = computed(() => layoutClass.value === 'tablet-desktop');

  return {
    layoutClass,
    isPhonePortrait,
    isCompactHeight,
    isTabletDesktop,
  };
}
