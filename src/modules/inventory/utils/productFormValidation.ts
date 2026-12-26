/**
 * @file productFormValidation.ts
 * @description Validaciones puras por campo para `ProductFormSheet.vue` y `StockAdjustModal.vue`,
 * retornando mensajes específicos centralizados (`validationMessages.ts`), claves exactas y
 * mapa `fieldErrors` para mostrar retroalimentación directa debajo de cada campo inválido.
 * @satisfies RF-01, RF-02, RF-05, RNF-06
 */
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import {
  KEYWORDS_MAX_LENGTH,
  MAX_VARIANT_STOCK,
  PRODUCT_DESCRIPTION_MAX_LENGTH,
  PRODUCT_NAME_MAX_LENGTH,
  type ProductFormDraft,
  SANITY_ID_MAX_LENGTH,
  SKU_MAX_LENGTH,
  STOCK_REASON_MAX_LENGTH,
  VARIANT_LABEL_MAX_LENGTH,
  type VariantDraftRow,
  parseDecimalMxnToCents,
  parseUnsignedIntegerStatus,
} from './productFormHelpers';

/** Resultado tipado de validación de formulario de producto. */
export type FormValidationResult =
  | { readonly valid: true }
  | {
      readonly valid: false;
      readonly message: string;
      readonly invalidFields: ReadonlySet<string>;
      readonly fieldErrors: Readonly<Record<string, string>>;
    };

/** Resultado tipado de validación del modal de modificación de piezas. */
export type StockAdjustValidationResult =
  | {
      readonly valid: true;
      readonly signedDelta: number;
      readonly movementType: 'restock' | 'manual_adjust';
      readonly cleanReason: string;
    }
  | {
      readonly valid: false;
      readonly message: string;
      readonly invalidFields: ReadonlySet<string>;
      readonly fieldErrors: Readonly<Record<string, string>>;
    };

function fail(
  message: string,
  fieldErrors: Readonly<Record<string, string>>,
): FormValidationResult {
  return {
    valid: false,
    message,
    invalidFields: new Set(Object.keys(fieldErrors)),
    fieldErrors,
  };
}

function validateVariantAttributes(
  variant: VariantDraftRow,
  index: number,
  isSimple: boolean,
): FormValidationResult | null {
  if (isSimple) {
    return null;
  }
  const fieldErrors: Record<string, string> = {};
  variant.attributes.forEach((attr, attrIdx) => {
    const hasName = attr.attrName.trim().length > 0;
    const hasValue = attr.attrValue.trim().length > 0;
    if (hasName !== hasValue) {
      fieldErrors[`variant-${index}-attr-${attrIdx}`] =
        UI_VALIDATION_MESSAGES.incompleteVariantAttribute;
    }
  });
  if (Object.keys(fieldErrors).length > 0) {
    return fail(UI_VALIDATION_MESSAGES.incompleteVariantAttribute, fieldErrors);
  }
  return null;
}

function validateRequiredMxnField(
  raw: string,
  label: string,
  fieldKey: string,
): FormValidationResult | null {
  if (raw.trim().length === 0) {
    const msg = UI_VALIDATION_MESSAGES.missingField(label);
    return fail(msg, { [fieldKey]: msg });
  }
  if (parseDecimalMxnToCents(raw) === null) {
    const msg = UI_VALIDATION_MESSAGES.invalidAmount(label);
    return fail(msg, { [fieldKey]: msg });
  }
  return null;
}

function validateBoundedIntField(
  raw: string,
  fieldKey: string,
  invalidMessage: string,
): FormValidationResult | null {
  const parsed = parseUnsignedIntegerStatus(raw, MAX_VARIANT_STOCK);
  if (parsed.status === 'ok') {
    return null;
  }
  const msg =
    parsed.status === 'exceeds_max' ? UI_VALIDATION_MESSAGES.quantityExceedsMax : invalidMessage;
  return fail(msg, { [fieldKey]: msg });
}

function validateSingleVariant(
  variant: VariantDraftRow,
  index: number,
  isSimple: boolean,
): FormValidationResult | null {
  if (!isSimple && variant.label.trim().length === 0) {
    const msg = UI_VALIDATION_MESSAGES.invalidVariantLabel;
    return fail(msg, { [`variant-${index}-label`]: msg });
  }
  if (!isSimple && variant.label.trim().length > VARIANT_LABEL_MAX_LENGTH) {
    const msg = UI_VALIDATION_MESSAGES.textTooLong('etiqueta de variante', VARIANT_LABEL_MAX_LENGTH);
    return fail(msg, { [`variant-${index}-label`]: msg });
  }
  if (variant.sku.trim().length > SKU_MAX_LENGTH) {
    const msg = UI_VALIDATION_MESSAGES.textTooLong('SKU', SKU_MAX_LENGTH);
    return fail(msg, { [`variant-${index}-sku`]: msg });
  }
  const priceError = validateRequiredMxnField(
    variant.priceRaw,
    'precio de venta',
    `variant-${index}-price`,
  );
  if (priceError) {
    return priceError;
  }
  const costError = validateRequiredMxnField(
    variant.costRaw,
    'costo de producción',
    `variant-${index}-cost`,
  );
  if (costError) {
    return costError;
  }
  if (variant.id === null) {
    if (variant.stockRaw.trim().length === 0) {
      const msg = UI_VALIDATION_MESSAGES.missingField('existencias iniciales');
      return fail(msg, { [`variant-${index}-stock`]: msg });
    }
    const stockError = validateBoundedIntField(
      variant.stockRaw,
      `variant-${index}-stock`,
      UI_VALIDATION_MESSAGES.invalidStockQuantity,
    );
    if (stockError) {
      return stockError;
    }
  }
  if (variant.lowStockThresholdRaw.trim().length > 0) {
    const thresholdError = validateBoundedIntField(
      variant.lowStockThresholdRaw,
      `variant-${index}-threshold`,
      UI_VALIDATION_MESSAGES.invalidInteger('mínimo de piezas'),
    );
    if (thresholdError) {
      return thresholdError;
    }
  }
  return validateVariantAttributes(variant, index, isSimple);
}

function validateOptionalProductLengths(
  draft: ProductFormDraft,
): FormValidationResult | null {
  const lengthErrors: Record<string, string> = {};
  if (draft.name.trim().length > PRODUCT_NAME_MAX_LENGTH) {
    lengthErrors.name = UI_VALIDATION_MESSAGES.textTooLong(
      'nombre del producto',
      PRODUCT_NAME_MAX_LENGTH,
    );
  }
  if (draft.sanityId.trim().length > SANITY_ID_MAX_LENGTH) {
    lengthErrors.sanityId = UI_VALIDATION_MESSAGES.textTooLong(
      'identificador de Sanity',
      SANITY_ID_MAX_LENGTH,
    );
  }
  if (draft.description.trim().length > PRODUCT_DESCRIPTION_MAX_LENGTH) {
    lengthErrors.description = UI_VALIDATION_MESSAGES.textTooLong(
      'descripción',
      PRODUCT_DESCRIPTION_MAX_LENGTH,
    );
  }
  if (draft.keywordsRaw.trim().length > KEYWORDS_MAX_LENGTH) {
    lengthErrors.keywords = UI_VALIDATION_MESSAGES.textTooLong(
      'palabras clave',
      KEYWORDS_MAX_LENGTH,
    );
  }
  const firstMessage = Object.values(lengthErrors)[0];
  return firstMessage ? fail(firstMessage, lengthErrors) : null;
}

/**
 * Valida todos los campos obligatorios, formatos monetarios MXN, existencias y atributos 3FN
 * del borrador de producto antes de persistir en SQLite.
 *
 * @param draft - Estado actual del formulario de producto.
 * @param isEditing - `true` cuando se edita un producto existente.
 * @returns Resultado de validación con `invalidFields` y `fieldErrors` exactos por campo.
 * @satisfies RF-01, RF-02, RNF-06
 */
export function validateProductFormDraft(
  draft: ProductFormDraft,
  isEditing: boolean,
): FormValidationResult {
  const missingLabels: string[] = [];
  const fieldErrors: Record<string, string> = {};

  if (draft.name.trim().length === 0) {
    missingLabels.push('nombre del producto');
    fieldErrors.name = UI_VALIDATION_MESSAGES.missingField('nombre del producto');
  }
  if (draft.categoryId.trim().length === 0) {
    missingLabels.push('categoría');
    fieldErrors.categoryId = UI_VALIDATION_MESSAGES.missingField('categoría');
  }
  if (!isEditing && draft.productScope === 'web_sync' && draft.sanityId.trim().length === 0) {
    missingLabels.push('identificador de Sanity');
    fieldErrors.sanityId = UI_VALIDATION_MESSAGES.missingSanityId;
  }
  if (missingLabels.length > 0) {
    const message =
      missingLabels.length === 1
        ? (Object.values(fieldErrors)[0] ?? UI_VALIDATION_MESSAGES.missingField(missingLabels[0]!))
        : UI_VALIDATION_MESSAGES.missingMultipleFields(missingLabels);
    return fail(message, fieldErrors);
  }
  const lengthError = validateOptionalProductLengths(draft);
  if (lengthError) {
    return lengthError;
  }

  const isSimple = !draft.multiVariant;
  const variantsToValidate = isSimple ? draft.variants.slice(0, 1) : draft.variants;
  if (variantsToValidate.length === 0) {
    return fail(UI_VALIDATION_MESSAGES.invalidVariantLabel, {
      variants: UI_VALIDATION_MESSAGES.invalidVariantLabel,
    });
  }
  for (let index = 0; index < variantsToValidate.length; index += 1) {
    const error = validateSingleVariant(variantsToValidate[index]!, index, isSimple);
    if (error) {
      return error;
    }
  }
  return { valid: true };
}

/** Parámetros de validación del modal simplificado de modificación de piezas. */
export interface StockAdjustFormInput {
  readonly direction: 'add' | 'subtract';
  readonly quantityRaw: string;
  readonly reason: string;
  readonly currentStock: number;
}

/**
 * Valida cantidad, dirección (`+` reposición / `-` descuento), tope máximo/mínimo y motivo
 * obligatorio antes de ejecutar `inventoryRepository.adjustVariantStock`.
 *
 * @param input - Estado actual del modal de modificación de piezas.
 * @returns Delta con signo y tipo de movimiento o error específico por campo.
 * @satisfies RF-02, RNF-06
 */
export function validateStockAdjustForm(
  input: StockAdjustFormInput,
): StockAdjustValidationResult {
  const parsedQuantity = parseUnsignedIntegerStatus(input.quantityRaw, MAX_VARIANT_STOCK);
  if (parsedQuantity.status === 'exceeds_max') {
    const msg = UI_VALIDATION_MESSAGES.quantityExceedsMax;
    return {
      valid: false,
      message: msg,
      invalidFields: new Set(['quantity']),
      fieldErrors: { quantity: msg },
    };
  }
  if (parsedQuantity.status === 'invalid' || parsedQuantity.value === 0) {
    const msg = UI_VALIDATION_MESSAGES.invalidAdjustQuantity;
    return {
      valid: false,
      message: msg,
      invalidFields: new Set(['quantity']),
      fieldErrors: { quantity: msg },
    };
  }
  const signedDelta = input.direction === 'add' ? parsedQuantity.value : -parsedQuantity.value;
  const stockAfter = input.currentStock + signedDelta;
  if (stockAfter < 0) {
    const msg = UI_VALIDATION_MESSAGES.stockWouldBeNegative;
    return {
      valid: false,
      message: msg,
      invalidFields: new Set(['quantity']),
      fieldErrors: { quantity: msg },
    };
  }
  if (stockAfter > MAX_VARIANT_STOCK) {
    const msg = UI_VALIDATION_MESSAGES.stockExceedsMax;
    return {
      valid: false,
      message: msg,
      invalidFields: new Set(['quantity']),
      fieldErrors: { quantity: msg },
    };
  }
  const cleanReason = input.reason.trim();
  if (cleanReason.length === 0) {
    const msg = UI_VALIDATION_MESSAGES.missingAdjustReason;
    return {
      valid: false,
      message: msg,
      invalidFields: new Set(['reason']),
      fieldErrors: { reason: msg },
    };
  }
  if (cleanReason.length > STOCK_REASON_MAX_LENGTH) {
    const msg = UI_VALIDATION_MESSAGES.textTooLong('motivo', STOCK_REASON_MAX_LENGTH);
    return {
      valid: false,
      message: msg,
      invalidFields: new Set(['reason']),
      fieldErrors: { reason: msg },
    };
  }
  return {
    valid: true,
    signedDelta,
    movementType: input.direction === 'add' ? 'restock' : 'manual_adjust',
    cleanReason,
  };
}
