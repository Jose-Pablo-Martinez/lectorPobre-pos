/**
 * @file settingsHelpers.spec.ts
 * @description Pruebas unitarias puras de `settingsValidation.ts`: presets de comisiones,
 * parseo de porcentajes a `bps`, validación de umbral, CLABE 18 dígitos y nombre `.db`.
 * @satisfies RF-24, RF-35, RF-36, RNF-06
 */
import { describe, expect, it } from 'vitest';
import {
  PAYMENT_FEE_PRESETS,
  buildBackupFilename,
  calculateCommissionBreakdown,
  formatBpsToInput,
  formatFeeCentsInput,
  parsePercentToBps,
  validateLowStockInput,
  validatePaymentFeeDraft,
  validateTransferFormDraft,
} from '@/modules/settings/utils/settingsValidation';

describe('settingsValidation', () => {
  it('cubre presets, conversión bps, umbral y nombre de respaldo .db', () => {
    expect(PAYMENT_FEE_PRESETS).toHaveLength(3);
    expect(PAYMENT_FEE_PRESETS[0]?.shortLabel).toBe('5 % plano');
    expect(calculateCommissionBreakdown(0, { commissionBps: 500, fixedFeeCents: 100, commissionTaxBps: 1600 })).toEqual({
      baseCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
    expect(calculateCommissionBreakdown(10_000, { commissionBps: 500, fixedFeeCents: 0, commissionTaxBps: 1600 })).toEqual({
      baseCents: 500,
      taxCents: 80,
      totalCents: 580,
    });
    expect(parsePercentToBps('')).toBe(0);
    expect(parsePercentToBps('2.99')).toBe(299);
    expect(parsePercentToBps('101')).toBeNull();
    expect(parsePercentToBps('abc')).toBeNull();
    expect(formatBpsToInput(0)).toBe('0');
    expect(formatBpsToInput(500)).toBe('5');
    expect(formatBpsToInput(299)).toBe('2.99');
    expect(formatFeeCentsInput(0)).toBe('0.00');
    expect(formatFeeCentsInput(300)).toBe('3.00');

    expect(validateLowStockInput('0')).toBe(0);
    expect(validateLowStockInput('12')).toBe(12);
    expect(validateLowStockInput('1000')).toBeNull();
    expect(validateLowStockInput('-1')).toBeNull();

    expect(buildBackupFilename('2026-12-23T14:35:00.000Z')).toBe(
      'lectorpobre-pos-backup-20261223-1435.db',
    );
    expect(buildBackupFilename('bad')).toBe('lectorpobre-pos-backup.db');
  });

  it('valida tarifas de terminal y CLABE de 18 dígitos', () => {
    const invalidFees = validatePaymentFeeDraft({
      commissionPercentRaw: 'bad',
      fixedFeeRaw: 'bad',
      taxPercentRaw: '150',
    });
    expect(invalidFees.valid).toBe(false);
    if (!invalidFees.valid) {
      expect(invalidFees.invalidFields.size).toBe(3);
    }

    const validFees = validatePaymentFeeDraft({
      commissionPercentRaw: '2.99',
      fixedFeeRaw: '1.00',
      taxPercentRaw: '16',
    });
    expect(validFees).toEqual({
      valid: true,
      config: { commissionBps: 299, fixedFeeCents: 100, commissionTaxBps: 1600 },
    });

    expect(
      validateTransferFormDraft({ bankName: 'BBVA', beneficiary: 'LP', clabe: '1234' }).valid,
    ).toBe(false);
    expect(
      validateTransferFormDraft({
        bankName: ' BBVA ',
        beneficiary: ' Lector Pobre ',
        clabe: '012 180 01234567890 1',
      }),
    ).toEqual({
      valid: true,
      bankName: 'BBVA',
      beneficiary: 'Lector Pobre',
      clabe: '012180012345678901',
    });

    const tooLongTransfer = validateTransferFormDraft({
      bankName: 'B'.repeat(33),
      beneficiary: 'N'.repeat(61),
      clabe: '012180012345678901',
    });
    expect(tooLongTransfer.valid).toBe(false);
    if (!tooLongTransfer.valid) {
      expect(tooLongTransfer.invalidFields.has('bankName')).toBe(true);
      expect(tooLongTransfer.invalidFields.has('beneficiary')).toBe(true);
    }
  });
});
