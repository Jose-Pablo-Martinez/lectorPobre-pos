import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/core/domain';
import {
  MAX_QR_DIMENSION_PX,
  MAX_THUMBNAIL_DIMENSION_PX,
  SQLITE_HEADER_MAGIC,
  assertValidUserVersionInteger,
  base64ToUint8Array,
  extractErrorMessage,
  hasValidSqliteHeader,
  isShareCancelledError,
  resolveImageMaxDimensionPx,
  sanitizePathSegment,
  uint8ArrayToBase64,
} from '@/platform/platformBinaryHelpers';

function buildSqliteHeaderBytes(): Uint8Array {
  return Uint8Array.from(SQLITE_HEADER_MAGIC, (char) => char.codePointAt(0) ?? 0);
}

describe('platformBinaryHelpers — utilidades binarias y saneamiento compartido', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('valida la cabecera SQLite 3 de 16 bytes y rechaza archivos truncados o ajenos', () => {
    const valid = new Uint8Array(32);
    valid.set(buildSqliteHeaderBytes());
    expect(hasValidSqliteHeader(valid)).toBe(true);
    expect(hasValidSqliteHeader(new Uint8Array([1, 2, 3]))).toBe(false);

    const invalid = new Uint8Array(32);
    invalid.set(new TextEncoder().encode('NO_ES_SQLITE_3__'));
    expect(hasValidSqliteHeader(invalid)).toBe(false);
  });

  it('codifica y decodifica Base64 con btoa/atob y respaldo Buffer de Node', () => {
    const original = new Uint8Array([0, 15, 127, 128, 255, 42]);
    const encoded = uint8ArrayToBase64(original);
    expect(base64ToUint8Array(encoded)).toEqual(original);
    expect(base64ToUint8Array(`data:application/octet-stream;base64,${encoded}`)).toEqual(original);
    // Tolerancia a saltos de línea emitidos por android.util.Base64.DEFAULT
    expect(base64ToUint8Array(`${encoded.slice(0, 4)}\r\n${encoded.slice(4)}\n`)).toEqual(original);

    vi.stubGlobal('btoa', undefined);
    vi.stubGlobal('atob', undefined);
    const nodeEncoded = uint8ArrayToBase64(original);
    expect(base64ToUint8Array(nodeEncoded)).toEqual(original);
  });

  it('sanea nombres de archivo y claves de caché eliminando traversal y caracteres inválidos', () => {
    expect(sanitizePathSegment('  mi respaldo (1).db  ', 'fallback.db')).toBe('mi_respaldo__1_.db');
    expect(sanitizePathSegment('../secret/file.csv', 'fallback.csv')).toBe('__secret_file.csv');
    expect(sanitizePathSegment('   ', 'fallback.db')).toBe('fallback.db');
    expect(sanitizePathSegment('.', 'fallback.db')).toBe('fallback.db');
  });

  it('valida enteros seguros no negativos para PRAGMA user_version', () => {
    expect(() => assertValidUserVersionInteger(0)).not.toThrow();
    expect(() => assertValidUserVersionInteger(5)).not.toThrow();
    expect(() => assertValidUserVersionInteger(-1)).toThrowError(AppError);
    expect(() => assertValidUserVersionInteger(1.5)).toThrowError(AppError);
  });

  it('extrae mensajes seguros de errores y detecta cancelación de la hoja Share', () => {
    expect(extractErrorMessage(new Error('Fallo de disco'))).toBe('Fallo de disco');
    expect(extractErrorMessage(new Error('   '))).toBe('Error de plataforma inesperado.');
    expect(extractErrorMessage({ raw: 123 })).toBe('Error de plataforma inesperado.');

    const abortError = new Error('Action aborted');
    abortError.name = 'AbortError';
    expect(isShareCancelledError(abortError)).toBe(true);
    expect(isShareCancelledError(new Error('Share canceled by user'))).toBe(true);
    expect(isShareCancelledError(new Error('Dialog dismissed'))).toBe(true);
    expect(isShareCancelledError(new Error('IO failure'))).toBe(false);
    expect(isShareCancelledError('cancel')).toBe(false);
    expect(resolveImageMaxDimensionPx('transfer_qr')).toBe(MAX_QR_DIMENSION_PX);
    expect(resolveImageMaxDimensionPx('prod-123')).toBe(MAX_THUMBNAIL_DIMENSION_PX);
  });
});
