/**
 * @file sqliteErrorMapper.ts
 * @description Traductor puro de restricciones/triggers nativos de SQLite hacia códigos cerrados
 * `AppErrorCode` para evitar exponer errores crudos del motor SQL en la UI.
 * @satisfies RF-01, RF-02, RNF-07
 */
import { AppError } from '@/core/domain';

/**
 * Re-lanza `AppError` sin cambios o traduce fallos de triggers SQLite conocidos (`SUBCATEGORY_CATEGORY_MISMATCH`).
 *
 * @param error - Excepción capturada tras ejecutar SQL parametrizado.
 * @throws {AppError} Error de dominio tipado cuando coincide con restricción conocida.
 * @satisfies RF-01, RF-02, RNF-07
 */
export function rethrowMappedSqliteError(error: unknown): never {
  if (error instanceof Error && error.message.includes('SUBCATEGORY_CATEGORY_MISMATCH')) {
    throw new AppError(
      'SUBCATEGORY_CATEGORY_MISMATCH',
      'La subcategoría seleccionada no pertenece a la categoría del producto.',
      error,
    );
  }
  throw error;
}
