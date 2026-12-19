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
