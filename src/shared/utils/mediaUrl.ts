/**
 * @file mediaUrl.ts
 * @description Traduce rutas locales de miniaturas o QR (`file://`, `content://`) al origen
 * seguro del WebView mediante `IFileTransferAdapter.resolveDisplayUrl`, respetando la frontera
 * hexagonal (`RNF-10`).
 * @satisfies RF-07, RF-36, RNF-03, RNF-10
 */
import { getAppServices, hasAppServices } from '@/platform/appServices';

/**
 * Resuelve una ruta o URL de imagen para renderizarse de forma segura en `<img :src="...">`.
 *
 * @param rawSrc - Ruta persistida en SQLite (`file://`, `data:`, `blob:`, `https://`) o nula.
 * @returns URL renderizable en el runtime activo o `null` cuando no hay imagen.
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
