/**
 * @file browserMediaHelpers.ts
 * @description Utilidades compartidas de selección de archivos vía DOM/SAF, descarga binaria
 * tolerante a modo offline y redimensionamiento de miniaturas (`<= 240×240 px`) reutilizadas
 * por los adaptadores de transferencia Capacitor 8 y Web para evitar duplicación (CPD < 1 %).
 * @satisfies RF-03, RF-25, RF-36, RNF-03, RNF-10
 */
import { MAX_THUMBNAIL_DIMENSION_PX, base64ToUint8Array } from './platformBinaryHelpers';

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
export const DEFAULT_FETCH_TIMEOUT_MS = 8_000;

/**
 * Descarga bytes remotos con timeout vía `AbortController` devolviendo `null` cuando no hay
 * conexión, vence el plazo o el servidor responde error, evitando bloquear el modo offline.
 *
 * @param url - Dirección remota de la miniatura o recurso (solo `https:`).
 * @param timeoutMs - Límite de espera en milisegundos (`8_000` por defecto).
 * @returns Bytes descargados o `null` en fallo de red/HTTP/timeout.
 * @satisfies RNF-01, RNF-03
 */
export async function fetchBinaryBytes(
  url: string,
  timeoutMs: number = DEFAULT_FETCH_TIMEOUT_MS,
): Promise<Uint8Array | null> {
  let timerId: ReturnType<typeof setTimeout> | null = null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    const controller = new AbortController();
    timerId = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(parsed.href, { signal: controller.signal });
    if (!response.ok) {
      return null;
    }
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return null;
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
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
      return bytes;
    }
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const dataUrl =
      format === 'png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.82);
    return base64ToUint8Array(dataUrl);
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
