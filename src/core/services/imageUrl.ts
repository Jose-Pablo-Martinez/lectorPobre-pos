/**
 * @file imageUrl.ts
 * @description Helpers puros para validar, normalizar y comparar URLs remotas de imagen
 * (incluyendo activos de Sanity CDN sin falsos positivos por parámetros de transformación)
 * y distinguir rutas locales de caché automática frente a fotos manuales del operador.
 * @satisfies RF-03, RF-07, RNF-03, RNF-10
 */

/** Host oficial del CDN de imágenes de Sanity. */
export const SANITY_CDN_HOST = 'cdn.sanity.io';

/** Parámetros canónicos de miniatura usados para descarga offline (`<= 240×240 px`). */
export const SANITY_THUMB_QUERY_PARAMS = {
  w: '240',
  h: '240',
  fit: 'max',
  fm: 'jpg',
  q: '82',
} as const;

const CACHED_THUMBNAIL_MARKERS = ['thumbnails/', 'lp-thumb:'] as const;
const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/**
 * Calcula un hash determinista corto FNV-1a de 32 bits en hexadecimal (8 caracteres minúsculas).
 * Permite versionar la clave local de caché cuando cambia la URL remota sin dependencias de Node/DOM.
 *
 * @param input - Cadena canónica de entrada.
 * @returns Hash hexadecimal de longitud fija `8`.
 * @satisfies RNF-03, RNF-10
 */
export function computeShortUrlHash(input: string): string {
  let hash = FNV_OFFSET_BASIS;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.codePointAt(index) ?? 0;
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Construye una clave de caché de miniatura que incorpora un hash corto de la URL comparable
 * (`cdn.sanity.io` sin query params variables), invalidando automáticamente archivos antiguos
 * al cambiar el asset en Sanity sin generar falsos positivos.
 *
 * @param scope - Ámbito de la entidad (`'parent'` o `'variant'`).
 * @param entityId - Identificador local en SQLite.
 * @param remoteUrl - URL remota `https:`.
 * @returns Clave determinista con formato `${scope}_${entityId}_${hash8}`.
 * @satisfies RF-03, RNF-03, RNF-10
 */
export function buildThumbnailCacheKey(
  scope: 'parent' | 'variant',
  entityId: string,
  remoteUrl: string,
): string {
  const canonical = getComparableImageKey(remoteUrl) ?? remoteUrl.trim();
  return `${scope}_${entityId}_${computeShortUrlHash(canonical)}`;
}

function parseHttpsUrl(rawUrl: string | null | undefined): URL | null {
  const trimmed = rawUrl?.trim() ?? '';
  if (trimmed.length === 0) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Valida y limpia una URL remota de imagen exigiendo protocolo `https://` (`usesCleartextTraffic=false`).
 * Conserva la cadena recortada para mantener compatibilidad con registros existentes.
 *
 * @param rawUrl - URL leída desde CSV o SQLite.
 * @returns URL `https:` recortada o `null` si está vacía, es inválida o usa protocolo inseguro.
 * @satisfies RF-03, RNF-03
 */
export function normalizeRemoteImageUrl(rawUrl: string | null | undefined): string | null {
  const parsed = parseHttpsUrl(rawUrl);
  return parsed ? (rawUrl?.trim() ?? null) : null;
}

/**
 * Calcula una clave comparable de imagen evitando falsos positivos cuando Sanity CDN cambia
 * únicamente parámetros de transformación (`?w=400` frente a `?w=240&fm=jpg`).
 *
 * @param rawUrl - URL remota candidata.
 * @returns Clave canónica comparable (`origin + pathname` en `cdn.sanity.io`) o `null`.
 * @satisfies RF-03, RNF-03
 */
export function getComparableImageKey(rawUrl: string | null | undefined): string | null {
  const parsed = parseHttpsUrl(rawUrl);
  if (!parsed) {
    return null;
  }
  if (parsed.hostname.toLowerCase() === SANITY_CDN_HOST) {
    return `${parsed.origin}${parsed.pathname}`;
  }
  return parsed.href;
}

/**
 * Determina si dos URLs remotas apuntan al mismo recurso visual efectivo.
 *
 * @param left - URL existente en SQLite.
 * @param right - URL entrante del CSV.
 * @returns `true` cuando ambas son vacías/inválidas o comparten clave comparable.
 * @satisfies RF-03, RNF-03
 */
export function areRemoteImageUrlsEquivalent(
  left: string | null | undefined,
  right: string | null | undefined,
): boolean {
  return getComparableImageKey(left) === getComparableImageKey(right);
}

/**
 * Construye la URL optimizada (`?w=240&h=240&fit=max&fm=jpg&q=82`) para descargas de Sanity CDN.
 * En otros hosts `https:` devuelve la URL intacta sin mutar parámetros desconocidos.
 *
 * @param rawUrl - URL remota `https:` almacenada en catálogo.
 * @returns URL lista para descarga de miniatura o `null` si no es válida/segura.
 * @satisfies RNF-02, RNF-03
 */
export function buildSanityThumbnailDownloadUrl(rawUrl: string | null | undefined): string | null {
  const parsed = parseHttpsUrl(rawUrl);
  if (!parsed) {
    return null;
  }
  if (parsed.hostname.toLowerCase() !== SANITY_CDN_HOST) {
    return parsed.href;
  }
  const params = new URLSearchParams(SANITY_THUMB_QUERY_PARAMS);
  return `${parsed.origin}${parsed.pathname}?${params.toString()}`;
}

/**
 * Indica si una ruta local pertenece al directorio de caché automática (`thumbnails/` o `lp-thumb:`),
 * protegiendo fotos seleccionadas manualmente por el operador (`images/`).
 *
 * @param localPath - Ruta local persistida en `products.local_image_path` o `product_variants.local_image_path`.
 * @returns `true` únicamente cuando es una miniatura cacheada automáticamente.
 * @satisfies RF-03, RNF-03
 */
export function isCachedThumbnailPath(localPath: string | null | undefined): boolean {
  const normalized = localPath?.trim().toLowerCase() ?? '';
  if (normalized.length === 0) {
    return false;
  }
  return CACHED_THUMBNAIL_MARKERS.some((marker) => normalized.includes(marker));
}
