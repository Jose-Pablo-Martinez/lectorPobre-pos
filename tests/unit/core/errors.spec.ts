/**
 * @file errors.spec.ts
 * @description Pruebas unitarias del catálogo cerrado de 19 códigos `AppErrorCode`, clase `AppError`
 * y constantes inmutables de dominio.
 * @satisfies RF-01..RF-38, RNF-06, RNF-07
 */
import { describe, expect, it } from 'vitest';
import {
  APP_ERROR_CODES,
  AppError,
  CSV_IMPORT_ACTIONS,
  CSV_IMPORT_MODES,
  DISCOUNT_KINDS,
  DISCOUNT_SOURCE_TYPES,
  INVENTORY_NOTE_SOURCES,
  INVENTORY_NOTE_TYPES,
  MOVEMENT_TYPES,
  PARTNER_BUSINESS_MODELS,
  PAYMENT_METHOD_CODES,
  PRODUCT_SCOPES,
  PROMO_SCOPE_TYPES,
  PROMO_TARGET_TYPES,
  PROMO_TYPES,
  STOCK_STATUSES,
  TICKET_STATUSES,
  WHOLESALE_PAYMENT_STATUSES,
  WORK_SESSION_STATUSES,
  WORK_SESSION_TYPES,
  isAppError,
  isAppErrorCode,
} from '@/core/domain';

describe('errors — catálogo cerrado de 19 códigos y constantes de dominio', () => {
  it('expone exactamente los 19 códigos oficiales de ERS v1.5 §2.7.4 sin duplicados', () => {
    expect(APP_ERROR_CODES).toHaveLength(19);
    expect(new Set(APP_ERROR_CODES).size).toBe(19);
    expect(APP_ERROR_CODES).toContain('PROMOTION_NOT_FOUND');
    expect(APP_ERROR_CODES).toContain('INVALID_PROMOTION_RULE');
    expect(APP_ERROR_CODES).toContain('INSUFFICIENT_CONSIGNMENT_STOCK');
  });

  it('construye AppError preservando code, mensaje en español y cause opcional', () => {
    const rawCause = new Error('SQLITE_CONSTRAINT');

    const withoutCause = new AppError('EMPTY_TICKET', 'El ticket no tiene artículos.');
    const withCause = new AppError('MIGRATION_FAILED', 'Fallo al migrar esquema.', rawCause);

    expect(withoutCause).toBeInstanceOf(Error);
    expect(withoutCause.name).toBe('AppError');
    expect(withoutCause.code).toBe('EMPTY_TICKET');
    expect(withoutCause.message).toBe('El ticket no tiene artículos.');
    expect(withoutCause.cause).toBeUndefined();
    expect(isAppError(withoutCause)).toBe(true);
    expect(withCause.cause).toBe(rawCause);
    expect(isAppError(rawCause)).toBe(false);
    expect(isAppError('EMPTY_TICKET')).toBe(false);
  });

  it('valida códigos de error y catálogos alineados con las restricciones SQLite 3FN', () => {
    expect(isAppErrorCode('INSUFFICIENT_STOCK')).toBe(true);
    expect(isAppErrorCode('UNKNOWN_ERROR')).toBe(false);
    expect(MOVEMENT_TYPES).toHaveLength(10);
    expect(PRODUCT_SCOPES).toEqual(['web_sync', 'pos_only']);
    expect(STOCK_STATUSES).toEqual(['out_of_stock', 'low_stock', 'available']);
    expect(PAYMENT_METHOD_CODES).toEqual(['cash', 'transfer', 'terminal']);
    expect(TICKET_STATUSES).toEqual(['draft', 'confirmed', 'cancelled']);
    expect(DISCOUNT_SOURCE_TYPES).toHaveLength(4);
    expect(DISCOUNT_KINDS).toHaveLength(5);
    expect(PROMO_TYPES).toHaveLength(5);
    expect(PROMO_SCOPE_TYPES).toHaveLength(6);
    expect(PROMO_TARGET_TYPES).toHaveLength(4);
    expect(WORK_SESSION_TYPES).toHaveLength(6);
    expect(WORK_SESSION_STATUSES).toEqual(['active', 'closed']);
    expect(PARTNER_BUSINESS_MODELS).toEqual(['consignment', 'wholesale', 'both']);
    expect(INVENTORY_NOTE_TYPES).toHaveLength(4);
    expect(INVENTORY_NOTE_SOURCES).toEqual(['manual', 'csv_delta']);
    expect(WHOLESALE_PAYMENT_STATUSES).toEqual(['not_applicable', 'pending', 'paid']);
    expect(CSV_IMPORT_MODES).toEqual(['set', 'delta']);
    expect(CSV_IMPORT_ACTIONS).toHaveLength(4);
  });
});
