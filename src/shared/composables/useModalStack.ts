/**
 * @file useModalStack.ts
 * @description Pila LIFO mínima para coordinar el cierre ordenado de `BottomSheet` y
 * `ConfirmModal` al presionar el botón físico Atrás de Android (`IAppLifecycleAdapter`).
 * @satisfies RNF-09, RC-01
 */

interface OverlayEntry {
  readonly id: number;
  readonly close: () => void;
}

const overlayStack: OverlayEntry[] = [];
let nextOverlayId = 1;

/**
 * Registra una capa modal abierta al tope de la pila LIFO.
 *
 * @param close - Función que cierra esa capa modal.
 * @returns Identificador para desregistrar al cerrarse o desmontarse.
 * @satisfies RNF-09, RC-01
 */
export function registerOverlayCloser(close: () => void): number {
  const id = nextOverlayId;
  nextOverlayId += 1;
  overlayStack.push({ id, close });
  return id;
}

/**
 * Elimina de la pila una capa previamente registrada.
 *
 * @param id - Identificador devuelto por `registerOverlayCloser`.
 * @satisfies RNF-09
 */
export function unregisterOverlayCloser(id: number): void {
  const index = overlayStack.findIndex((entry) => entry.id === id);
  if (index >= 0) {
    overlayStack.splice(index, 1);
  }
}

/**
 * Cierra la capa superior abierta y devuelve `true` si consumió el evento *Atrás*.
 *
 * @returns `true` cuando había un diálogo abierto que fue cerrado.
 * @satisfies RNF-09, RC-01
 */
export function closeTopOverlay(): boolean {
  const top = overlayStack.pop();
  if (!top) {
    return false;
  }
  top.close();
  return true;
}

/** Vacía la pila global de capas (útil para aislar pruebas). */
export function clearOverlayStack(): void {
  overlayStack.length = 0;
}
