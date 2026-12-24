/**
 * @file useTransientFormError.ts
 * @description Composable reutilizable para manejar errores de validación inline auto-descartables
 * en formularios táctiles (`errorText`, `invalidFields`, `fieldErrors`), sincronizados con toast
 * de error y limpieza garantizada del temporizador al desmontar el alcance Reactivo.
 * @satisfies RC-02
 */
import { type Ref, onScopeDispose, ref } from 'vue';
import { showToast } from './useToast';

const DEFAULT_FORM_ERROR_TIMEOUT_MS = 4500;

/** Estado y acciones retornadas por `useTransientFormError`. */
export interface TransientFormErrorState {
  readonly errorText: Ref<string | null>;
  readonly invalidFields: Ref<ReadonlySet<string>>;
  readonly fieldErrors: Ref<Readonly<Record<string, string>>>;
  readonly clearError: () => void;
  readonly showFormError: (
    message: string,
    fields?: ReadonlySet<string>,
    errors?: Readonly<Record<string, string>>,
  ) => void;
}

/**
 * Crea un estado de validación inline temporal con auto-cierre y notificación toast de error.
 *
 * @param timeoutMs - Duración en milisegundos antes de limpiar el error (`4500 ms` por defecto).
 * @returns Referencias reactivas y helpers para limpiar o mostrar errores por campo.
 * @satisfies RC-02
 */
export function useTransientFormError(
  timeoutMs = DEFAULT_FORM_ERROR_TIMEOUT_MS,
): TransientFormErrorState {
  const errorText = ref<string | null>(null);
  const invalidFields = ref<ReadonlySet<string>>(new Set());
  const fieldErrors = ref<Readonly<Record<string, string>>>({});
  let errorTimer: ReturnType<typeof setTimeout> | null = null;

  function clearErrorTimer(): void {
    if (errorTimer !== null) {
      clearTimeout(errorTimer);
      errorTimer = null;
    }
  }

  function clearError(): void {
    clearErrorTimer();
    errorText.value = null;
    invalidFields.value = new Set();
    fieldErrors.value = {};
  }

  function showFormError(
    message: string,
    fields: ReadonlySet<string> = new Set(),
    errors: Readonly<Record<string, string>> = {},
  ): void {
    clearErrorTimer();
    errorText.value = message;
    invalidFields.value = fields;
    fieldErrors.value = errors;
    showToast(message, 'error');
    errorTimer = setTimeout(clearError, timeoutMs);
  }

  onScopeDispose(clearErrorTimer);

  return {
    errorText,
    invalidFields,
    fieldErrors,
    clearError,
    showFormError,
  };
}
