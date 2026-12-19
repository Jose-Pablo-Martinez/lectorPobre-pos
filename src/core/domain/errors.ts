/**
 * @file errors.ts
 * @description Catálogo cerrado de los 19 códigos de error de dominio y clase `AppError`
 * para fallar de forma determinista con mensajes claros en español hacia el operador.
 * @satisfies RF-01..RF-38, RNF-05, RNF-06, RNF-07, RNF-08
 */

/** Catálogo inmutable de los 19 códigos estándar definidos en ERS v1.5 §2.7.4. */
export const APP_ERROR_CODES = [
  'INSUFFICIENT_STOCK',
  'PRODUCT_NOT_FOUND',
  'VARIANT_NOT_FOUND',
  'PARTNER_NOT_FOUND',
  'INSUFFICIENT_CONSIGNMENT_STOCK',
  'SUBCATEGORY_CATEGORY_MISMATCH',
  'TICKET_NOT_EDITABLE',
  'EMPTY_TICKET',
  'EMPTY_INVENTORY_NOTE',
  'INVALID_AMOUNT',
  'PROMOTION_NOT_FOUND',
  'INVALID_PROMOTION_RULE',
  'SESSION_ALREADY_CLOSED',
  'INVALID_CSV_FORMAT',
  'INVALID_CSV_HEADER',
  'CSV_LIMIT_EXCEEDED',
  'BACKUP_CORRUPTED',
  'MIGRATION_FAILED',
  'FILE_TRANSFER_CANCELLED',
] as const;

/** Unión estricta de los 19 códigos de error de dominio permitidos en el sistema. */
export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

const APP_ERROR_CODE_SET: ReadonlySet<string> = new Set(APP_ERROR_CODES);

/**
 * Error tipado de negocio/infraestructura local que desacopla fallos esperados de excepciones genéricas.
 * @satisfies RF-01..RF-38, RNF-06
 */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly cause?: unknown;

  /**
   * Crea una instancia de error de dominio con código cerrado y mensaje legible en español.
   *
   * @param code - Código estandarizado perteneciente a `APP_ERROR_CODES`.
   * @param message - Descripción clara en español para mostrar al operador o auditar en diagnóstico.
   * @param cause - Error subyacente opcional cuando proviene de SQLite o capa de plataforma.
   * @satisfies RNF-06, RNF-10
   */
  constructor(code: AppErrorCode, message: string, cause?: unknown) {
    super(message, cause !== undefined ? { cause } : undefined);
    this.name = 'AppError';
    this.code = code;
    if (cause !== undefined) {
      this.cause = cause;
    }
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

/**
 * Verifica mediante type guard si un valor capturado corresponde a un `AppError`.
 *
 * @param value - Valor desconocido capturado en un bloque `catch`.
 * @returns `true` si el valor es una instancia de `AppError` con código válido.
 * @satisfies RNF-10
 */
export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError && APP_ERROR_CODE_SET.has(value.code);
}

/**
 * Valida en tiempo de ejecución si una cadena pertenece al catálogo `APP_ERROR_CODES`.
 *
 * @param value - Cadena candidata a código de error.
 * @returns `true` si `value` coincide con alguno de los 19 códigos oficiales.
 * @satisfies RNF-07
 */
export function isAppErrorCode(value: string): value is AppErrorCode {
  return APP_ERROR_CODE_SET.has(value);
}
