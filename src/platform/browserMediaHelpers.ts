/**
 * @file browserMediaHelpers.ts
 * @description Utilidades compartidas de selección de archivos vía DOM/SAF, descarga binaria
 * tolerante a modo offline y redimensionamiento de miniaturas (`<= 240×240 px`) reutilizadas
 * por los adaptadores de transferencia Capacitor 8 y Web para evitar duplicación (CPD < 1 %).
 * @satisfies RF-03, RF-25, RF-36, RNF-03, RNF-10
 */
import type { ThumbnailCacheResult, ThumbnailFailureReason } from '@/core/ports';
import {
  buildSanityThumbnailDownloadUrl,
  normalizeRemoteImageUrl,
} from '@/core/services/imageUrl';
import {
  MAX_THUMBNAIL_DIMENSION_PX,
  base64ToUint8Array,
  sanitizePathSegment,
} from './platformBinaryHelpers';

/** Archivo seleccionado vía picker del navegador/WebView (SAF sin permisos amplios). */
export interface SelectedBrowserFile {
  readonly name: string;
  readonly size: number;
  readonly type?: string;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** Dimensiones objetivo escaladas preservando relación de aspecto. */
export interface ScaledDimensions {
  readonly width: number;
  readonly height: number;
}

/** Resultado diagnóstico de descarga HTTP/red de una imagen remota. */
export type ImageBinaryFetchResult =
  | {
      readonly ok: true;
      readonly bytes: Uint8Array;
      readonly contentType: string | null;
    }
  | {
      readonly ok: false;
      readonly reason: Exclude<ThumbnailFailureReason, 'storage_error'>;
      readonly retryable: boolean;
      readonly httpStatus?: number;
      readonly detail: string;
    };

/** Resultado de validación y redimensionamiento de una miniatura descargada. */
export type ImageResizeResult =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly detail: string };

/** Firma inyectable de descarga binaria de un único intento con diagnóstico HTTP/red. */
export type ImageBinaryFetcher = (url: string, timeoutMs: number) => Promise<ImageBinaryFetchResult>;

/** Opciones del pipeline compartido de descarga y cacheo local de miniaturas. */
export interface ThumbnailCachePipelineOptions {
  readonly cacheKey: string;
  readonly remoteUrl: string;
  readonly checkExisting: (safeKey: string) => Promise<string | null>;
  readonly persistBytes: (safeKey: string, bytes: Uint8Array) => Promise<string>;
  readonly fetchOnce?: ImageBinaryFetcher;
  readonly customFetchBytes?: (url: string) => Promise<Uint8Array | null>;
  readonly customResizeBytes?: (bytes: Uint8Array, maxDimensionPx: number) => Promise<Uint8Array>;
  readonly timeoutMs?: number;
  readonly retryDelayMs?: number;
}

/**
 * Calcula las dimensiones finales para encajar una imagen dentro de `maxDimensionPx × maxDimensionPx`
 * sin deformarla ni ampliarla si ya es más pequeña.
 *
 * @param width - Ancho original en píxeles.
 * @param height - Alto original en píxeles.
 * @param maxDimensionPx - Límite máximo de lado mayor (`240` px por defecto).
 * @returns Ancho y alto enteros positivos `>= 1`.
 * @satisfies RNF-03
 */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimensionPx: number = MAX_THUMBNAIL_DIMENSION_PX,
): ScaledDimensions {
  const longestSide = Math.max(width, height, 1);
  const scale = longestSide > maxDimensionPx ? maxDimensionPx / longestSide : 1;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Abre un `<input type="file">` efímero sin solicitar permisos `READ_MEDIA_IMAGES` en Android.
 *
 * @param accept - Lista de tipos MIME o extensiones permitidas.
 * @returns Archivo elegido por el operador o `null` si canceló la selección.
 * @satisfies RF-03, RF-25, RF-36
 */
export function pickBrowserFile(accept: string): Promise<SelectedBrowserFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    const cleanup = (file: SelectedBrowserFile | null): void => {
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => cleanup(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', () => cleanup(null), { once: true });
    document.body.append(input);
    input.click();
  });
}

/** Tiempo máximo de espera por descarga remota de miniatura antes de abortar (`RNF-01`). */
export const DEFAULT_FETCH_TIMEOUT_MS = 12_000;

/** Espera antes de reintentar automáticamente una descarga con error temporal de red. */
export const DEFAULT_FETCH_RETRY_DELAY_MS = 500;

/**
 * Clasifica un código HTTP fallido indicando si conviene ofrecer reintento al operador.
 *
 * @param status - Código de estado HTTP devuelto por el servidor remoto.
 * @returns Bandera `retryable` y mensaje claro en español para el operador.
 * @satisfies RF-03, RNF-03
 */
export function classifyHttpFailure(status: number): {
  readonly retryable: boolean;
  readonly detail: string;
} {
  if (status === 404) {
    return {
      retryable: false,
      detail: 'La imagen no existe en el servidor (HTTP 404). Revisar la URL en el CSV.',
    };
  }
  if (status === 403) {
    return {
      retryable: false,
      detail: 'Acceso denegado a la imagen (HTTP 403). Revisar permisos o la URL en el CSV.',
    };
  }
  if (status === 400 || status === 415) {
    return {
      retryable: false,
      detail: `El servidor rechazó el formato o parámetros de la imagen (HTTP ${status}).`,
    };
  }
  if (status === 429) {
    return {
      retryable: true,
      detail: 'El servidor limitó temporalmente las descargas (HTTP 429). Reintentar más tarde.',
    };
  }
  if (status >= 500) {
    return {
      retryable: true,
      detail: `Error temporal del servidor (HTTP ${status}). Reintentar la descarga.`,
    };
  }
  return {
    retryable: false,
    detail: `El servidor respondió con error HTTP ${status}. Revisar la URL en el CSV.`,
  };
}

/**
 * Indica si el entorno de ejecución reporta ausencia explícita de conectividad (`navigator.onLine === false`).
 *
 * @returns `true` cuando el navegador o WebView informa estado sin conexión.
 * @satisfies RF-03, RNF-03
 */
export function isBrowserOffline(): boolean {
  return globalThis.navigator?.onLine === false;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.message === 'AbortError');
}

/**
 * Valida tipo MIME y longitud mínima (> 0 bytes) de una imagen descargada.
 *
 * @param bytes - Contenido binario descargado.
 * @param contentType - Valor del encabezado `Content-Type`, si el servidor lo envió.
 * @returns Fallo `invalid_content` clasificado o `null` cuando la respuesta es aceptable.
 * @satisfies RF-03, RNF-03
 */
export function validateDownloadedImageContent(
  bytes: Uint8Array,
  contentType: string | null,
): ImageBinaryFetchResult | null {
  const normalizedType = contentType?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  if (
    normalizedType.length > 0 &&
    !normalizedType.startsWith('image/') &&
    normalizedType !== 'application/octet-stream'
  ) {
    return {
      ok: false,
      reason: 'invalid_content',
      retryable: false,
      detail: `La URL respondió con un formato no válido como imagen (${normalizedType}). Revisar el enlace en el CSV.`,
    };
  }
  if (bytes.byteLength === 0) {
    return {
      ok: false,
      reason: 'invalid_content',
      retryable: false,
      detail: 'El archivo descargado está vacío (0 bytes). Revisar el enlace en el CSV.',
    };
  }
  return null;
}

/**
 * Ejecuta un único intento de descarga remota `https:` devolviendo diagnóstico preciso.
 *
 * @param url - Dirección remota `https:`.
 * @param timeoutMs - Límite de espera en milisegundos.
 * @returns Resultado exitoso con bytes o fallo clasificado.
 * @satisfies RF-03, RNF-01, RNF-03
 */
export async function fetchImageBinaryOnce(
  url: string,
  timeoutMs: number = DEFAULT_FETCH_TIMEOUT_MS,
): Promise<ImageBinaryFetchResult> {
  const normalizedUrl = normalizeRemoteImageUrl(url);
  if (!normalizedUrl) {
    return {
      ok: false,
      reason: 'invalid_url',
      retryable: false,
      detail: 'La URL de imagen no es válida o no usa https://.',
    };
  }
  if (isBrowserOffline()) {
    return {
      ok: false,
      reason: 'offline',
      retryable: true,
      detail: 'Sin conexión a internet para descargar la miniatura.',
    };
  }
  let timerId: ReturnType<typeof setTimeout> | null = null;
  try {
    const controller = new AbortController();
    timerId = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(normalizedUrl, { signal: controller.signal });
    if (!response.ok) {
      const classified = classifyHttpFailure(response.status);
      return {
        ok: false,
        reason: 'http_error',
        retryable: classified.retryable,
        httpStatus: response.status,
        detail: classified.detail,
      };
    }
    const contentType = response.headers?.get('content-type') ?? null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    const contentError = validateDownloadedImageContent(bytes, contentType);
    if (contentError) {
      return contentError;
    }
    return { ok: true, bytes, contentType };
  } catch (error) {
    if (isAbortError(error)) {
      return {
        ok: false,
        reason: 'timeout',
        retryable: true,
        detail: `La descarga tardó demasiado (${Math.max(1, Math.round(timeoutMs / 1000))} s). Revisar conexión y reintentar.`,
      };
    }
    if (isBrowserOffline()) {
      return {
        ok: false,
        reason: 'offline',
        retryable: true,
        detail: 'Sin conexión a internet para descargar la miniatura.',
      };
    }
    return {
      ok: false,
      reason: 'http_error',
      retryable: true,
      detail: 'Fallo de red o bloqueo al conectar con la imagen. Revisar conexión y reintentar.',
    };
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  }
}

function sleepMs(delayMs: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });
}

/**
 * Descarga una imagen con hasta 1 reintento automático cuando el error es temporal y hay red.
 *
 * @param url - Dirección remota `https:`.
 * @param options - Timeout y retardo de reintento opcionales.
 * @returns Resultado diagnóstico final.
 * @satisfies RF-03, RNF-01, RNF-03
 */
export async function fetchImageBinaryWithDiagnostics(
  url: string,
  options: {
    readonly timeoutMs?: number;
    readonly retryDelayMs?: number;
    readonly fetchOnce?: ImageBinaryFetcher;
  } = {},
): Promise<ImageBinaryFetchResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_FETCH_RETRY_DELAY_MS;
  const runFetch = options.fetchOnce ?? fetchImageBinaryOnce;
  const firstAttempt = await runFetch(url, timeoutMs);
  if (firstAttempt.ok || !firstAttempt.retryable || isBrowserOffline()) {
    return firstAttempt;
  }
  await sleepMs(retryDelayMs);
  return runFetch(url, timeoutMs);
}

/**
 * Descarga una miniatura intentando primero la transformación compacta de Sanity CDN y,
 * ante HTTP `400`/`415`, recurriendo a la URL `https:` original sin parámetros extra.
 *
 * @param remoteUrl - URL remota original almacenada en catálogo.
 * @param options - Timeout, retardo de reintento y transporte HTTP opcionales.
 * @returns Resultado diagnóstico con bytes listos para validar y redimensionar.
 * @satisfies RF-03, RNF-02, RNF-03
 */
export async function downloadThumbnailWithFallback(
  remoteUrl: string,
  options: {
    readonly timeoutMs?: number;
    readonly retryDelayMs?: number;
    readonly fetchOnce?: ImageBinaryFetcher;
  } = {},
): Promise<ImageBinaryFetchResult> {
  const rawUrl = normalizeRemoteImageUrl(remoteUrl);
  if (!rawUrl) {
    return {
      ok: false,
      reason: 'invalid_url',
      retryable: false,
      detail: 'La URL de imagen no es válida o no usa https://.',
    };
  }
  const preferredUrl = buildSanityThumbnailDownloadUrl(rawUrl) ?? rawUrl;
  const result = await fetchImageBinaryWithDiagnostics(preferredUrl, options);
  if (
    !result.ok &&
    preferredUrl !== rawUrl &&
    (result.httpStatus === 400 || result.httpStatus === 415)
  ) {
    return fetchImageBinaryWithDiagnostics(rawUrl, options);
  }
  return result;
}

/**
 * Descarga bytes remotos con timeout vía `AbortController` devolviendo `null` cuando no hay
 * conexión, vence el plazo o el servidor responde error, evitando bloquear el modo offline.
 *
 * @param url - Dirección remota de la miniatura o recurso (solo `https:`).
 * @param timeoutMs - Límite de espera en milisegundos (`12_000` por defecto).
 * @returns Bytes descargados o `null` en fallo de red/HTTP/timeout.
 * @satisfies RNF-01, RNF-03
 */
export async function fetchBinaryBytes(
  url: string,
  timeoutMs: number = DEFAULT_FETCH_TIMEOUT_MS,
): Promise<Uint8Array | null> {
  const result = await fetchImageBinaryOnce(url, timeoutMs);
  return result.ok ? result.bytes : null;
}

async function decodeAndResizeCanvas(
  bytes: Uint8Array,
  maxDimensionPx: number,
  format: 'jpeg' | 'png',
): Promise<ImageResizeResult> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const bitmap = await createImageBitmap(new Blob([copy.buffer]));
  const { width, height } = computeScaledDimensions(bitmap.width, bitmap.height, maxDimensionPx);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    return { ok: true, bytes };
  }
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const dataUrl =
    format === 'png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.82);
  return { ok: true, bytes: base64ToUint8Array(dataUrl) };
}

/**
 * Valida que los bytes sean una imagen decodificable y la redimensiona a JPEG `<= maxDimensionPx`.
 * A diferencia de `resizeImageBytes`, rechaza archivos corruptos para diagnosticarlos claramente.
 *
 * @param bytes - Bytes descargados.
 * @param maxDimensionPx - Dimensión máxima permitida (`240` px por defecto).
 * @returns Bytes JPEG listos o error no reintentable de contenido inválido.
 * @satisfies RF-03, RNF-03
 */
export async function validateAndResizeThumbnailBytes(
  bytes: Uint8Array,
  maxDimensionPx: number = MAX_THUMBNAIL_DIMENSION_PX,
): Promise<ImageResizeResult> {
  if (typeof globalThis.createImageBitmap !== 'function' || globalThis.document === undefined) {
    return { ok: true, bytes };
  }
  try {
    return await decodeAndResizeCanvas(bytes, maxDimensionPx, 'jpeg');
  } catch {
    return {
      ok: false,
      detail: 'El archivo descargado está dañado o no es una imagen válida.',
    };
  }
}

/**
 * Redimensiona una imagen en memoria encajándola en `maxDimensionPx` usando `createImageBitmap`
 * + `<canvas>`. Permite salida PNG sin compresión agresiva para códigos QR (`RF-36`).
 *
 * @param bytes - Bytes originales de la imagen.
 * @param maxDimensionPx - Dimensión máxima permitida (`240` px por defecto).
 * @param format - Formato de codificación (`'jpeg'` o `'png'`).
 * @returns Bytes redimensionados o los bytes originales como respaldo seguro.
 * @satisfies RF-36, RNF-03
 */
export async function resizeImageBytes(
  bytes: Uint8Array,
  maxDimensionPx: number = MAX_THUMBNAIL_DIMENSION_PX,
  format: 'jpeg' | 'png' = 'jpeg',
): Promise<Uint8Array> {
  if (typeof globalThis.createImageBitmap !== 'function' || globalThis.document === undefined) {
    return bytes;
  }
  try {
    const result = await decodeAndResizeCanvas(bytes, maxDimensionPx, format);
    return result.ok ? result.bytes : bytes;
  } catch {
    return bytes;
  }
}

/**
 * Redimensiona una imagen en memoria a JPEG `<= maxDimensionPx` (calidad `0.82`).
 *
 * @param bytes - Bytes originales de la imagen.
 * @param maxDimensionPx - Dimensión máxima permitida (`240` px por defecto).
 * @returns Bytes JPEG redimensionados o los bytes originales como respaldo seguro.
 * @satisfies RNF-03
 */
export function resizeImageBytesToJpeg(
  bytes: Uint8Array,
  maxDimensionPx: number = MAX_THUMBNAIL_DIMENSION_PX,
): Promise<Uint8Array> {
  return resizeImageBytes(bytes, maxDimensionPx, 'jpeg');
}

/**
 * Pipeline compartido por los adaptadores Capacitor y Web para validar URL, reutilizar caché,
 * descargar con reintento/fallback Sanity, validar contenido y persistir la miniatura.
 *
 * @param options - Callbacks específicos de plataforma y dependencias inyectables.
 * @returns Resultado detallado con ruta local o diagnóstico accionable.
 * @satisfies RF-03, RNF-03, RNF-10
 */
export async function executeThumbnailCachePipeline(
  options: ThumbnailCachePipelineOptions,
): Promise<ThumbnailCacheResult> {
  const downloadUrl = buildSanityThumbnailDownloadUrl(options.remoteUrl);
  if (!downloadUrl) {
    return {
      ok: false,
      reason: 'invalid_url',
      retryable: false,
      detail: 'La URL de imagen no es válida o no usa https://.',
    };
  }
  const safeKey = sanitizePathSegment(options.cacheKey, 'thumb');
  const existingPath = await options.checkExisting(safeKey);
  if (existingPath) {
    return { ok: true, localPath: existingPath };
  }

  let downloadedBytes: Uint8Array;
  if (options.customFetchBytes) {
    const bytes = await options.customFetchBytes(downloadUrl);
    if (!bytes) {
      return {
        ok: false,
        reason: 'http_error',
        retryable: true,
        detail: 'No fue posible descargar la imagen. Revisar conexión y reintentar.',
      };
    }
    downloadedBytes = bytes;
  } else {
    const fetchResult = await downloadThumbnailWithFallback(options.remoteUrl, {
      timeoutMs: options.timeoutMs,
      retryDelayMs: options.retryDelayMs,
      fetchOnce: options.fetchOnce,
    });
    if (!fetchResult.ok) {
      return fetchResult;
    }
    downloadedBytes = fetchResult.bytes;
  }

  let finalBytes: Uint8Array;
  if (options.customResizeBytes) {
    finalBytes = await options.customResizeBytes(downloadedBytes, MAX_THUMBNAIL_DIMENSION_PX);
  } else {
    const resizeResult = await validateAndResizeThumbnailBytes(
      downloadedBytes,
      MAX_THUMBNAIL_DIMENSION_PX,
    );
    if (!resizeResult.ok) {
      return {
        ok: false,
        reason: 'invalid_content',
        retryable: false,
        detail: resizeResult.detail,
      };
    }
    finalBytes = resizeResult.bytes;
  }

  try {
    const localPath = await options.persistBytes(safeKey, finalBytes);
    return { ok: true, localPath };
  } catch {
    return {
      ok: false,
      reason: 'storage_error',
      retryable: true,
      detail: 'No fue posible guardar la miniatura en el almacenamiento local.',
    };
  }
}
