/**
 * @file mediaUrl.ts
 * @description Traduce rutas locales de miniaturas o QR (`file://`, `content://`, `lp-thumb:`)
 * al origen seguro del WebView mediante `IFileTransferAdapter`, respetando la frontera hexagonal
 * (`RNF-10`). Incluye hidratación asíncrona para miniaturas Web persistidas en IndexedDB.
 * @satisfies RF-07, RF-36, RNF-03, RNF-10
 */
import { getAppServices, hasAppServices } from '@/platform/appServices';

/**
 * Resuelve de forma síncrona una ruta o URL de imagen para `<img :src="...">`.
 *
 * @param rawSrc - Ruta persistida en SQLite (`file://`, `lp-thumb:`, `data:`, `blob:`, `https://`) o nula.
 * @returns URL renderizable en el runtime activo o `null` cuando no hay imagen o requiere hidratación async.
 * @satisfies RF-07, RF-36, RNF-10
 */
export function resolveLocalMediaUrl(rawSrc: string | null | undefined): string | null {
  const trimmed = rawSrc?.trim() ?? '';
  if (trimmed.length === 0) {
    return null;
  }
  if (!hasAppServices()) {
    return trimmed;
  }
  const resolved = getAppServices().fileTransfer.resolveDisplayUrl(trimmed);
  return resolved.length > 0 ? resolved : null;
}

/**
 * Resuelve de forma asíncrona una ruta de imagen (necesario tras recargar Web cuando
 * `local_image_path` usa `lp-thumb:` respaldado en IndexedDB).
 *
 * @param rawSrc - Ruta local persistida en SQLite o nula.
 * @returns URL lista para `<img :src="...">` o `null` si no existe.
 * @satisfies RF-07, RNF-03, RNF-10
 */
export async function resolveLocalMediaUrlAsync(
  rawSrc: string | null | undefined,
): Promise<string | null> {
  const trimmed = rawSrc?.trim() ?? '';
  if (trimmed.length === 0) {
    return null;
  }
  if (!hasAppServices()) {
    return trimmed;
  }
  const { fileTransfer } = getAppServices();
  if (fileTransfer.resolveDisplayUrlAsync) {
    return fileTransfer.resolveDisplayUrlAsync(trimmed);
  }
  const resolved = fileTransfer.resolveDisplayUrl(trimmed);
  return resolved.length > 0 ? resolved : null;
}
