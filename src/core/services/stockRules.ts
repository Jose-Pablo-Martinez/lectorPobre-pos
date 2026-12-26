/**
 * @file stockRules.ts
 * @description Reglas puras de semáforo de disponibilidad, reservas en multi-ticket,
 * saldo en consignación, filtrado de exportación Web (`P6.5-C`) y herencia de miniaturas.
 * @satisfies RF-04, RF-05, RF-09, RF-10, RF-29, RF-30, RNF-03
 */
import { AppError } from '../domain';
import type { Product, ProductVariant, StockStatus } from '../domain';
import { areRemoteImageUrlsEquivalent } from './imageUrl';
import { assertNonNegativeInt, assertPositiveInt } from './money';

/** Umbral global predeterminado para considerar stock bajo (`RF-05` / `app_settings`). */
export const DEFAULT_LOW_STOCK_THRESHOLD = 1;

/** Existencia máxima entera permitida por variante en SQLite (`CHECK stock <= 99999`). */
export const MAX_VARIANT_STOCK = 99_999;

/**
 * Evalúa el estado visual de disponibilidad de una variante individual (`RF-05`).
 *
 * @param stock - Existencia disponible o física (`>= 0`).
 * @param threshold - Umbral de stock bajo vigente (`>= 0`).
 * @returns `'out_of_stock'`, `'low_stock'` o `'available'`.
 * @throws {AppError} `INVALID_AMOUNT` si `stock` o `threshold` son negativos o no enteros.
 * @satisfies RF-05
 */
export function evaluateVariantStockStatus(
  stock: number,
  threshold = DEFAULT_LOW_STOCK_THRESHOLD,
): StockStatus {
  assertNonNegativeInt(stock, 'El stock');
  assertNonNegativeInt(threshold, 'El umbral de stock bajo');
  if (stock === 0) {
    return 'out_of_stock';
  }
  if (stock <= threshold) {
    return 'low_stock';
  }
  return 'available';
}

/**
 * Calcula el semáforo agregado para la tarjeta del producto padre a partir de sus variantes activas (`RF-05`).
 * Muestra `'out_of_stock'` únicamente cuando ninguna variante activa tiene existencias.
 *
 * @param variants - Lista de variantes pertenecientes al producto padre.
 * @param defaultThreshold - Umbral global de respaldo cuando la variante no define umbral propio.
 * @returns Estado agregado del producto padre.
 * @satisfies RF-05
 */
export function evaluateParentProductStockStatus(
  variants: readonly Pick<ProductVariant, 'stock' | 'lowStockThreshold' | 'isActive'>[],
  defaultThreshold = DEFAULT_LOW_STOCK_THRESHOLD,
): StockStatus {
  assertNonNegativeInt(defaultThreshold, 'El umbral global de stock bajo');
  const activeVariants = variants.filter((variant) => variant.isActive);
  if (activeVariants.length === 0) {
    return 'out_of_stock';
  }

  let hasLowStock = false;
  for (const variant of activeVariants) {
    const threshold = variant.lowStockThreshold ?? defaultThreshold;
    const status = evaluateVariantStockStatus(variant.stock, threshold);
    if (status === 'available') {
      return 'available';
    }
    if (status === 'low_stock') {
      hasLowStock = true;
    }
  }
  return hasLowStock ? 'low_stock' : 'out_of_stock';
}

/**
 * Verifica que la cantidad solicitada pueda agregarse sin sobrepasar el stock disponible
 * descontando reservas en otros tickets `'draft'` abiertos (`RF-09`, `RF-10`).
 *
 * @param availableStock - Cupo disponible en `v_variant_available_stock`.
 * @param requestedQty - Cantidad positiva adicional solicitada.
 * @throws {AppError} `INVALID_AMOUNT` si los parámetros son inválidos o `INSUFFICIENT_STOCK` si excede.
 * @satisfies RF-09, RF-10
 */
export function validateDraftReservation(availableStock: number, requestedQty: number): void {
  assertNonNegativeInt(availableStock, 'El stock disponible');
  assertPositiveInt(requestedQty, 'La cantidad solicitada');
  if (requestedQty > availableStock) {
    throw new AppError(
      'INSUFFICIENT_STOCK',
      `Stock insuficiente: disponibles ${availableStock}, solicitadas ${requestedQty}.`,
    );
  }
}

/**
 * Valida que una devolución o liquidación de consignación no exceda el saldo vigente del aliado (`RF-29`, `RF-30`).
 *
 * @param currentBalance - Saldo actual en `v_partner_consignment_stock`.
 * @param requestedQty - Unidades que se desean devolver o liquidar.
 * @throws {AppError} `INVALID_AMOUNT` o `INSUFFICIENT_CONSIGNMENT_STOCK` si excede el saldo.
 * @satisfies RF-29, RF-30
 */
export function validateConsignmentBalance(currentBalance: number, requestedQty: number): void {
  assertNonNegativeInt(currentBalance, 'El saldo en consignación');
  assertPositiveInt(requestedQty, 'La cantidad en consignación');
  if (requestedQty > currentBalance) {
    throw new AppError(
      'INSUFFICIENT_CONSIGNMENT_STOCK',
      `Saldo en consignación insuficiente: vigentes ${currentBalance}, solicitadas ${requestedQty}.`,
    );
  }
}

/**
 * Determina si un producto padre cumple el filtro estricto para exportar sus variantes hacia `P6.5-C` (`RF-04`).
 *
 * @param product - Producto padre evaluado.
 * @returns `true` únicamente cuando `productScope === 'web_sync'` y `sanityId` es no vacío.
 * @satisfies RF-04
 */
export function isExportableToWeb(product: Pick<Product, 'productScope' | 'sanityId'>): boolean {
  return (
    product.productScope === 'web_sync' &&
    product.sanityId !== null &&
    product.sanityId.trim().length > 0
  );
}

/** Fuentes efectivas de miniatura (local + respaldo remoto) para una variante. */
export interface ResolvedThumbnailSources {
  readonly localPath: string | null;
  readonly fallbackSrc: string | null;
}

/**
 * Resuelve la ruta local y el respaldo remoto de una variante evitando que la miniatura
 * del producto padre enmascare una imagen propia de la variante (`RF-07`, `RNF-03`).
 *
 * @param product - Producto padre con posibles rutas local y remota.
 * @param variant - Variante con posibles rutas local y remota propias.
 * @returns Par `{ localPath, fallbackSrc }` listo para `<CachedThumbnail>`.
 * @satisfies RF-07, RNF-03
 */
export function resolveVariantThumbnailSources(
  product: Pick<Product, 'localImagePath' | 'remoteImageUrl'>,
  variant: Pick<ProductVariant, 'localImagePath' | 'remoteImageUrl'>,
): ResolvedThumbnailSources {
  const variantLocal = variant.localImagePath?.trim() ?? '';
  const variantRemote = variant.remoteImageUrl?.trim() ?? '';
  const parentLocal = product.localImagePath?.trim() ?? '';
  const parentRemote = product.remoteImageUrl?.trim() ?? '';

  if (variantLocal.length > 0) {
    return {
      localPath: variantLocal,
      fallbackSrc: variantRemote || parentRemote || null,
    };
  }

  // Si la variante declara una imagen remota propia distinta a la del padre, no se oculta con la foto del padre.
  if (!shouldReuseParentImage(parentRemote || null, variantRemote || null)) {
    return {
      localPath: null,
      fallbackSrc: variantRemote,
    };
  }

  return {
    localPath: parentLocal || null,
    fallbackSrc: parentRemote || null,
  };
}

/**
 * Resuelve la ruta local efectiva de miniatura aplicando herencia desde el padre (`RNF-03`).
 *
 * @param product - Producto padre con posible ruta local cacheada.
 * @param variant - Variante con posible ruta propia si difiere del padre.
 * @returns Ruta de la variante, o heredada del padre, o `null` si ninguna existe.
 * @satisfies RF-07, RNF-03
 */
export function resolveVariantImagePath(
  product: Pick<Product, 'localImagePath'>,
  variant: Pick<ProductVariant, 'localImagePath'>,
): string | null {
  const variantPath = variant.localImagePath?.trim() ?? '';
  if (variantPath.length > 0) {
    return variantPath;
  }
  const parentPath = product.localImagePath?.trim() ?? '';
  return parentPath.length > 0 ? parentPath : null;
}

/**
 * Indica si una variante debe reutilizar la miniatura del padre en filesystem sin descargar duplicados (`RNF-03`).
 *
 * @param parentRemoteUrl - URL remota del producto padre en Sanity CDN.
 * @param variantRemoteUrl - URL remota opcional de la variante.
 * @returns `true` si no hay imagen propia distinta a la del padre.
 * @satisfies RNF-03
 */
export function shouldReuseParentImage(
  parentRemoteUrl: string | null,
  variantRemoteUrl: string | null,
): boolean {
  const trimmedVariant = variantRemoteUrl?.trim() ?? '';
  if (trimmedVariant.length === 0) {
    return true;
  }
  const trimmedParent = parentRemoteUrl?.trim() ?? '';
  return (
    trimmedParent.length > 0 &&
    (trimmedParent === trimmedVariant ||
      areRemoteImageUrlsEquivalent(trimmedParent, trimmedVariant))
  );
}
