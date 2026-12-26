/**
 * @file sessionHelpers.spec.ts
 * @description Pruebas unitarias de `sessionFormatters.ts` y `sessionValidation.ts` cubriendo
 * etiquetas, parseo MXN, retención de 60 días, nombres PDF seguros y validaciones por campo.
 * @satisfies RF-16, RF-17, RF-20, RF-21, RF-23, RF-37, RNF-06
 */
import { describe, expect, it } from 'vitest';
import {
  SESSION_PAYMENT_METHOD_LABELS,
  SESSION_TYPE_LABELS,
  TICKET_STATUS_LABELS,
  buildTicketPdfFilename,
  formatCentsForInput,
  formatTicketPaymentLabel,
  getRemainingRetentionDays,
  isWithinRetentionPeriod,
  parseNonNegativeMxnCents,
  parseOptionalMxnCents,
} from '@/modules/sessions/utils/sessionFormatters';
import {
  SESSION_NAME_MAX_LENGTH,
  validateSessionMetadataDraft,
} from '@/modules/sessions/utils/sessionValidation';

describe('sessionFormatters', () => {
  it('cubre etiquetas, resumen de pago único/mixto, parseo MXN y nombres PDF seguros', () => {
    expect(Object.keys(SESSION_TYPE_LABELS)).toHaveLength(6);
    expect(SESSION_TYPE_LABELS.workshop).toBe('Tienda');
    expect(SESSION_TYPE_LABELS.tsunami).toBe('Tsunami');
    expect(SESSION_TYPE_LABELS.filey).toBe('FILEY');
    expect(SESSION_NAME_MAX_LENGTH).toBe(48);
    expect(Object.keys(TICKET_STATUS_LABELS)).toHaveLength(3);
    expect(Object.keys(SESSION_PAYMENT_METHOD_LABELS)).toHaveLength(3);

    expect(formatTicketPaymentLabel([])).toBe('Sin registro');
    expect(formatTicketPaymentLabel([{ paymentMethodCode: 'terminal' }])).toBe('Terminal');
    expect(
      formatTicketPaymentLabel([
        { paymentMethodCode: 'cash' },
        { paymentMethodCode: 'transfer' },
      ]),
    ).toBe('Pago mixto (2 métodos)');

    expect(parseNonNegativeMxnCents('')).toBe(0);
    expect(parseNonNegativeMxnCents('500.50')).toBe(50050);
    expect(parseNonNegativeMxnCents('invalido')).toBeNull();

    expect(parseOptionalMxnCents('')).toEqual({ ok: true, value: null });
    expect(parseOptionalMxnCents('250')).toEqual({ ok: true, value: 25000 });
    expect(parseOptionalMxnCents('abc')).toEqual({ ok: false });

    expect(formatCentsForInput(0)).toBe('');
    expect(formatCentsForInput(-5)).toBe('');
    expect(formatCentsForInput(50000)).toBe('500.00');

    expect(buildTicketPdfFilename('LP-20261223-0009')).toBe('ticket-lp-20261223-0009.pdf');
    expect(buildTicketPdfFilename('***')).toBe('ticket-venta.pdf');
  });

  it('evalúa vigencia y días restantes del periodo de retención de 60 días', () => {
    const now = '2026-12-23T12:00:00.000Z';
    const future = '2027-01-02T12:00:00.000Z';
    const past = '2026-12-01T12:00:00.000Z';

    expect(isWithinRetentionPeriod(null, now)).toBe(false);
    expect(isWithinRetentionPeriod('bad', now)).toBe(false);
    expect(isWithinRetentionPeriod(past, now)).toBe(false);
    expect(isWithinRetentionPeriod(future, now)).toBe(true);

    expect(getRemainingRetentionDays(null, now)).toBe(0);
    expect(getRemainingRetentionDays('bad', now)).toBe(0);
    expect(getRemainingRetentionDays(past, now)).toBe(0);
    expect(getRemainingRetentionDays(future, now)).toBe(10);
  });
});

describe('sessionValidation', () => {
  it('valida nombre y fondo inicial MXN devolviendo errores por campo', () => {
    const invalidBoth = validateSessionMetadataDraft({
      name: 'a',
      sessionType: 'bazar',
      location: 'Mérida',
      openingFloatRaw: 'xyz',
    });
    expect(invalidBoth.valid).toBe(false);
    if (!invalidBoth.valid) {
      expect(invalidBoth.invalidFields.has('name')).toBe(true);
      expect(invalidBoth.invalidFields.has('openingFloat')).toBe(true);
    }

    const invalidFloat = validateSessionMetadataDraft({
      name: 'Bazar Domingo',
      sessionType: 'bazar',
      location: '',
      openingFloatRaw: '-10',
    });
    expect(invalidFloat.valid).toBe(false);

    const valid = validateSessionMetadataDraft({
      name: '  Lucha Libre Nocturna  ',
      sessionType: 'lucha_libre',
      location: '  Arena Mérida  ',
      openingFloatRaw: '500.00',
    });
    expect(valid).toEqual({
      valid: true,
      name: 'Lucha Libre Nocturna',
      sessionType: 'lucha_libre',
      location: 'Arena Mérida',
      openingCashFloatCents: 50000,
    });

    const tooLongLocation = validateSessionMetadataDraft({
      name: 'Bazar Domingo',
      sessionType: 'bazar',
      location: 'L'.repeat(61),
      openingFloatRaw: '100',
    });
    expect(tooLongLocation.valid).toBe(false);
    if (!tooLongLocation.valid) {
      expect(tooLongLocation.invalidFields.has('location')).toBe(true);
    }
  });
});
