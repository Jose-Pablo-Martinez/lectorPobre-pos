/**
 * @file capacitorHttpImageFetcher.ts
 * @description Descargador nativo de imágenes remotas vía `CapacitorHttp.get()` en Android.
 * Ejecuta la petición desde `HttpURLConnection` (fuera del WebView), evitando enviar la cabecera
 * `Origin: https://localhost` y eliminando bloqueos CORS contra Sanity CDN u otros hosts `https://`
 * sin modificar configuración remota ni parchear `window.fetch` globalmente.
 * @satisfies RF-03, RNF-01, RNF-03, RNF-05, RNF-10
 */
import { CapacitorHttp } from '@capacitor/core';
import { normalizeRemoteImageUrl } from '@/core/services/imageUrl';
import {
  type ImageBinaryFetchResult,
  type ImageBinaryFetcher,
  classifyHttpFailure,
  isBrowserOffline,
  validateDownloadedImageContent,
} from '@/platform/browserMediaHelpers';
import { base64ToUint8Array } from '@/platform/platformBinaryHelpers';

/** Fachada mínima inyectable de `CapacitorHttp` para pruebas deterministas sin red. */
export interface NativeHttpFacade {
  get(options: {
    url: string;
    responseType?: 'arraybuffer' | 'blob' | 'json' | 'text' | 'document';
    connectTimeout?: number;
    readTimeout?: number;
    shouldEncodeUrlParams?: boolean;
  }): Promise<{
    status: number;
    headers?: Record<string, string>;
    data: unknown;
  }>;
}

function readHeaderCaseInsensitive(
  headers: Record<string, string> | undefined,
  targetName: string,
): string | null {
  if (!headers) {
    return null;
  }
  const normalizedTarget = targetName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === normalizedTarget) {
      return value;
    }
  }
  return null;
}

function decodeNativeBinaryData(data: unknown): Uint8Array | null {
  if (data instanceof Uint8Array) {
    return data;
  }
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  if (typeof data !== 'string') {
    return null;
  }
  if (data.trim().length === 0) {
    return new Uint8Array(0);
  }
  try {
    return base64ToUint8Array(data);
  } catch {
    return null;
  }
}

function hasTimeoutCode(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  return error.code === 'SocketTimeoutException';
}

function isNativeTimeoutError(error: unknown): boolean {
  if (hasTimeoutCode(error)) {
    return true;
  }
  if (!(error instanceof Error)) {
    return false;
  }
  if (error.name === 'AbortError') {
    return true;
  }
  const msg = error.message.toLowerCase();
  return msg.includes('timeout') || msg.includes('timed out') || msg.includes('abort');
}

function mapNativeHttpException(error: unknown, timeoutMs: number): ImageBinaryFetchResult {
  if (isNativeTimeoutError(error)) {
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
}

/**
 * Construye un `ImageBinaryFetcher` respaldado por `CapacitorHttp.get()` que preserva códigos
 * HTTP reales, timeout, clasificación de errores y validación estricta de contenido `image/*`.
 *
 * @param httpClient - Implementación nativa `CapacitorHttp` o doble de prueba.
 * @returns Función de descarga de un único intento compatible con `executeThumbnailCachePipeline`.
 * @satisfies RF-03, RNF-01, RNF-03, RNF-10
 */
export function createCapacitorImageFetcher(
  httpClient: NativeHttpFacade = CapacitorHttp,
): ImageBinaryFetcher {
  return async (url: string, timeoutMs: number): Promise<ImageBinaryFetchResult> => {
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
    try {
      const response = await httpClient.get({
        url: normalizedUrl,
        responseType: 'arraybuffer',
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
        // Preserva parámetros de consulta ya normalizados (ej. Sanity CDN `?w=240&...`).
        shouldEncodeUrlParams: false,
      });
      if (response.status < 200 || response.status >= 300) {
        const classified = classifyHttpFailure(response.status);
        return {
          ok: false,
          reason: 'http_error',
          retryable: classified.retryable,
          httpStatus: response.status,
          detail: classified.detail,
        };
      }
      const contentType = readHeaderCaseInsensitive(response.headers, 'content-type');
      const bytes = decodeNativeBinaryData(response.data);
      const contentError = validateDownloadedImageContent(bytes ?? new Uint8Array(0), contentType);
      if (contentError) {
        return contentError;
      }
      if (bytes === null) {
        return {
          ok: false,
          reason: 'invalid_content',
          retryable: false,
          detail: 'El servidor devolvió un formato binario inválido para la imagen.',
        };
      }
      return { ok: true, bytes, contentType };
    } catch (error) {
      return mapNativeHttpException(error, timeoutMs);
    }
  };
}
