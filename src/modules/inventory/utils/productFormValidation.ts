/**
 * @file productFormValidation.ts
 * @description Validaciones puras por campo para `ProductFormSheet.vue` y `StockAdjustModal.vue`,
 * retornando mensajes específicos centralizados (`validationMessages.ts`) y claves exactas de error.
 * @satisfies RF-01, RF-02, RF-05, RNF-06
 */
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import {
  MAX_VARIANT_STOCK,
  type ProductFormDraft,
  type VariantDraftRow,
  parseDecimalMxnToCents,
  parseNonNegativeInteger,
  parseOptionalNonNegativeInteger,
} from './productFormHelpers';

/** Resultado tipado de validación de formulario de producto. */
export type FormValidationResult =
  | { readonly valid: true }
  | {
      readonly valid: false;
      readonly message: string;
      readonly invalidFields: ReadonlySet<string>;
    };

/** Resultado tipado de validación del modal de ajuste de existencias. */
export type StockAdjustValidationResult =
  | { readonly valid: true; readonly signedDelta: number; readonly cleanReason: string }
  | {
      readonly valid: false;
      readonly message: string;
      readonly invalidFields: ReadonlySet<string>;
    };

function fail(message: string, fields: readonly string[]): FormValidationResult {
  return { valid: false, message, invalidFields: new Set(fields) };
}

function validateVariantAttributes(
  variant: VariantDraftRow,
  index: number,
  isSimple: boolean,
): FormValidationResult | null {
  if (isSimple) {
    return null;
  }
  const badFields: string[] = [];
  variant.attributes.forEach((attr, attrIdx) => {
    const hasName = attr.attrName.trim().length > 0;
    const hasValue = attr.attrValue.trim().length > 0;
    if (hasName !== hasValue) {
      badFields.push(`variant-${index}-attr-${attrIdx}`);
    }
  });
  if (badFields.length > 0) {
    return fail(UI_VALIDATION_MESSAGES.incompleteVariantAttribute, badFields);
  }
  return null;
}

function validateSingleVariant(
  variant: VariantDraftRow,
  index: number,
  isSimple: boolean,
): FormValidationResult | null {
  const labelKey = `variant-${index}-label`;
  if (!isSimple && variant.label.trim().length === 0) {
    return fail(UI_VALIDATION_MESSAGES.invalidVariantLabel, [labelKey]);
  }
  if (parseDecimalMxnToCents(variant.priceRaw) === null) {
    return fail(UI_VALIDATION_MESSAGES.invalidAmount('precio de venta'), [
      `variant-${index}-price`,
    ]);
  }
  if (parseDecimalMxnToCents(variant.costRaw) === null) {
    return fail(UI_VALIDATION_MESSAGES.invalidAmount('costo de producción'), [
      `variant-${index}-cost`,
    ]);
  }
  if (variant.id === null && parseNonNegativeInteger(variant.stockRaw) === null) {
    return fail(UI_VALIDATION_MESSAGES.invalidStockQuantity, [`variant-${index}-stock`]);
  }
  if (!parseOptionalNonNegativeInteger(variant.lowStockThresholdRaw).ok) {
    return fail(UI_VALIDATION_MESSAGES.invalidInteger('mínimo de piezas'), [
      `variant-${index}-threshold`,
    ]);
  }
  return validateVariantAttributes(variant, index, isSimple);
}

/**
 * Valida todos los campos obligatorios, formatos monetarios MXN, existencias y atributos 3FN
 * del borrador de producto antes de persistir en SQLite.
 *
 * @param draft - Estado actual del formulario de producto.
 * @param isEditing - `true` cuando se edita un producto existente.
 * @returns Resultado de validación con `invalidFields` exactos para borde rojo accesible.
 * @satisfies RF-01, RF-02, RNF-06
 */
export function validateProductFormDraft(
  draft: ProductFormDraft,
  isEditing: boolean,
): FormValidationResult {
  const missingLabels: string[] = [];
  const missingKeys: string[] = [];

  if (draft.name.trim().length === 0) {
    missingLabels.push('nombre del producto');
    missingKeys.push('name');
  }
  if (draft.categoryId.trim().length === 0) {
    missingLabels.push('categoría');
    missingKeys.push('categoryId');
  }
  if (!isEditing && draft.productScope === 'web_sync' && draft.sanityId.trim().length === 0) {
    return fail(UI_VALIDATION_MESSAGES.missingSanityId, ['sanityId']);
  }
  if (missingLabels.length > 0) {
    const message =
      missingLabels.length === 1
        ? UI_VALIDATION_MESSAGES.missingField(missingLabels[0]!)
        : UI_VALIDATION_MESSAGES.missingMultipleFields(missingLabels);
    return fail(message, missingKeys);
  }

  const isSimple = !draft.multiVariant;
  const variantsToValidate = isSimple ? draft.variants.slice(0, 1) : draft.variants;
  if (variantsToValidate.length === 0) {
    return fail(UI_VALIDATION_MESSAGES.invalidVariantLabel, ['variants']);
  }
  for (let index = 0; index < variantsToValidate.length; index += 1) {
    const error = validateSingleVariant(variantsToValidate[index]!, index, isSimple);
    if (error) {
      return error;
    }
  }
  return { valid: true };
}

/** Parámetros de validación del modal de ajuste/reposición de existencias. */
export interface StockAdjustFormInput {
  readonly mode: 'restock' | 'manual_adjust';
  readonly sign: 'add' | 'subtract';
  readonly quantityRaw: string;
  readonly reason: string;
  readonly currentStock: number;
}

/**
 * Valida la cantidad, el signo, el tope máximo/mínimo y el motivo obligatorio antes de
 * ejecutar `inventoryRepository.adjustVariantStock`.
 *
 * @param input - Estado actual del modal de ajuste.
 * @returns Delta con signo listo para SQLite o error específico por campo.
 * @satisfies RF-02, RNF-06
 */
export function validateStockAdjustForm(
  input: StockAdjustFormInput,
): StockAdjustValidationResult {
  const quantity = parseNonNegativeInteger(input.quantityRaw, MAX_VARIANT_STOCK);
  if (quantity === null || quantity === 0) {
    return {
      valid: false,
      message: UI_VALIDATION_MESSAGES.invalidAdjustQuantity,
      invalidFields: new Set(['quantity']),
    };
  }
  const signedDelta =
    input.mode === 'restock' || input.sign === 'add' ? quantity : -quantity;
  const stockAfter = input.currentStock + signedDelta;
  if (stockAfter < 0) {
    return {
      valid: false,
      message: UI_VALIDATION_MESSAGES.stockWouldBeNegative,
      invalidFields: new Set(['quantity']),
    };
  }
  if (stockAfter > MAX_VARIANT_STOCK) {
    return {
      valid: false,
      message: UI_VALIDATION_MESSAGES.stockExceedsMax,
      invalidFields: new Set(['quantity']),
    };
  }
  const cleanReason = input.reason.trim();
  if (cleanReason.length === 0) {
    return {
      valid: false,
      message: UI_VALIDATION_MESSAGES.missingAdjustReason,
      invalidFields: new Set(['reason']),
    };
  }
  return { valid: true, signedDelta, cleanReason };
}
