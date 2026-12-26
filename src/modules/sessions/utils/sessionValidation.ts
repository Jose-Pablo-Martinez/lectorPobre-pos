/**
 * @file sessionValidation.ts
 * @description Validación pura y límites de longitud para metadatos de sesión activa y apertura
 * de nueva sesión al ejecutar el corte de caja (`RF-17`, `RF-18`, `RF-37`).
 * @satisfies RF-17, RF-18, RF-37, RC-02
 */
import type { WorkSessionType } from '@/core/domain';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { parseNonNegativeMxnCents } from './sessionFormatters';

export const SESSION_NAME_MAX_LENGTH = 48;
export const SESSION_LOCATION_MAX_LENGTH = 60;
export const CANCEL_REASON_MAX_LENGTH = 100;
const MIN_SESSION_NAME_LENGTH = 2;

/** Borrador editable de metadatos de sesión y fondo inicial de caja. */
export interface SessionMetadataDraft {
  readonly name: string;
  readonly sessionType: WorkSessionType;
  readonly location: string;
  readonly openingFloatRaw: string;
}

/** Resultado validado para actualizar la sesión activa o abrir la siguiente al cortar. */
export type SessionMetadataValidationResult =
  | {
      readonly valid: true;
      readonly name: string;
      readonly sessionType: WorkSessionType;
      readonly location: string | null;
      readonly openingCashFloatCents: number;
    }
  | {
      readonly valid: false;
      readonly message: string;
      readonly invalidFields: ReadonlySet<string>;
      readonly fieldErrors: Readonly<Record<string, string>>;
    };

/**
 * Valida nombre, ubicación y fondo inicial `$ MXN` de una sesión de trabajo (`RF-17`, `RF-37`).
 *
 * @param draft - Valores capturados por el operador.
 * @returns Datos normalizados en centavos MXN o mapa de errores por campo.
 * @satisfies RF-17, RF-37, RC-02
 */
export function validateSessionMetadataDraft(
  draft: SessionMetadataDraft,
): SessionMetadataValidationResult {
  const invalidFields = new Set<string>();
  const fieldErrors: Record<string, string> = {};
  const cleanName = draft.name.trim();

  if (cleanName.length < MIN_SESSION_NAME_LENGTH || cleanName.length > SESSION_NAME_MAX_LENGTH) {
    invalidFields.add('name');
    fieldErrors.name = UI_VALIDATION_MESSAGES.sessionNameLength;
  }

  const cleanLocation = draft.location.trim();
  if (cleanLocation.length > SESSION_LOCATION_MAX_LENGTH) {
    invalidFields.add('location');
    fieldErrors.location = UI_VALIDATION_MESSAGES.textTooLong(
      'ubicación',
      SESSION_LOCATION_MAX_LENGTH,
    );
  }

  const openingCashFloatCents = parseNonNegativeMxnCents(draft.openingFloatRaw);
  if (openingCashFloatCents === null) {
    invalidFields.add('openingFloat');
    fieldErrors.openingFloat = UI_VALIDATION_MESSAGES.invalidOpeningFloat;
  }

  if (invalidFields.size > 0) {
    const firstMessage =
      Object.values(fieldErrors)[0] ?? UI_VALIDATION_MESSAGES.sessionNameLength;
    return { valid: false, message: firstMessage, invalidFields, fieldErrors };
  }

  return {
    valid: true,
    name: cleanName,
    sessionType: draft.sessionType,
    location: cleanLocation || null,
    openingCashFloatCents: openingCashFloatCents!,
  };
}
