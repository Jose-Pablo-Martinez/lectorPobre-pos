/**
 * @file calendarDate.ts
 * @description Helpers puros de calendario y rangos `YYYY-MM-DD` sin desfases de zona horaria
 * para `DateRangePicker.vue` (nombres de día de 2 letras `Lu..Do`, conteo inclusivo de días y
 * armado de rejillas mensuales iniciando en lunes).
 * @satisfies RF-32, RC-01, RC-02
 */

/** Etiquetas inequívocas de 2 letras de lunes a domingo (evita colisión Martes/Miércoles). */
export const WEEKDAY_LABELS_ES = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'] as const;

/** Nombres completos de meses en español (índice 0..11). */
export const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

/** Abreviaturas compactas de meses en español (índice 0..11). */
export const SHORT_MONTH_NAMES_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

/** Fecha calendario local desglosada (`month` 0-indexado). */
export interface CalendarDateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** Celda individual de una rejilla mensual de 7 columnas (Lunes → Domingo). */
export interface CalendarDayCell {
  readonly iso: string;
  readonly day: number;
  readonly inCurrentMonth: boolean;
  readonly isToday: boolean;
  readonly isPast: boolean;
}

const MS_PER_DAY = 86_400_000;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Formatea componentes locales `year`, `month` (0..11) y `day` como `YYYY-MM-DD`. */
export function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Devuelve la fecha local actual como `YYYY-MM-DD` sin conversión a UTC. */
export function getLocalTodayIso(now: Date = new Date()): string {
  return formatIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Parsea una cadena estricta `YYYY-MM-DD` validando que exista en el calendario gregoriano. */
export function parseIsoDate(iso: string): CalendarDateParts | null {
  const match = ISO_DATE_PATTERN.exec(iso.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** Calcula la cantidad inclusiva de días entre `startIso` y `endIso` (0 si falta o es inválido). */
export function countInclusiveDays(startIso: string, endIso: string): number {
  const start = parseIsoDate(startIso);
  const end = parseIsoDate(endIso);
  if (!start || !end) {
    return 0;
  }
  const startUtc = Date.UTC(start.year, start.month, start.day);
  const endUtc = Date.UTC(end.year, end.month, end.day);
  if (endUtc < startUtc) {
    return 0;
  }
  return Math.round((endUtc - startUtc) / MS_PER_DAY) + 1;
}

/** Formatea una fecha ISO como `"21 dic"` o `"21 dic 2027"`. */
export function formatShortDateEs(iso: string, includeYear = false): string {
  const parts = parseIsoDate(iso);
  if (!parts) {
    return iso;
  }
  const monthLabel = SHORT_MONTH_NAMES_ES[parts.month] ?? '';
  return includeYear ? `${parts.day} ${monthLabel} ${parts.year}` : `${parts.day} ${monthLabel}`;
}

/** Resume un rango en español legible (`"1 día · 21 dic"`, `"5 días · 21 dic – 25 dic"`). */
export function formatDateRangeSummary(startIso: string, endIso: string): string {
  const start = parseIsoDate(startIso);
  const end = parseIsoDate(endIso);
  if (!start && !end) {
    return '';
  }
  if (start && !end) {
    return `Desde ${formatShortDateEs(startIso)}`;
  }
  if (!start && end) {
    return `Hasta ${formatShortDateEs(endIso)}`;
  }
  const effectiveStart = start!;
  const effectiveEnd = end!;
  const days = countInclusiveDays(startIso, endIso);
  if (days === 0) {
    return '';
  }
  const crossesYear = effectiveStart.year !== effectiveEnd.year;
  if (days === 1) {
    return `1 día · ${formatShortDateEs(startIso, crossesYear)}`;
  }
  return `${days} días · ${formatShortDateEs(startIso, crossesYear)} – ${formatShortDateEs(endIso, crossesYear)}`;
}

/**
 * Construye una rejilla mensual completa (múltiplo de 7 días, empezando en lunes)
 * indicando qué celdas pertenecen al mes visible, cuál es hoy y cuáles ya pasaron.
 */
export function buildCalendarMonthCells(
  year: number,
  month: number,
  todayIso: string,
): readonly CalendarDayCell[] {
  const firstDay = new Date(Date.UTC(year, month, 1));
  const leadingOffset = (firstDay.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const totalCells = Math.ceil((leadingOffset + daysInMonth) / 7) * 7;
  const cells: CalendarDayCell[] = [];

  for (let index = 0; index < totalCells; index += 1) {
    const dayNumber = index - leadingOffset + 1;
    const cellDate = new Date(Date.UTC(year, month, dayNumber));
    const iso = formatIsoDate(
      cellDate.getUTCFullYear(),
      cellDate.getUTCMonth(),
      cellDate.getUTCDate(),
    );
    cells.push({
      iso,
      day: cellDate.getUTCDate(),
      inCurrentMonth: cellDate.getUTCMonth() === month && cellDate.getUTCFullYear() === year,
      isToday: iso === todayIso,
      isPast: iso < todayIso,
    });
  }

  return cells;
}
