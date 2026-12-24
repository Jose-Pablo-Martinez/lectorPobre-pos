/**
 * @file useMasterDetailOverlay.ts
 * @description Composable compartido para vistas adaptativas MD3 **Maestro ↔ Detalle** en
 * móvil/tableta vertical con soporte al botón físico Atrás de Android (`useModalStack`) y
 * sincronización automática al cambiar hacia *Split View* (`>= 1024 px`).
 * @satisfies RC-01, RNF-10
 */
import { type ComputedRef, type Ref, computed, onScopeDispose, ref, watch } from 'vue';
import { registerOverlayCloser, unregisterOverlayCloser } from './useModalStack';

/** Estado y controles compartidos del panel Maestro ↔ Detalle. */
export interface MasterDetailOverlayController {
  readonly mobileDetailOpen: Ref<boolean>;
  readonly showListPane: ComputedRef<boolean>;
  readonly showDetailPane: ComputedRef<boolean>;
  readonly openMobileDetail: () => void;
  readonly closeMobileDetail: () => void;
}

/**
 * Coordina la visibilidad de lista/detalle según `usesSplitView` y registra el cierre del
 * panel móvil en la pila global de overlays para respetar el botón Atrás de Android.
 *
 * @param usesSplitView - Bandera reactiva que indica si el viewport activo usa *Split View*.
 * @returns Estado reactivo y acciones `openMobileDetail` / `closeMobileDetail`.
 * @satisfies RC-01
 */
export function useMasterDetailOverlay(
  usesSplitView: Readonly<Ref<boolean>>,
): MasterDetailOverlayController {
  const mobileDetailOpen = ref(false);
  let detailOverlayId: number | null = null;

  const showListPane = computed(() => usesSplitView.value || !mobileDetailOpen.value);
  const showDetailPane = computed(() => usesSplitView.value || mobileDetailOpen.value);

  function releaseDetailOverlay(): void {
    if (detailOverlayId !== null) {
      unregisterOverlayCloser(detailOverlayId);
      detailOverlayId = null;
    }
  }

  function openMobileDetail(): void {
    if (!usesSplitView.value) {
      mobileDetailOpen.value = true;
    }
  }

  function closeMobileDetail(): void {
    mobileDetailOpen.value = false;
    releaseDetailOverlay();
  }

  watch([mobileDetailOpen, usesSplitView], ([isOpen, isSplit]) => {
    if (isSplit && isOpen) {
      closeMobileDetail();
      return;
    }
    if (isOpen && !isSplit && detailOverlayId === null) {
      detailOverlayId = registerOverlayCloser(closeMobileDetail);
      return;
    }
    if (!isOpen) {
      releaseDetailOverlay();
    }
  });

  onScopeDispose(releaseDetailOverlay);

  return {
    mobileDetailOpen,
    showListPane,
    showDetailPane,
    openMobileDetail,
    closeMobileDetail,
  };
}
