import { describe, expect, it } from 'vitest';
import { APP_ERROR_CODES, AppError } from '@/core/domain';
import { APP_ERROR_UI_MESSAGES, getUserErrorMessage } from '@/shared/utils/errorMessages';
import {
  buildSafeDocumentFilename,
  buildUtcDayRangeFromLocalDates,
  formatLocalDate,
  formatLocalDateTime,
} from '@/shared/utils/formatDate';
import { formatBpsPercent, formatMoney, formatPriceRange } from '@/shared/utils/formatMoney';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';

describe('Utilidades compartidas de formato MXN, fechas UTC y errores UI', () => {
  it('formatea centavos MXN, tasas bps y rangos de precio de forma consistente', () => {
    expect(formatMoney(125_050)).toBe('$1,250.50');
    expect(formatMoney(-1000)).toBe('-$10.00');
    expect(formatBpsPercent(0)).toBe('0 %');
    expect(formatBpsPercent(500)).toBe('5 %');
    expect(formatBpsPercent(350)).toBe('3.5 %');
    expect(formatBpsPercent(299)).toBe('2.99 %');
    expect(formatBpsPercent(-5)).toBe('0 %');
    expect(formatPriceRange([])).toBe('$0.00');
    expect(formatPriceRange([8500, 8500])).toBe('$85.00');
    expect(formatPriceRange([12000, 8500, 15000])).toBe('Desde $85.00');
  });

  it('formatea marcas ISO-8601 UTC a fecha/hora local legible y devuelve raya en inválidos', () => {
    const sample = '2026-04-15T18:30:00.000Z';
    expect(formatLocalDate(sample)).toMatch(/^\d{2}\/\d{2}\/2026$/);
    expect(formatLocalDateTime(sample)).toMatch(/^\d{2}\/\d{2}\/2026 \d{2}:\d{2}$/);
    expect(formatLocalDate(null)).toBe('—');
    expect(formatLocalDate('   ')).toBe('—');
    expect(formatLocalDate('no-es-fecha')).toBe('—');
    expect(formatLocalDateTime(undefined)).toBe('—');
    expect(formatLocalDateTime('invalida')).toBe('—');

    const range = buildUtcDayRangeFromLocalDates('2026-12-01', '2026-12-10');
    expect(range.fromIso).toBeDefined();
    expect(range.toIso).toBeDefined();
    expect(buildUtcDayRangeFromLocalDates('', '   ')).toEqual({});
    expect(buildUtcDayRangeFromLocalDates('invalida', 'invalida')).toEqual({});

    expect(buildSafeDocumentFilename('entrada', 'ENT-2026-0001')).toBe('entrada-ent-2026-0001.pdf');
    expect(buildSafeDocumentFilename('remision', '  ***  ', 'nota')).toBe('remision-nota.pdf');
    expect(buildSafeDocumentFilename('liquidacion', 'LIQ--2026__09--')).toBe(
      'liquidacion-liq-2026-09.pdf',
    );
  });

  it('cubre exhaustivamente los 19 códigos AppErrorCode y evita filtrar errores técnicos', () => {
    expect(Object.keys(APP_ERROR_UI_MESSAGES).toSorted()).toEqual([...APP_ERROR_CODES].toSorted());
    for (const code of APP_ERROR_CODES) {
      expect(APP_ERROR_UI_MESSAGES[code].length).toBeGreaterThan(8);
      expect(APP_ERROR_UI_MESSAGES[code]).not.toContain('!');
    }

    expect(getUserErrorMessage(new AppError('INSUFFICIENT_STOCK', 'Solo quedan 2 piezas'))).toBe(
      'Solo quedan 2 piezas',
    );
    expect(getUserErrorMessage(new AppError('EMPTY_TICKET', '   '))).toBe(
      APP_ERROR_UI_MESSAGES.EMPTY_TICKET,
    );
    expect(getUserErrorMessage(new Error('SQLITE_CONSTRAINT: raw stack'))).toBe(
      'Ocurrió un problema inesperado al procesar la operación',
    );
    expect(UI_VALIDATION_MESSAGES.missingField('Nombre')).toBe('Falta capturar Nombre');
    expect(UI_VALIDATION_MESSAGES.missingScopeTarget('categoría')).toBe(
      'Falta seleccionar categoría objetivo',
    );
    expect(UI_VALIDATION_MESSAGES.invalidSplitMethods(['Efectivo'])).toBe(
      'Importe no válido en Efectivo',
    );
    expect(UI_VALIDATION_MESSAGES.invalidSplitMethods(['Efectivo', 'Terminal'])).toBe(
      'Importes no válidos en Efectivo, Terminal',
    );
    expect(UI_VALIDATION_MESSAGES.invalidInteger('prioridad')).toContain('entero');
    expect(UI_VALIDATION_MESSAGES.invalidAmount('paquete')).toContain('importe');
    expect(UI_VALIDATION_MESSAGES.invalidPercent).toContain('100 %');
    expect(UI_VALIDATION_MESSAGES.priorityOutOfRange(9999)).toContain('9999');
    expect(UI_VALIDATION_MESSAGES.bundleNotCheaper('$130.00')).toContain('$130.00 MXN');
    expect(UI_VALIDATION_MESSAGES.fixedExceedsTarget('$65.00')).toContain('$65.00 MXN');
    expect(TOAST_DURATION_SHORT_MS).toBe(2200);
    expect(TOAST_MESSAGES.promoCreated).toBe('Promoción creada');
    expect(TOAST_MESSAGES.promoUpdated).toBe('Promoción actualizada');
    expect(TOAST_MESSAGES.promoDeleted).toBe('Promoción eliminada');
    expect(TOAST_MESSAGES.amountCopied).toBe('Monto copiado');
    expect(TOAST_MESSAGES.clabeCopied).toBe('CLABE copiada');
    expect(TOAST_MESSAGES.partnerItemAdded('Pin Luna', 2)).toBe('Pin Luna agregado (2 en la nota)');
    expect(UI_VALIDATION_MESSAGES.exceedsConsignmentStock(1)).toContain('1 pieza');
    expect(UI_VALIDATION_MESSAGES.exceedsConsignmentStock(3)).toContain('3 piezas');
    expect(UI_VALIDATION_MESSAGES.exceedsLocalStock(1)).toContain('1 pieza');
    expect(UI_VALIDATION_MESSAGES.exceedsLocalStock(4)).toContain('4 piezas');
  });
});
