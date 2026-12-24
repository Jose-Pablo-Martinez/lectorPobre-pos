/**
 * @file formatDate.ts
 * @description Formateo determinista de marcas ISO-8601 UTC a fecha y hora local legible en español
 * (`dd/mm/yyyy HH:mm` / `dd/mm/yyyy`) para tickets, sesiones y notas de inventario.
 * @satisfies RF-08, RF-21, RF-32
 */

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

function parseValidDate(isoUtc: string | null | undefined): Date | null {
  const raw = isoUtc?.trim() ?? '';
  if (raw.length === 0) {
    return null;
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Convierte una fecha ISO-8601 UTC a `dd/mm/yyyy` en la zona horaria del dispositivo.
 *
 * @param isoUtc - Cadena temporal almacenada en SQLite.
 * @returns Fecha legible o `'—'` si el valor es nulo o inválido.
 * @satisfies RF-08, RF-21
 */
export function formatLocalDate(isoUtc: string | null | undefined): string {
  const date = parseValidDate(isoUtc);
  if (!date) {
    return '—';
  }
  return `${padTwo(date.getDate())}/${padTwo(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/**
 * Convierte una fecha ISO-8601 UTC a `dd/mm/yyyy HH:mm` en la zona horaria del dispositivo.
 *
 * @param isoUtc - Cadena temporal almacenada en SQLite.
 * @returns Fecha y hora legible (24 h) o `'—'` si el valor es nulo o inválido.
 * @satisfies RF-08, RF-21, RF-32
 */
export function formatLocalDateTime(isoUtc: string | null | undefined): string {
  const date = parseValidDate(isoUtc);
  if (!date) {
    return '—';
  }
  const dayPart = `${padTwo(date.getDate())}/${padTwo(date.getMonth() + 1)}/${date.getFullYear()}`;
  const timePart = `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;
  return `${dayPart} ${timePart}`;
}

/**
 * Convierte un rango de fechas `YYYY-MM-DD` (local) a límites ISO-8601 UTC inclusivos.
 *
 * @param startDate - Fecha inicial opcional (`YYYY-MM-DD`).
 * @param endDate - Fecha final opcional (`YYYY-MM-DD`).
 * @returns Objeto con `fromIso` y `toIso` listos para consultar repositorios SQLite.
 * @satisfies RF-31
 */
export function buildUtcDayRangeFromLocalDates(
  startDate: string,
  endDate: string,
): { readonly fromIso?: string; readonly toIso?: string } {
  const result: { fromIso?: string; toIso?: string } = {};
  const cleanStart = startDate.trim();
  if (cleanStart.length > 0) {
    const start = new Date(`${cleanStart}T00:00:00`);
    if (!Number.isNaN(start.getTime())) {
      result.fromIso = start.toISOString();
    }
  }
  const cleanEnd = endDate.trim();
  if (cleanEnd.length > 0) {
    const end = new Date(`${cleanEnd}T23:59:59.999`);
    if (!Number.isNaN(end.getTime())) {
      result.toIso = end.toISOString();
    }
  }
  return result;
}

function isSafeFilenameChar(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return (
    (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) ||
    char === '-'
  );
}

/**
 * Construye un nombre de archivo PDF seguro en tiempo lineal (cero ReDoS `S5852`) a partir
 * de un prefijo y un folio monotónico (`ENT-`, `REM-`, `LIQ-`).
 *
 * @param prefix - Prefijo del tipo de documento (ej. `entrada`, `remision`, `liquidacion`).
 * @param folio - Folio original almacenado en SQLite.
 * @param fallbackSlug - Texto de respaldo si el folio no contiene caracteres válidos.
 * @returns Nombre de archivo `.pdf` en minúsculas listo para `saveAndShareBinary`.
 * @satisfies RF-28, RF-29, RF-30, RNF-05
 */
export function buildSafeDocumentFilename(
  prefix: string,
  folio: string,
  fallbackSlug = 'documento',
): string {
  const chars: string[] = [];
  let prevDash = false;
  for (const ch of folio.trim().toLowerCase()) {
    if (isSafeFilenameChar(ch) && ch !== '-') {
      chars.push(ch);
      prevDash = false;
      continue;
    }
    if (!prevDash && chars.length > 0) {
      chars.push('-');
      prevDash = true;
    }
  }
  while (chars.at(-1) === '-') {
    chars.pop();
  }
  const slug = chars.join('');
  return `${prefix}-${slug || fallbackSlug}.pdf`;
}
