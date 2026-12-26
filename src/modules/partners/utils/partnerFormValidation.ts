/**
 * @file partnerFormValidation.ts
 * @description Estructuras de borrador, límites de caracteres y validaciones puras por campo
 * para el alta/edición de aliados comerciales y liquidaciones de consignación (`RF-29`, `RF-30`).
 * @satisfies RF-29, RF-30, RNF-06
 */
import type { PartnerBusinessModel, PartnerLocation, PaymentMethodCode } from '@/core/domain';
import type { CreatePartnerInput, UpdatePartnerInput } from '@/database/repositories/partnerRepository';
import { OPERATIONAL_NOTE_MAX_LENGTH } from '@/shared/utils/inputLimits';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { formatBpsForPercentInput, parsePercentToBps } from './partnerFormatters';

export const PARTNER_NAME_MIN_LENGTH = 2;
export const PARTNER_NAME_MAX_LENGTH = 24;
export const PARTNER_CONTACT_MAX_LENGTH = 48;
export const PARTNER_PHONE_MAX_LENGTH = 18;
export const PARTNER_ADDRESS_MAX_LENGTH = 100;
export const PARTNER_NOTES_MAX_LENGTH = 160;
export const DISPATCH_NOTES_MAX_LENGTH = OPERATIONAL_NOTE_MAX_LENGTH;
export const SETTLEMENT_NOTES_MAX_LENGTH = OPERATIONAL_NOTE_MAX_LENGTH;

const PHONE_ALLOWED_CHARS = new Set('0123456789 +-()');
const MIN_PHONE_DIGITS = 7;

function isValidOptionalPhone(raw: string): boolean {
  if (raw.length === 0) {
    return true;
  }
  let digitCount = 0;
  for (const char of raw) {
    if (!PHONE_ALLOWED_CHARS.has(char)) {
      return false;
    }
    if (char >= '0' && char <= '9') {
      digitCount += 1;
    }
  }
  return digitCount >= MIN_PHONE_DIGITS;
}

function validatePartnerOptionalFields(draft: PartnerFormDraft): Readonly<Record<string, string>> {
  const errors: Record<string, string> = {};
  const contactName = draft.contactName.trim();
  const contactPhone = draft.contactPhone.trim();
  const address = draft.address.trim();
  const notes = draft.notes.trim();

  if (contactName.length > PARTNER_CONTACT_MAX_LENGTH) {
    errors.contactName = UI_VALIDATION_MESSAGES.textTooLong('contacto', PARTNER_CONTACT_MAX_LENGTH);
  }
  if (contactPhone.length > PARTNER_PHONE_MAX_LENGTH) {
    errors.contactPhone = UI_VALIDATION_MESSAGES.textTooLong('teléfono', PARTNER_PHONE_MAX_LENGTH);
  } else if (!isValidOptionalPhone(contactPhone)) {
    errors.contactPhone = UI_VALIDATION_MESSAGES.invalidPhoneFormat;
  }
  if (address.length > PARTNER_ADDRESS_MAX_LENGTH) {
    errors.address = UI_VALIDATION_MESSAGES.textTooLong('dirección', PARTNER_ADDRESS_MAX_LENGTH);
  }
  if (notes.length > PARTNER_NOTES_MAX_LENGTH) {
    errors.notes = UI_VALIDATION_MESSAGES.textTooLong('notas', PARTNER_NOTES_MAX_LENGTH);
  }
  return errors;
}

/** Estado editable del formulario `PartnerFormSheet`. */
export interface PartnerFormDraft {
  readonly partnerId: string | null;
  readonly name: string;
  readonly businessModel: PartnerBusinessModel;
  readonly commissionRaw: string;
  readonly contactName: string;
  readonly contactPhone: string;
  readonly address: string;
  readonly notes: string;
  readonly isActive: boolean;
}

/** Solicitud tipada de creación o actualización para `partnersStore.savePartner`. */
export type SavePartnerRequest =
  | { readonly mode: 'create'; readonly input: CreatePartnerInput }
  | { readonly mode: 'update'; readonly partnerId: string; readonly patch: UpdatePartnerInput };

/** Resultado tipado de validación del formulario de aliado. */
export type PartnerFormValidationResult =
  | { readonly valid: true; readonly request: SavePartnerRequest }
  | {
      readonly valid: false;
      readonly message: string;
      readonly invalidFields: ReadonlySet<string>;
      readonly fieldErrors: Readonly<Record<string, string>>;
    };

/** Renglón capturado dentro del formulario de liquidación de consignación. */
export interface SettlementLineDraft {
  readonly variantId: string;
  readonly quantitySold: number;
  readonly maxAvailable: number;
}

/** Entrada para validar una liquidación de consignación (`LIQ-`). */
export interface SettlementDraftValidationInput {
  readonly items: readonly SettlementLineDraft[];
  readonly commissionRaw: string;
  readonly paymentMethodCode: string;
}

/** Resultado tipado de validación de liquidación. */
export type SettlementValidationResult =
  | {
      readonly valid: true;
      readonly commissionBps: number;
      readonly paymentMethodCode: PaymentMethodCode;
      readonly selectedItems: readonly { readonly variantId: string; readonly quantitySold: number }[];
    }
  | {
      readonly valid: false;
      readonly message: string;
      readonly invalidFields: ReadonlySet<string>;
      readonly fieldErrors: Readonly<Record<string, string>>;
    };

function failFields(
  message: string,
  fieldErrors: Readonly<Record<string, string>>,
): {
  readonly valid: false;
  readonly message: string;
  readonly invalidFields: ReadonlySet<string>;
  readonly fieldErrors: Readonly<Record<string, string>>;
} {
  return {
    valid: false,
    message,
    invalidFields: new Set(Object.keys(fieldErrors)),
    fieldErrors,
  };
}

function normalizeOptionalText(raw: string): string | null {
  const clean = raw.trim();
  return clean.length > 0 ? clean : null;
}

/** Crea un borrador vacío para registrar un nuevo aliado comercial. */
export function createEmptyPartnerDraft(): PartnerFormDraft {
  return {
    partnerId: null,
    name: '',
    businessModel: 'consignment',
    commissionRaw: '',
    contactName: '',
    contactPhone: '',
    address: '',
    notes: '',
    isActive: true,
  };
}

/** Hidrata el formulario editable a partir de un aliado persistido en SQLite. */
export function createPartnerDraftFromEntity(partner: PartnerLocation): PartnerFormDraft {
  return {
    partnerId: partner.id,
    name: partner.name,
    businessModel: partner.businessModel,
    commissionRaw:
      partner.businessModel === 'wholesale'
        ? ''
        : formatBpsForPercentInput(partner.defaultCommissionBps),
    contactName: partner.contactName ?? '',
    contactPhone: partner.contactPhone ?? '',
    address: partner.address ?? '',
    notes: partner.notes ?? '',
    isActive: partner.isActive,
  };
}

function resolveCommissionBps(draft: PartnerFormDraft): number | null {
  if (draft.businessModel === 'wholesale') {
    return 0;
  }
  const clean = draft.commissionRaw.trim();
  if (clean.length === 0) {
    return null;
  }
  return parsePercentToBps(clean);
}

/**
 * Valida nombre, modelo comercial y comisión porcentual de un aliado antes de persistir.
 *
 * @param draft - Estado editable del formulario.
 * @returns Solicitud lista para `partnersStore.savePartner` o errores exactos por campo.
 * @satisfies RF-29, RNF-06
 */
export function validatePartnerFormDraft(draft: PartnerFormDraft): PartnerFormValidationResult {
  const cleanName = draft.name.trim();
  if (cleanName.length < PARTNER_NAME_MIN_LENGTH || cleanName.length > PARTNER_NAME_MAX_LENGTH) {
    return failFields(UI_VALIDATION_MESSAGES.partnerNameLength, {
      name: UI_VALIDATION_MESSAGES.partnerNameLength,
    });
  }
  const commissionBps = resolveCommissionBps(draft);
  if (commissionBps === null) {
    const isEmpty = draft.commissionRaw.trim().length === 0;
    const msg = isEmpty
      ? UI_VALIDATION_MESSAGES.missingField('porcentaje de comisión')
      : UI_VALIDATION_MESSAGES.invalidCommissionPercent;
    return failFields(msg, { commission: msg });
  }
  const optionalErrors = validatePartnerOptionalFields(draft);
  const firstOptionalError = Object.values(optionalErrors)[0];
  if (firstOptionalError) {
    return failFields(firstOptionalError, optionalErrors);
  }

  const shared = {
    name: cleanName,
    businessModel: draft.businessModel,
    defaultCommissionBps: commissionBps,
    contactName: normalizeOptionalText(draft.contactName),
    contactPhone: normalizeOptionalText(draft.contactPhone),
    address: normalizeOptionalText(draft.address),
    notes: normalizeOptionalText(draft.notes),
    isActive: draft.isActive,
  };

  if (draft.partnerId) {
    return { valid: true, request: { mode: 'update', partnerId: draft.partnerId, patch: shared } };
  }
  return { valid: true, request: { mode: 'create', input: shared } };
}

/**
 * Valida cantidades vendidas, saldo disponible, comisión y método de cobro de una liquidación.
 *
 * @param input - Renglones y cabecera del borrador de liquidación.
 * @returns Datos normalizados para `settleConsignment` o errores inline específicos.
 * @satisfies RF-30, RNF-06
 */
export function validateSettlementDraft(
  input: SettlementDraftValidationInput,
): SettlementValidationResult {
  const selected = input.items.filter((item) => item.quantitySold > 0);
  if (selected.length === 0) {
    return failFields(UI_VALIDATION_MESSAGES.emptySettlementItems, {
      items: UI_VALIDATION_MESSAGES.emptySettlementItems,
    });
  }
  for (const item of selected) {
    if (item.quantitySold > item.maxAvailable) {
      const msg = UI_VALIDATION_MESSAGES.exceedsConsignmentStock(item.maxAvailable);
      return failFields(msg, { [`qty-${item.variantId}`]: msg });
    }
  }
  const commissionBps = parsePercentToBps(input.commissionRaw);
  if (commissionBps === null) {
    return failFields(UI_VALIDATION_MESSAGES.invalidCommissionPercent, {
      commission: UI_VALIDATION_MESSAGES.invalidCommissionPercent,
    });
  }
  const method = input.paymentMethodCode.trim();
  if (method !== 'cash' && method !== 'transfer' && method !== 'terminal') {
    return failFields(UI_VALIDATION_MESSAGES.missingPaymentMethod, {
      paymentMethod: UI_VALIDATION_MESSAGES.missingPaymentMethod,
    });
  }
  return {
    valid: true,
    commissionBps,
    paymentMethodCode: method,
    selectedItems: selected.map((item) => ({
      variantId: item.variantId,
      quantitySold: item.quantitySold,
    })),
  };
}
