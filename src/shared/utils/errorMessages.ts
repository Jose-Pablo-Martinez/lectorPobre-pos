/**
 * @file errorMessages.ts
 * @description Catálogo centralizado de mensajes operativos en español para los 19 códigos
 * `AppErrorCode`, mensajes reutilizables de validación en formularios UI y helper seguro que
 * impide filtrar excepciones crudas de SQLite a la interfaz.
 * @satisfies RF-01..RF-39, RNF-05, RNF-10
 */
import { type AppErrorCode, isAppError } from '@/core/domain';

/** Mapa exhaustivo verificado en compilación contra los 19 códigos oficiales del dominio. */
export const APP_ERROR_UI_MESSAGES = {
  INSUFFICIENT_STOCK: 'No hay existencias suficientes para completar la operación',
  PRODUCT_NOT_FOUND: 'El producto seleccionado ya no se encuentra disponible',
  VARIANT_NOT_FOUND: 'La variante seleccionada no existe o fue eliminada',
  PARTNER_NOT_FOUND: 'El aliado comercial seleccionado no existe',
  INSUFFICIENT_CONSIGNMENT_STOCK: 'El saldo en consignación del aliado es insuficiente',
  SUBCATEGORY_CATEGORY_MISMATCH: 'La subcategoría no pertenece a la categoría seleccionada',
  TICKET_NOT_EDITABLE: 'Este ticket ya no puede modificarse',
  EMPTY_TICKET: 'Es necesario agregar al menos un artículo antes de confirmar la venta',
  EMPTY_INVENTORY_NOTE: 'Es necesario agregar al menos una pieza antes de guardar la nota',
  INVALID_AMOUNT: 'El importe o cantidad capturada no es válido',
  PROMOTION_NOT_FOUND: 'La promoción seleccionada no existe',
  INVALID_PROMOTION_RULE: 'La regla de la promoción contiene valores inválidos',
  SESSION_ALREADY_CLOSED: 'La sesión de trabajo ya fue cerrada',
  INVALID_CSV_FORMAT: 'El archivo CSV no tiene un formato UTF-8 válido',
  INVALID_CSV_HEADER: 'Las columnas del archivo CSV no coinciden con la plantilla esperada',
  CSV_LIMIT_EXCEEDED: 'El archivo CSV excede el límite permitido de tamaño o filas',
  BACKUP_CORRUPTED: 'El archivo de respaldo está dañado o no es válido',
  MIGRATION_FAILED: 'No fue posible actualizar la base de datos local',
  FILE_TRANSFER_CANCELLED: 'La operación de archivo fue cancelada',
} as const satisfies Record<AppErrorCode, string>;

/** Mensajes centralizados de validación de formularios en español impersonal (cero tuteo). */
export const UI_VALIDATION_MESSAGES = {
  invalidInteger: (label: string): string => `El campo ${label} requiere un número entero válido`,
  invalidAmount: (label: string): string => `El importe de ${label} no es válido`,
  invalidPercent: 'El porcentaje de descuento debe estar entre 0.01 % y 100 %',
  priorityOutOfRange: (maxPriority: number): string =>
    `La prioridad debe ser un número entero entre 0 y ${maxPriority}`,
  bundleNotCheaper: (regularTotalLabel: string): string =>
    `El precio del paquete debe ser menor al precio regular (${regularTotalLabel} MXN)`,
  fixedExceedsTarget: (maxBaseLabel: string): string =>
    `El descuento fijo no puede superar el valor aplicable (${maxBaseLabel} MXN)`,
} as const;

const FALLBACK_ERROR_MESSAGE = 'Ocurrió un problema inesperado al procesar la operación';

/**
 * Traduce un error desconocido a un mensaje seguro en español para mostrar al operador.
 * Prioriza el mensaje contextual de `AppError` cuando está presente y nunca expone trazas SQL.
 *
 * @param error - Valor capturado en un bloque `catch`.
 * @returns Texto operativo limpio y sin exclamaciones.
 * @satisfies RNF-05, RNF-10
 */
export function getUserErrorMessage(error: unknown): string {
  if (isAppError(error)) {
    const custom = error.message.trim();
    return custom.length > 0 ? custom : APP_ERROR_UI_MESSAGES[error.code];
  }
  return FALLBACK_ERROR_MESSAGE;
}
