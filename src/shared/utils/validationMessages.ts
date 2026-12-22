/**
 * @file validationMessages.ts
 * @description Catálogo centralizado de mensajes de validación de formularios en español
 * impersonal (sin tuteo ni imperativos) para mantener coherencia visual y textual en toda la app.
 * @satisfies RF-32, RC-02
 */

/** Mensajes reutilizables para errores inline en formularios antes de persistir en SQLite. */
export const UI_VALIDATION_MESSAGES = {
  missingField: (label: string): string => `Falta capturar ${label}`,
  missingMultipleFields: (labels: readonly string[]): string =>
    `Faltan campos obligatorios: ${labels.join(', ')}`,
  missingScopeTarget: (scopeLabel: string): string => `Falta seleccionar ${scopeLabel} objetivo`,
  missingComboTargets: 'Falta agregar al menos un objetivo al combo',
  missingComboEntity: 'Falta seleccionar la entidad del objetivo',
  invalidComboQty: 'La cantidad requerida debe ser un entero entre 1 y 9,999',
  invalidInteger: (label: string): string => `El campo ${label} requiere un número entero válido`,
  invalidAmount: (label: string): string => `El importe de ${label} no es válido`,
  invalidDiscountAmount: 'El importe a descontar no es válido',
  discountExceedsBase: 'El importe supera el total aplicable',
  invalidPercent: 'El porcentaje de descuento debe estar entre 0.01 % y 100 %',
  priorityOutOfRange: (maxPriority: number): string =>
    `La prioridad debe ser un número entero entre 0 y ${maxPriority}`,
  bundleNotCheaper: (regularTotalLabel: string): string =>
    `El precio del paquete debe ser menor al precio regular (${regularTotalLabel} MXN)`,
  fixedExceedsTarget: (maxBaseLabel: string): string =>
    `El descuento fijo no puede superar el valor aplicable (${maxBaseLabel} MXN)`,
  invalidSplitMethods: (labels: readonly string[]): string =>
    labels.length === 1
      ? `Importe no válido en ${labels[0]}`
      : `Importes no válidos en ${labels.join(', ')}`,
} as const;
