/**
 * @file assertAppError.ts
 * @description Helper tipado para verificar no solo que una función falle, sino que lance
 * exactamente `AppError` con el `AppErrorCode` esperado (evitando falsos pass).
 * @satisfies RNF-06, RC-05
 */
import { expect } from 'vitest';
import { type AppError, type AppErrorCode, isAppError } from '@/core/domain';

function assertCaughtAppError(error: unknown, expectedCode: AppErrorCode): AppError {
  expect(isAppError(error)).toBe(true);
  if (!isAppError(error)) {
    throw error;
  }
  expect(error.code).toBe(expectedCode);
  return error;
}

/**
 * Ejecuta una acción síncrona esperando un `AppError` cuyo `code` coincida con `expectedCode`.
 *
 * @param action - Función síncrona que debe lanzar la excepción de negocio esperada.
 * @param expectedCode - Código cerrado exacto perteneciente a `APP_ERROR_CODES`.
 * @returns La instancia `AppError` capturada para aserciones adicionales sobre mensaje o causa.
 * @satisfies RC-05
 */
export function expectAppError(action: () => unknown, expectedCode: AppErrorCode): AppError {
  try {
    action();
  } catch (error) {
    return assertCaughtAppError(error, expectedCode);
  }
  expect.unreachable(`Se esperaba AppError("${expectedCode}"), pero no se lanzó excepción.`);
}

/**
 * Ejecuta una acción asíncrona (`Promise`) esperando un `AppError` con `code === expectedCode`.
 *
 * @param action - Función asíncrona que debe rechazar con la excepción de negocio esperada.
 * @param expectedCode - Código cerrado exacto perteneciente a `APP_ERROR_CODES`.
 * @returns Promesa resuelta con el `AppError` capturado.
 * @satisfies RC-05
 */
export async function expectAsyncAppError(
  action: () => Promise<unknown>,
  expectedCode: AppErrorCode,
): Promise<AppError> {
  try {
    await action();
  } catch (error) {
    return assertCaughtAppError(error, expectedCode);
  }
  expect.unreachable(`Se esperaba AppError("${expectedCode}"), pero no se lanzó excepción.`);
}
