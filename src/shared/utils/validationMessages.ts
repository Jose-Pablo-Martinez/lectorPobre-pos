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
  missingSanityId: 'Falta capturar el identificador de Sanity para sincronizar con Web',
  invalidStockQuantity: 'Las existencias deben ser un número entero entre 0 y 99,999',
  quantityExceedsMax: 'La cantidad supera el límite máximo permitido (99,999 piezas)',
  invalidAdjustQuantity: 'La cantidad a ajustar debe ser un número entero mayor a 0',
  stockWouldBeNegative: 'El ajuste no puede dejar existencias por debajo de cero',
  stockExceedsMax: 'Las existencias resultantes superan el límite máximo permitido (99,999 piezas)',
  missingAdjustReason: 'Falta indicar el motivo del ajuste',
  invalidVariantLabel: 'Cada variante requiere una etiqueta',
  incompleteVariantAttribute: 'Cada atributo debe incluir nombre y valor',
  emptyEntryItems: 'Falta agregar al menos una pieza a la nota de entrada',
  noVariantsForPdf: 'No hay artículos visibles para exportar en el reporte PDF',
  partnerNameLength: 'El nombre del aliado debe tener entre 2 y 24 caracteres',
  invalidCommissionPercent: 'La comisión debe ser un porcentaje válido entre 0 % y 100 %',
  emptyPartnerNoteItems: 'Falta agregar al menos una pieza a la nota',
  emptySettlementItems: 'Falta capturar al menos una pieza vendida para liquidar',
  exceedsConsignmentStock: (available: number): string =>
    `La cantidad supera el saldo en consignación (${available} ${available === 1 ? 'pieza' : 'piezas'})`,
  exceedsLocalStock: (available: number): string =>
    `La cantidad supera las existencias locales (${available} ${available === 1 ? 'pieza' : 'piezas'})`,
  missingPaymentMethod: 'Falta seleccionar el método de cobro',
  sessionNameLength: 'El nombre de la sesión debe tener entre 2 y 48 caracteres',
  invalidOpeningFloat: 'El fondo inicial de caja no es un importe MXN válido',
  invalidCountedCash: 'El efectivo contado no es un importe MXN válido',
  missingCancelStockDecision: 'Falta indicar si las piezas se devuelven al inventario',
  invalidLowStockThreshold: 'El umbral debe ser un número entero entre 0 y 999',
  invalidClabeDigits: 'La CLABE debe tener exactamente 18 dígitos numéricos',
  invalidFeePercent: 'La comisión porcentual debe estar entre 0 % y 100 %',
  invalidFixedFee: 'La cuota fija no es un importe MXN válido',
  invalidTaxPercent: 'El IVA de comisión debe estar entre 0 % y 100 %',
  noCsvChangesToApply: 'Sin filas válidas con cambios para aplicar',
  noExportableWebVariants: 'Sin variantes sincronizables con Web para exportar',
  textTooLong: (label: string, max: number): string =>
    `El campo ${label} no puede superar ${max} caracteres`,
  invalidPhoneFormat: 'El teléfono solo admite dígitos, espacios y símbolos + - ( )',
  invalidPromotionRuleFallback: 'La regla de la promoción contiene valores no válidos',
} as const;
