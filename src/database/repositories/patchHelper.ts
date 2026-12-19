/**
 * @file patchHelper.ts
 * @description Helpers puros compartidos para resolver campos parciales anulables en actualizaciones
 * de catálogo y aliados comerciales sin confundir `undefined` con borrado explícito (`null`).
 * @satisfies RF-01, RF-29
 */

/**
 * Conserva `current` cuando `next === undefined`, pero respeta `null` explícito para limpiar columnas anulables.
 *
 * @param next - Nuevo valor opcional del DTO de actualización.
 * @param current - Valor persistido actualmente en SQLite.
 * @returns Valor final que se escribirá en el `UPDATE` parametrizado.
 */
export function resolvePatchValue<T>(next: T | undefined, current: T): T {
  return next === undefined ? current : next;
}

/**
 * Convierte una bandera booleana opcional al entero SQLite `0 | 1`, conservando el valor previo si se omite.
 *
 * @param next - Nuevo estado activo/inactivo opcional.
 * @param current - Valor numérico actual (`0` o `1`).
 * @returns Entero `0` o `1` listo para SQLite.
 */
export function resolveActiveFlag(next: boolean | undefined, current: number): number {
  if (next === undefined) {
    return current;
  }
  return next ? 1 : 0;
}
