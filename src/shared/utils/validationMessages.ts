/**
 * @file validationMessages.ts
 * @description Catálogo centralizado de mensajes de validación de formularios en español
 * impersonal (sin tuteo ni imperativos) para mantener coherencia visual y textual en toda la app.
 * @satisfies RF-32, RC-02
 */

/** Mensajes reutilizables para errores inline en formularios antes de persistir en SQLite. */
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
