/**
 * @file partnerHelpers.spec.ts
 * @description Pruebas unitarias de `partnerFormatters.ts` y `partnerFormValidation.ts`
 * cubriendo etiquetas, porcentajes/bps, precios mayoreo opcionales, nombres PDF y validaciones.
 * @satisfies RF-29, RF-30, RF-31, RNF-06
 */
import { describe, expect, it } from 'vitest';
import type { PartnerLocation } from '@/core/domain';
import {
  PARTNER_MODEL_LABELS,
  PARTNER_NOTE_TYPE_LABELS,
  buildRemissionPdfFilename,
  buildSettlementPdfFilename,
  canPartnerUseConsignment,
  canPartnerUseWholesale,
  formatBpsForPercentInput,
  parseOptionalWholesalePriceCents,
  parsePercentToBps,
} from '@/modules/partners/utils/partnerFormatters';
import {
  createEmptyPartnerDraft,
  createPartnerDraftFromEntity,
  validatePartnerFormDraft,
  validateSettlementDraft,
} from '@/modules/partners/utils/partnerFormValidation';

function makePartner(overrides?: Partial<PartnerLocation>): PartnerLocation {
  const now = '2026-12-22T12:00:00.000Z';
  return {
    id: 'par-1',
    name: 'Casa Esmeralda',
    businessModel: 'both',
    defaultCommissionBps: 2000,
    contactName: 'Sofía',
    contactPhone: '9991112233',
    address: 'Centro',
    notes: 'Notas',
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('partnerFormatters', () => {
  it('cubre etiquetas, capacidades por modelo, porcentajes, precios y nombres PDF', () => {
    expect(Object.keys(PARTNER_MODEL_LABELS)).toHaveLength(3);
    expect(PARTNER_MODEL_LABELS.wholesale).toBe('Confirmar compra');
    expect(PARTNER_NOTE_TYPE_LABELS.partner_wholesale_out).toBe('Confirmar compra');
    expect(Object.keys(PARTNER_NOTE_TYPE_LABELS)).toHaveLength(4);
    expect(canPartnerUseConsignment('consignment')).toBe(true);
    expect(canPartnerUseConsignment('both')).toBe(true);
    expect(canPartnerUseConsignment('wholesale')).toBe(false);
    expect(canPartnerUseWholesale('wholesale')).toBe(true);
    expect(canPartnerUseWholesale('consignment')).toBe(false);

    expect(formatBpsForPercentInput(2000)).toBe('20');
    expect(formatBpsForPercentInput(2550)).toBe('25.5');
    expect(formatBpsForPercentInput(-1)).toBe('0');

    expect(parsePercentToBps('20')).toBe(2000);
    expect(parsePercentToBps('12.5')).toBe(1250);
    expect(parsePercentToBps('101')).toBeNull();
    expect(parsePercentToBps('abc')).toBeNull();

    expect(parseOptionalWholesalePriceCents('')).toEqual({ ok: true, value: undefined });
    expect(parseOptionalWholesalePriceCents('75.50')).toEqual({ ok: true, value: 7550 });
    expect(parseOptionalWholesalePriceCents('1,200')).toEqual({ ok: true, value: 120000 });
    expect(parseOptionalWholesalePriceCents('bad')).toEqual({ ok: false });
    expect(parseOptionalWholesalePriceCents('9999999')).toEqual({ ok: false });

    expect(buildRemissionPdfFilename('REM-20261222-0001')).toBe('remision-rem-20261222-0001.pdf');
    expect(buildSettlementPdfFilename('LIQ-20261222-0001')).toBe(
      'liquidacion-liq-20261222-0001.pdf',
    );
    expect(buildRemissionPdfFilename('***')).toBe('remision-nota.pdf');
  });
});

describe('partnerFormValidation', () => {
  it('valida alta y edición de aliados comerciales incluyendo wholesale sin comisión', () => {
    const empty = createEmptyPartnerDraft();
    expect(validatePartnerFormDraft(empty).valid).toBe(false);

    const missingCommission = validatePartnerFormDraft({
      ...empty,
      name: 'Casa Esmeralda',
      businessModel: 'consignment',
      commissionRaw: '',
    });
    expect(missingCommission.valid).toBe(false);

    const badCommission = validatePartnerFormDraft({
      ...empty,
      name: 'Casa Esmeralda',
      businessModel: 'consignment',
      commissionRaw: '150',
    });
    expect(badCommission.valid).toBe(false);

    const tooLongName = validatePartnerFormDraft({
      ...empty,
      name: 'A'.repeat(25),
      businessModel: 'wholesale',
    });
    expect(tooLongName.valid).toBe(false);
    if (!tooLongName.valid) {
      expect(tooLongName.message).toBe('El nombre del aliado debe tener entre 2 y 24 caracteres');
    }

    const maxValidName = validatePartnerFormDraft({
      ...empty,
      name: 'A'.repeat(24),
      businessModel: 'wholesale',
    });
    expect(maxValidName.valid).toBe(true);

    const wholesaleValid = validatePartnerFormDraft({
      ...empty,
      name: 'Tienda Mayoreo',
      businessModel: 'wholesale',
      commissionRaw: '',
    });
    expect(wholesaleValid.valid).toBe(true);
    if (wholesaleValid.valid && wholesaleValid.request.mode === 'create') {
      expect(wholesaleValid.request.input.defaultCommissionBps).toBe(0);
    }

    const hydrated = createPartnerDraftFromEntity(makePartner());
    const editValid = validatePartnerFormDraft(hydrated);
    expect(editValid.valid).toBe(true);
    if (editValid.valid) {
      expect(editValid.request.mode).toBe('update');
    }

    expect(
      createPartnerDraftFromEntity(makePartner({ businessModel: 'wholesale', contactName: null }))
        .commissionRaw,
    ).toBe('');
  });

  it('valida liquidaciones contra lista vacía, exceso de saldo, comisión y método de cobro', () => {
    expect(
      validateSettlementDraft({ items: [], commissionRaw: '20', paymentMethodCode: 'cash' }).valid,
    ).toBe(false);

    expect(
      validateSettlementDraft({
        items: [{ variantId: 'v1', quantitySold: 5, maxAvailable: 3 }],
        commissionRaw: '20',
        paymentMethodCode: 'cash',
      }).valid,
    ).toBe(false);

    expect(
      validateSettlementDraft({
        items: [{ variantId: 'v1', quantitySold: 2, maxAvailable: 3 }],
        commissionRaw: '120',
        paymentMethodCode: 'cash',
      }).valid,
    ).toBe(false);

    expect(
      validateSettlementDraft({
        items: [{ variantId: 'v1', quantitySold: 2, maxAvailable: 3 }],
        commissionRaw: '20',
        paymentMethodCode: '',
      }).valid,
    ).toBe(false);

    const ok = validateSettlementDraft({
      items: [
        { variantId: 'v1', quantitySold: 2, maxAvailable: 3 },
        { variantId: 'v2', quantitySold: 0, maxAvailable: 4 },
      ],
      commissionRaw: '20',
      paymentMethodCode: 'transfer',
    });
    expect(ok).toEqual({
      valid: true,
      commissionBps: 2000,
      paymentMethodCode: 'transfer',
      selectedItems: [{ variantId: 'v1', quantitySold: 2 }],
    });
  });

  it('valida longitudes máximas y formato de teléfono opcional en validatePartnerFormDraft', () => {
    const base = createEmptyPartnerDraft();
    const badPhone = validatePartnerFormDraft({
      ...base,
      name: 'Casa Luz',
      commissionRaw: '15',
      contactPhone: 'abc-tel',
    });
    expect(badPhone.valid).toBe(false);
    if (!badPhone.valid) {
      expect(badPhone.invalidFields.has('contactPhone')).toBe(true);
    }

    const shortPhone = validatePartnerFormDraft({
      ...base,
      name: 'Casa Luz',
      commissionRaw: '15',
      contactPhone: '12345',
    });
    expect(shortPhone.valid).toBe(false);

    const tooLongAll = validatePartnerFormDraft({
      ...base,
      name: 'Casa Luz',
      commissionRaw: '15',
      contactName: 'C'.repeat(49),
      contactPhone: '9'.repeat(19),
      address: 'A'.repeat(101),
      notes: 'N'.repeat(161),
    });
    expect(tooLongAll.valid).toBe(false);
    if (!tooLongAll.valid) {
      expect(tooLongAll.invalidFields.has('contactName')).toBe(true);
      expect(tooLongAll.invalidFields.has('contactPhone')).toBe(true);
      expect(tooLongAll.invalidFields.has('address')).toBe(true);
      expect(tooLongAll.invalidFields.has('notes')).toBe(true);
    }
  });
});
