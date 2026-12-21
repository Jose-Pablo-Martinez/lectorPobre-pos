/**
 * @file useFocusTrap.ts
 * @description Trap de foco accesible para modales y `BottomSheet` (`<dialog>`):
 * enfoca el primer control interactivo al abrir, cicla `Tab`/`Shift+Tab`, cierra con `Escape`
 * y restaura exactamente el foco al elemento disparador (WCAG 2.2 AA).
 * @satisfies RC-02
 */
import { type Ref, nextTick, onScopeDispose, watch } from 'vue';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => element.getAttribute('aria-hidden') !== 'true',
  );
}

/**
 * Activa contención de foco mientras `isOpen` sea `true` sobre `containerRef`.
 *
 * @param containerRef - Referencia al elemento raíz del diálogo (`useTemplateRef`).
 * @param isOpen - Bandera reactiva de apertura del diálogo.
 * @param onEscape - Callback ejecutado al presionar `Escape`.
 * @satisfies RC-02
 */
export function useFocusTrap(
  containerRef: Ref<HTMLElement | null>,
  isOpen: Ref<boolean>,
  onEscape: () => void,
): void {
  let previousFocus: HTMLElement | null = null;
  let listenerAttached = false;

  const handleKeydown = (event: KeyboardEvent): void => {
    if (!isOpen.value || !containerRef.value) {
      return;
    }
    const openDialogs = document.querySelectorAll('dialog[open]');
    if (openDialogs.length > 0 && openDialogs[openDialogs.length - 1] !== containerRef.value) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      onEscape();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const focusables = getFocusableElements(containerRef.value);
    if (focusables.length === 0) {
      event.preventDefault();
      containerRef.value.focus();
      return;
    }
    const first = focusables[0]!;
    const last = focusables.at(-1)!;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !containerRef.value.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const attach = (): void => {
    if (!listenerAttached) {
      document.addEventListener('keydown', handleKeydown);
      listenerAttached = true;
    }
  };

  const detach = (): void => {
    if (listenerAttached) {
      document.removeEventListener('keydown', handleKeydown);
      listenerAttached = false;
    }
  };

  const restoreFocus = (): void => {
    previousFocus?.focus();
    previousFocus = null;
  };

  watch(
    isOpen,
    async (open) => {
      if (open) {
        previousFocus =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        attach();
        await nextTick();
        const container = containerRef.value;
        if (!container) {
          return;
        }
        const first = getFocusableElements(container)[0];
        (first ?? container).focus();
        return;
      }
      detach();
      restoreFocus();
    },
    { immediate: true },
  );

  onScopeDispose(() => {
    detach();
    restoreFocus();
  });
}
