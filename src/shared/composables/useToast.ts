/**
 * @file useToast.ts
 * @description Cola ligera reactiva de notificaciones `aria-live="polite"` con autocierre
 * y limpieza explícita de temporizadores en `onScopeDispose`.
 * @satisfies RC-02, RC-03
 */
import { getCurrentScope, onScopeDispose, readonly, ref } from 'vue';

/** Variante visual y semántica de un toast operativo. */
export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

/** Elemento individual mostrado en `ToastRegion.vue`. */
export interface ToastItem {
  readonly id: number;
  readonly message: string;
  readonly variant: ToastVariant;
}

const DEFAULT_TOAST_DURATION_MS = 3200;
const MAX_VISIBLE_TOASTS = 3;

const toastItems = ref<ToastItem[]>([]);
const activeTimers = new Map<number, ReturnType<typeof setTimeout>>();
let nextToastId = 1;

function removeTimer(id: number): void {
  const timer = activeTimers.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    activeTimers.delete(id);
  }
}

/**
 * Descarta una notificación activa y cancela su temporizador asociado.
 *
 * @param id - Identificador único del toast.
 * @satisfies RC-02
 */
export function dismissToast(id: number): void {
  removeTimer(id);
  toastItems.value = toastItems.value.filter((item) => item.id !== id);
}

/** Vacía la cola de notificaciones y cancela todos los temporizadores activos. */
export function clearToasts(): void {
  for (const timer of activeTimers.values()) {
    clearTimeout(timer);
  }
  activeTimers.clear();
  toastItems.value = [];
}

/**
 * Agrega un toast a la cola visible acotada (`MAX_VISIBLE_TOASTS`).
 *
 * @param message - Mensaje breve y claro en español (sin exclamaciones).
 * @param variant - Nivel semántico (`'info'`, `'success'`, `'warning'`, `'error'`).
 * @param durationMs - Tiempo de autocierre en ms (`<= 0` desactiva autocierre).
 * @returns Identificador numérico del toast creado.
 * @satisfies RC-02, RC-03
 */
export function showToast(
  message: string,
  variant: ToastVariant = 'info',
  durationMs: number = DEFAULT_TOAST_DURATION_MS,
): number {
  const id = nextToastId;
  nextToastId += 1;
  const nextList = [...toastItems.value, { id, message, variant }];
  if (nextList.length > MAX_VISIBLE_TOASTS) {
    const evicted = nextList.shift();
    if (evicted) {
      removeTimer(evicted.id);
    }
  }
  toastItems.value = nextList;

  if (durationMs > 0) {
    const timer = setTimeout(() => {
      dismissToast(id);
    }, durationMs);
    activeTimers.set(id, timer);
  }
  return id;
}

/**
 * Expone la cola reactiva de notificaciones y acciones de control.
 *
 * @param clearOnDispose - Cuando es `true`, limpia los timers al desmontar el scope propietario.
 * @returns Estado reactivo de solo lectura y helpers `showToast`, `dismissToast`, `clearToasts`.
 * @satisfies RC-02
 */
export function useToast(clearOnDispose = false) {
  if (clearOnDispose && getCurrentScope()) {
    onScopeDispose(() => {
      clearToasts();
    });
  }
  return {
    toasts: readonly(toastItems),
    showToast,
    dismissToast,
    clearToasts,
  };
}
