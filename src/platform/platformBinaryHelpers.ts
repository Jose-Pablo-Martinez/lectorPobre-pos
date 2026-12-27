/**
 * @file platformBinaryHelpers.ts
 * @description Utilidades binarias, de validación SQLite y de saneamiento de rutas compartidas
 * entre los adaptadores de plataforma Capacitor 8 y Web para evitar duplicación (CPD < 1 %).
 * @satisfies RF-04, RF-16, RF-24, RF-25, RNF-03, RNF-05, RNF-07, RNF-10
 */
import { AppError } from '@/core/domain';

/** Cabecera mágica obligatoria de 16 bytes en todo archivo SQLite 3 válido. */
export const SQLITE_HEADER_MAGIC = 'SQLite format 3\0';

/** Dimensión máxima permitida para miniaturas y fotos locales cacheadas (sin BLOBs en SQLite). */
export const MAX_THUMBNAIL_DIMENSION_PX = 240;

/** Dimensión máxima nítida para el código QR offline de transferencia bancaria (`RF-36`). */
export const MAX_QR_DIMENSION_PX = 512;

/**
 * Resuelve el límite de tamaño adecuado según la clave de caché (`transfer_qr` usa `512 px`
 * para mantener lectura confiable por apps bancarias; catálogo conserva `240 px`).
 *
 * @param cacheKey - Identificador lógico del recurso a guardar.
 * @returns Lado mayor máximo en píxeles (`512` o `240`).
 * @satisfies RF-36, RNF-03
 */
export function resolveImageMaxDimensionPx(cacheKey: string): number {
  return cacheKey.includes('transfer_qr') ? MAX_QR_DIMENSION_PX : MAX_THUMBNAIL_DIMENSION_PX;
}

const EXPECTED_HEADER_BYTES = Array.from(SQLITE_HEADER_MAGIC, (char) => char.codePointAt(0) ?? 0);
const BASE64_CHUNK_SIZE = 0x8000;
const SAFE_SEGMENT_CHARS = new Set(
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-',
);

/**
 * Comprueba que un buffer binario comienza exactamente con la firma `SQLite format 3\0`.
 *
 * @param bytes - Bytes crudos del archivo de respaldo candidato.
 * @returns `true` cuando los primeros 16 bytes coinciden con el formato SQLite 3.
 * @satisfies RF-25, RNF-07
 */
export function hasValidSqliteHeader(bytes: Uint8Array): boolean {
  if (bytes.length < EXPECTED_HEADER_BYTES.length) {
    return false;
  }
  return EXPECTED_HEADER_BYTES.every((expectedByte, index) => bytes[index] === expectedByte);
}

/**
 * Convierte un arreglo `Uint8Array` a Base64 estándar en navegador y entorno Node.
 *
 * @param bytes - Datos binarios a codificar.
 * @returns Representación Base64 sin saltos de línea.
 * @satisfies RF-24, RF-25
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    const chunks: string[] = [];
    for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_SIZE) {
      const slice = bytes.subarray(offset, offset + BASE64_CHUNK_SIZE);
      chunks.push(String.fromCodePoint(...slice));
    }
    return btoa(chunks.join(''));
  }
  return Buffer.from(bytes).toString('base64');
}

/**
 * Decodifica una cadena Base64 (con o sin prefijo `data:...;base64,`) a `Uint8Array`.
 *
 * @param base64 - Contenido codificado en Base64.
 * @returns Bytes decodificados.
 * @satisfies RF-24, RF-25
 */
export function base64ToUint8Array(base64: string): Uint8Array {
  const commaIndex = base64.indexOf(',');
  const rawPayload = commaIndex >= 0 ? base64.slice(commaIndex + 1) : base64;
  // Android `Base64.DEFAULT` inserta saltos de línea cada 76 caracteres; se limpian linealmente.
  const payload = rawPayload.replaceAll('\n', '').replaceAll('\r', '').trim();
  if (typeof atob === 'function') {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.codePointAt(index) ?? 0;
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(payload, 'base64'));
}

/**
 * Sanea un nombre de archivo o `cacheKey` en tiempo lineal (sin regex con backtracking `S5852`)
 * conservando únicamente caracteres seguros para rutas locales.
 *
 * @param value - Segmento original provisto por el usuario o dominio.
 * @param fallback - Nombre seguro por defecto cuando el resultado queda vacío.
 * @returns Segmento apto para escritura en filesystem local.
 * @satisfies RNF-05
 */
export function sanitizePathSegment(value: string, fallback: string): string {
  const chars: string[] = [];
  for (const char of value.trim()) {
    chars.push(SAFE_SEGMENT_CHARS.has(char) ? char : '_');
  }
  const normalized = chars.join('').replaceAll('..', '_');
  if (normalized.length === 0 || normalized === '.' || normalized === '_') {
    return fallback;
  }
  return normalized;
}

/**
 * Valida que la versión de esquema SQLite (`PRAGMA user_version`) sea un entero seguro no negativo.
 *
 * @param version - Número de versión a asignar.
 * @throws {AppError} `MIGRATION_FAILED` si la versión no es un entero seguro `>= 0`.
 * @satisfies RNF-07
 */
export function assertValidUserVersionInteger(version: number): void {
  if (!Number.isSafeInteger(version) || version < 0) {
    throw new AppError(
      'MIGRATION_FAILED',
      `Versión de esquema SQLite inválida: ${String(version)}.`,
    );
  }
}

/**
 * Extrae un mensaje legible desde un error desconocido sin invocar `String(unknown)` (`S6551`).
 *
 * @param error - Valor capturado en un bloque `catch`.
 * @returns Mensaje seguro en español o el texto original de la instancia `Error`.
 * @satisfies RNF-05
 */
export function extractErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'Error de plataforma inesperado.';
}

/**
 * Determina si un fallo de la hoja nativa `Share` corresponde a una cancelación del operador.
 *
 * @param error - Error capturado tras invocar la compartición nativa o Web Share API.
 * @returns `true` cuando el operador cerró o canceló la hoja de compartición.
 * @satisfies RF-04, RF-16, RF-24
 */
export function isShareCancelledError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const name = error.name.toLowerCase();
  const message = error.message.toLowerCase();
  return (
    name === 'aborterror' ||
    message.includes('cancel') ||
    message.includes('dismiss') ||
    message.includes('abort')
  );
}
