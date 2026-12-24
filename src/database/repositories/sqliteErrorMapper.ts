/**
 * @file sqliteErrorMapper.ts
 * @description Traductor puro de restricciones/triggers nativos de SQLite hacia códigos cerrados
 * `AppErrorCode` para evitar exponer errores crudos del motor SQL en la UI.
 * @satisfies RF-01, RF-02, RNF-07
 */
import { AppError } from '@/core/domain';

/**
 * Re-lanza `AppError` sin cambios o traduce fallos de triggers/restricciones SQLite conocidos
 * (`SUBCATEGORY_CATEGORY_MISMATCH`, violaciones `UNIQUE` de CSV/catálogo) a mensajes seguros.
 *
 * @param error - Excepción capturada tras ejecutar SQL parametrizado.
 * @throws {AppError} Error de dominio tipado cuando coincide con restricción conocida.
 * @satisfies RF-01, RF-02, RF-03, RNF-07
 */
export function rethrowMappedSqliteError(error: unknown): never {
  if (error instanceof Error) {
    if (error.message.includes('SUBCATEGORY_CATEGORY_MISMATCH')) {
      throw new AppError(
        'SUBCATEGORY_CATEGORY_MISMATCH',
        'La subcategoría seleccionada no pertenece a la categoría del producto.',
        error,
      );
    }
    if (error.message.includes('UNIQUE constraint failed: subcategories.')) {
      throw new AppError(
        'INVALID_CSV_FORMAT',
        'Ya existe una subcategoría con el mismo nombre o slug dentro de esta categoría.',
        error,
      );
    }
    if (error.message.includes('UNIQUE constraint failed: product_variants.sku')) {
      throw new AppError(
        'INVALID_CSV_FORMAT',
        'El archivo contiene un SKU que ya pertenece a otro artículo.',
        error,
      );
    }
  }
  throw error;
}
