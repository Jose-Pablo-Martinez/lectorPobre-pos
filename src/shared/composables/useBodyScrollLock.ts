/**
 * @file useBodyScrollLock.ts
 * @description Bloqueo de scroll de fondo (`html`/`body`) con conteo de referencias para
 * soportar modales y viñetas anidadas (ej. `TouchSelect` o `DateRangePicker` dentro de un
 * `BottomSheet`) sin liberar el bloqueo prematuramente al cerrar la capa interna.
 * @satisfies RC-01, RC-02
 */
import { type Ref, onScopeDispose, watch } from 'vue';

let activeScrollLocks = 0;
let prevHtmlOverflow = '';
let prevBodyOverflow = '';

function acquireScrollLock(): void {
  if (typeof document === 'undefined') {
    return;
  }
  if (activeScrollLocks === 0) {
    prevHtmlOverflow = document.documentElement.style.overflow;
    prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }
  activeScrollLocks += 1;
}

function releaseScrollLock(): void {
  if (typeof document === 'undefined' || activeScrollLocks === 0) {
    return;
  }
  activeScrollLocks -= 1;
  if (activeScrollLocks === 0) {
    document.documentElement.style.overflow = prevHtmlOverflow;
    document.body.style.overflow = prevBodyOverflow;
  }
}

/**
 * Bloquea el scroll del documento mientras `isOpen` sea `true` y restaura los estilos
 * previos cuando todas las capas activas se cierran o desmontan.
 *
 * @param isOpen - Estado reactivo de apertura del modal, viñeta o menú lateral.
 * @satisfies RC-01, RC-02
 */
export function useBodyScrollLock(isOpen: Ref<boolean>): void {
  let locked = false;

  const unlock = (): void => {
    if (!locked) {
      return;
    }
    locked = false;
    releaseScrollLock();
  };

  watch(
    isOpen,
    (open) => {
      if (open && !locked) {
        locked = true;
        acquireScrollLock();
      } else if (!open && locked) {
        unlock();
      }
    },
    { immediate: true, flush: 'sync' },
  );

  onScopeDispose(unlock);
}

/**
 * Restablece el contador global y los estilos de scroll (uso exclusivo en pruebas unitarias).
 */
export function resetBodyScrollLock(): void {
  activeScrollLocks = 0;
  if (typeof document !== 'undefined') {
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
  }
  prevHtmlOverflow = '';
  prevBodyOverflow = '';
}
