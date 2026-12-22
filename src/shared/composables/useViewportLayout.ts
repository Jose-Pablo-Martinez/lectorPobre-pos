/**
 * @file useViewportLayout.ts
 * @description Clasificador adaptativo por ancho Y alto (*Material Design 3 Window Size Classes*)
 * con 4 clases reales para celulares y tabletas en orientación vertical y horizontal sin bloquear
 * la rotación (`WCAG 2.2 AA 1.3.4`).
 * @satisfies RC-01, RC-02
 */
import { computed, getCurrentScope, onScopeDispose, ref } from 'vue';

/** Ancho mínimo para activar el Navigation Rail lateral en tabletas (`tablet-portrait`). */
export const TABLET_MIN_WIDTH_PX = 768;

/** Ancho mínimo para activar *Split View* cómodo en tableta horizontal / escritorio. */
export const TABLET_LANDSCAPE_MIN_WIDTH_PX = 1024;

/** Alto máximo considerado *Compact Height* (smartphone en orientación horizontal). */
export const COMPACT_MAX_HEIGHT_PX = 500;

/** Clases estructurales de navegación y layout soportadas por el POS. */
export type ViewportLayoutClass =
  | 'phone-portrait'
  | 'phone-landscape'
  | 'tablet-portrait'
  | 'tablet-landscape';

/**
 * Clasifica un viewport combinando ancho y alto para distinguir celular vertical,
 * celular horizontal, tableta vertical y tableta horizontal/escritorio.
 *
 * @param width - Ancho interior actual del viewport en píxeles.
 * @param height - Alto interior actual del viewport en píxeles.
 * @returns Clase de layout MD3 correspondiente.
 * @satisfies RC-01, RC-02
 */
export function classifyViewport(width: number, height: number): ViewportLayoutClass {
  // Exigir orientación horizontal (width > height) y ancho menor a tableta evita que el teclado
  // virtual en vertical o el zoom de accesibilidad oculten la barra inferior o el riel lateral.
  if (
    height <= COMPACT_MAX_HEIGHT_PX &&
    width > height &&
    width < TABLET_LANDSCAPE_MIN_WIDTH_PX
  ) {
    return 'phone-landscape';
  }
  if (width >= TABLET_LANDSCAPE_MIN_WIDTH_PX) {
    return 'tablet-landscape';
  }
  if (width >= TABLET_MIN_WIDTH_PX) {
    return 'tablet-portrait';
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
    globalThis.window.addEventListener('orientationchange', update);
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      if (globalThis.window !== undefined) {
        globalThis.window.removeEventListener('resize', update);
        globalThis.window.removeEventListener('orientationchange', update);
      }
    });
  }

  const isPhonePortrait = computed(() => layoutClass.value === 'phone-portrait');
  const isPhoneLandscape = computed(() => layoutClass.value === 'phone-landscape');
  const isTabletPortrait = computed(() => layoutClass.value === 'tablet-portrait');
  const isTabletLandscape = computed(() => layoutClass.value === 'tablet-landscape');
  const hasNavRail = computed(() => isTabletPortrait.value || isTabletLandscape.value);

  return {
    layoutClass,
    isPhonePortrait,
    isPhoneLandscape,
    /** Alias de conveniencia para celular en altura compacta (`<= 500 px`). */
    isCompactHeight: isPhoneLandscape,
    isTabletPortrait,
    isTabletLandscape,
    hasNavRail,
    /** Alias mantenido para compatibilidad de componentes del shell con riel lateral. */
    isTabletDesktop: hasNavRail,
    /** *Split View* permanente únicamente cuando hay ancho horizontal cómodo (`>= 1024 px`). */
    usesSplitView: isTabletLandscape,
  };
}
