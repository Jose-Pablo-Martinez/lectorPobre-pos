/**
 * @file settingsValidation.ts
 * @description Constantes, presets de comisiones (`RF-35`), validadores puros y nombre de
 * respaldo `lectorpobre-pos-backup-YYYYMMDD-HHmm.db` (`RF-24`, `RF-36`).
 * @satisfies RF-24, RF-25, RF-35, RF-36, RNF-06
 */
import type { PaymentFeeConfig, TransferPaymentInfo } from '@/core/domain';
import {
  calculateCommissionCents,
  formatPlainMxnAmount,
  parseMxnInputToCents,
  roundBpsCents,
} from '@/core/services/money';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';

export const TRANSFER_BANK_MAX_LENGTH = 32;
export const TRANSFER_BENEFICIARY_MAX_LENGTH = 60;
export const TRANSFER_CLABE_LENGTH = 18;
export const MAX_LOW_STOCK_THRESHOLD = 999;

const MAX_PERCENT_BPS = 10_000;
const PERCENT_PATTERN = /^\d{1,3}(?:\.\d{1,2})?$/;
const CLABE_PATTERN = /^\d{18}$/;
const INT_PATTERN = /^\d{1,4}$/;

/** Preset táctil rápido para comisiones de terminal externa (`RF-35`). */
export interface PaymentFeePreset {
  readonly id: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly formulaLabel: string;
  readonly config: PaymentFeeConfig;
}

/** Presets canónicos de comisiones de mercado en México. */
export const PAYMENT_FEE_PRESETS: readonly PaymentFeePreset[] = [
  {
    id: 'flat_5',
    label: '5 % plano',
    shortLabel: '5 % plano',
    formulaLabel: 'Sin cuota fija ni IVA',
    config: { commissionBps: 500, fixedFeeCents: 0, commissionTaxBps: 0 },
  },
  {
    id: 'clip_tap',
    label: 'Clip Tap 2.99 % + $1 + IVA',
    shortLabel: 'Clip Tap',
    formulaLabel: '2.99 % + $1 + IVA',
    config: { commissionBps: 299, fixedFeeCents: 100, commissionTaxBps: 1600 },
  },
  {
    id: 'stripe_mx',
    label: 'Stripe 3.6 % + $3 + IVA',
    shortLabel: 'Stripe',
    formulaLabel: '3.6 % + $3 + IVA',
    config: { commissionBps: 360, fixedFeeCents: 300, commissionTaxBps: 1600 },
  },
];

/** Desglose exacto en centavos MXN de una comisión de terminal (`base` + `IVA`). */
export interface CommissionBreakdown {
  readonly baseCents: number;
  readonly taxCents: number;
  readonly totalCents: number;
}

/** Calcula el desglose legible de comisión e IVA sobre comisión para la vista previa en Ajustes. */
export function calculateCommissionBreakdown(
  amountCents: number,
  config: PaymentFeeConfig,
): CommissionBreakdown {
  if (amountCents === 0) {
    return { baseCents: 0, taxCents: 0, totalCents: 0 };
  }
  const baseCents = roundBpsCents(amountCents, config.commissionBps) + config.fixedFeeCents;
  const taxCents = roundBpsCents(baseCents, config.commissionTaxBps);
  const totalCents = calculateCommissionCents(amountCents, config);
  return { baseCents, taxCents, totalCents };
}

/** Convierte una cadena porcentual (`"2.99"`) a basis points (`299`). */
export function parsePercentToBps(raw: string): number | null {
  const clean = raw.trim().replace(',', '.');
  if (clean.length === 0) {
    return 0;
  }
  if (!PERCENT_PATTERN.test(clean)) {
    return null;
  }
  const bps = Math.round(Number(clean) * 100);
  return Number.isSafeInteger(bps) && bps >= 0 && bps <= MAX_PERCENT_BPS ? bps : null;
}

/** Convierte basis points (`299` o `500`) a cadena editable (`"2.99"` o `"5"`). */
export function formatBpsToInput(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) {
    return '0';
  }
  return bps % 100 === 0 ? String(bps / 100) : (bps / 100).toFixed(2);
}

/** Valida el umbral global de existencias bajas (`0..999`). */
export function validateLowStockInput(raw: string): number | null {
  const clean = raw.trim();
  if (!INT_PATTERN.test(clean)) {
    return null;
  }
  const parsed = Number(clean);
  return Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= MAX_LOW_STOCK_THRESHOLD
    ? parsed
    : null;
}

/** Valida los campos de comisión de terminal (`%`, cuota fija MXN, IVA `%`). */
export function validatePaymentFeeDraft(draft: {
  readonly commissionPercentRaw: string;
  readonly fixedFeeRaw: string;
  readonly taxPercentRaw: string;
}):
  | { readonly valid: true; readonly config: PaymentFeeConfig }
  | {
      readonly valid: false;
      readonly message: string;
      readonly invalidFields: ReadonlySet<string>;
      readonly fieldErrors: Readonly<Record<string, string>>;
    } {
  const invalidFields = new Set<string>();
  const fieldErrors: Record<string, string> = {};

  const commissionBps = parsePercentToBps(draft.commissionPercentRaw);
  if (commissionBps === null) {
    invalidFields.add('commissionPercent');
    fieldErrors.commissionPercent = UI_VALIDATION_MESSAGES.invalidFeePercent;
  }

  let fixedFeeCents: number | null = 0;
  const fixedRaw = draft.fixedFeeRaw.trim();
  if (fixedRaw.length > 0) {
    try {
      fixedFeeCents = parseMxnInputToCents(fixedRaw);
    } catch {
      fixedFeeCents = null;
    }
  }
  if (fixedFeeCents === null || fixedFeeCents < 0) {
    invalidFields.add('fixedFee');
    fieldErrors.fixedFee = UI_VALIDATION_MESSAGES.invalidFixedFee;
  }

  const commissionTaxBps = parsePercentToBps(draft.taxPercentRaw);
  if (commissionTaxBps === null) {
    invalidFields.add('taxPercent');
    fieldErrors.taxPercent = UI_VALIDATION_MESSAGES.invalidTaxPercent;
  }

  if (invalidFields.size > 0) {
    const firstMessage = Object.values(fieldErrors)[0] ?? UI_VALIDATION_MESSAGES.invalidFeePercent;
    return { valid: false, message: firstMessage, invalidFields, fieldErrors };
  }

  return {
    valid: true,
    config: {
      commissionBps: commissionBps!,
      fixedFeeCents: fixedFeeCents!,
      commissionTaxBps: commissionTaxBps!,
    },
  };
}

/** Valida los campos bancarios de transferencia offline (`CLABE` vacía o 18 dígitos exactos). */
export function validateTransferFormDraft(
  info: Pick<TransferPaymentInfo, 'bankName' | 'beneficiary' | 'clabe'>,
):
  | { readonly valid: true; readonly bankName: string; readonly beneficiary: string; readonly clabe: string }
  | {
      readonly valid: false;
      readonly message: string;
      readonly invalidFields: ReadonlySet<string>;
      readonly fieldErrors: Readonly<Record<string, string>>;
    } {
  const cleanClabe = info.clabe.replaceAll(/\s+/g, '');
  const cleanBank = info.bankName.trim();
  const cleanBeneficiary = info.beneficiary.trim();
  const invalidFields = new Set<string>();
  const fieldErrors: Record<string, string> = {};

  if (cleanBank.length > TRANSFER_BANK_MAX_LENGTH) {
    invalidFields.add('bankName');
    fieldErrors.bankName = UI_VALIDATION_MESSAGES.textTooLong('banco', TRANSFER_BANK_MAX_LENGTH);
  }
  if (cleanBeneficiary.length > TRANSFER_BENEFICIARY_MAX_LENGTH) {
    invalidFields.add('beneficiary');
    fieldErrors.beneficiary = UI_VALIDATION_MESSAGES.textTooLong(
      'beneficiario',
      TRANSFER_BENEFICIARY_MAX_LENGTH,
    );
  }
  if (cleanClabe.length > 0 && !CLABE_PATTERN.test(cleanClabe)) {
    invalidFields.add('clabe');
    fieldErrors.clabe = UI_VALIDATION_MESSAGES.invalidClabeDigits;
  }
  if (invalidFields.size > 0) {
    const firstMessage = Object.values(fieldErrors)[0] ?? UI_VALIDATION_MESSAGES.invalidClabeDigits;
    return { valid: false, message: firstMessage, invalidFields, fieldErrors };
  }
  return {
    valid: true,
    bankName: cleanBank,
    beneficiary: cleanBeneficiary,
    clabe: cleanClabe,
  };
}

/** Formatea una cuota fija en centavos para el input de comisión (`""` si es `0`). */
export function formatFeeCentsInput(cents: number): string {
  return cents > 0 ? formatPlainMxnAmount(cents) : '0.00';
}

/**
 * Genera el nombre único del respaldo SQLite `lectorpobre-pos-backup-YYYYMMDD-HHmm.db` (`RF-24`).
 *
 * @param nowIso - Marca temporal ISO-8601 UTC proveniente de `IClock`.
 * @returns Nombre de archivo seguro para exportación/compartición.
 * @satisfies RF-24
 */
export function buildBackupFilename(nowIso: string): string {
  const datePart = nowIso.slice(0, 10).replaceAll('-', '');
  const timePart = nowIso.slice(11, 16).replaceAll(':', '');
  if (/^\d{8}$/.test(datePart) && /^\d{4}$/.test(timePart)) {
    return `lectorpobre-pos-backup-${datePart}-${timePart}.db`;
  }
  return 'lectorpobre-pos-backup.db';
}
