/**
 * @file sessionFormatters.ts
 * @description Etiquetas en español, opciones táctiles, parseo MXN seguro, estado de retención
 * de 60 días y generación lineal de nombres de archivo PDF para el módulo Sesiones y Cortes.
 * @satisfies RF-16, RF-17, RF-20, RF-21, RF-23, RF-37, RNF-06
 */
import type {
  PaymentMethodCode,
  TicketPayment,
  TicketStatus,
  WorkSessionType,
} from '@/core/domain';
import { parseMxnInputToCents } from '@/core/services/money';
import type { TouchSelectOption } from '@/shared/components/TouchSelect.vue';
import { buildSafeDocumentFilename } from '@/shared/utils/formatDate';

const MS_PER_DAY = 86_400_000;

/** Etiquetas legibles en español para `work_sessions.session_type`. */
export const SESSION_TYPE_LABELS: Readonly<Record<WorkSessionType, string>> = {
  bazar: 'Bazar',
  lucha_libre: 'Lucha Libre',
  tsunami: 'Tsunami',
  filey: 'FILEY',
  workshop: 'Tienda',
  other: 'Otro evento',
};

/** Opciones táctiles del selector de tipo de sesión. */
export const SESSION_TYPE_OPTIONS: readonly TouchSelectOption[] = [
  { value: 'bazar', label: 'Bazar' },
  { value: 'lucha_libre', label: 'Lucha Libre' },
  { value: 'tsunami', label: 'Tsunami' },
  { value: 'filey', label: 'FILEY' },
  { value: 'workshop', label: 'Tienda' },
  { value: 'other', label: 'Otro evento' },
];

/** Opciones de filtro por tipo de evento en historial archivado. */
export const SESSION_TYPE_FILTER_OPTIONS: readonly TouchSelectOption[] = [
  { value: 'all', label: 'Todos los eventos' },
  ...SESSION_TYPE_OPTIONS,
];

/** Etiquetas canónicas para los estados de ticket mostrados en historial de sesión. */
export const TICKET_STATUS_LABELS: Readonly<Record<TicketStatus, string>> = {
  draft: 'Borrador',
  confirmed: 'Confirmado',
  cancelled: 'Cancelado',
};

/** Etiquetas operativas de métodos de pago en el desglose de corte (`session_cut_breakdowns`). */
export const SESSION_PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethodCode, string>> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  terminal: 'Terminal',
};

/**
 * Resume textualmente los métodos de pago de un ticket (pago único o Pago Mixto `RF-38`).
 *
 * @param payments - Tramos persistidos en `ticket_payments`.
 * @returns Etiqueta corta en español para tarjetas de historial.
 * @satisfies RF-16, RF-38
 */
export function formatTicketPaymentLabel(
  payments: readonly Pick<TicketPayment, 'paymentMethodCode'>[],
): string {
  if (payments.length === 0) {
    return 'Sin registro';
  }
  if (payments.length === 1) {
    return SESSION_PAYMENT_METHOD_LABELS[payments[0]!.paymentMethodCode];
  }
  return `Pago mixto (${payments.length} métodos)`;
}

/**
 * Parsea un importe MXN obligatorio (`""` → `0`) sin lanzar excepciones al escribir.
 *
 * @param raw - Cadena en pesos MXN.
 * @returns Entero en centavos `>= 0` o `null` si el formato es inválido.
 * @satisfies RF-37, RNF-06
 */
export function parseNonNegativeMxnCents(raw: string): number | null {
  const clean = raw.trim();
  if (clean.length === 0) {
    return 0;
  }
  try {
    return parseMxnInputToCents(clean);
  } catch {
    return null;
  }
}

/**
 * Parsea un importe MXN opcional (`""` → `null` representando sin conteo/valor capturado).
 *
 * @param raw - Cadena opcional en pesos MXN.
 * @returns `{ ok: true, value }` con centavos enteros o `null`, o `{ ok: false }` si es inválido.
 * @satisfies RF-20, RF-37, RNF-06
 */
export function parseOptionalMxnCents(
  raw: string,
): { readonly ok: true; readonly value: number | null } | { readonly ok: false } {
  const clean = raw.trim();
  if (clean.length === 0) {
    return { ok: true, value: null };
  }
  const cents = parseNonNegativeMxnCents(clean);
  if (cents === null) {
    return { ok: false };
  }
  return { ok: true, value: cents };
}

/** Convierte centavos enteros a cadena decimal editable sin `$` (`50000` → `'500.00'`). */
export function formatCentsForInput(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    return '';
  }
  return (cents / 100).toFixed(2);
}

/**
 * Determina si una sesión archivada aún permanece dentro del periodo de retención de `60 días`.
 *
 * @param retentionExpiresAt - Fecha límite ISO-8601 UTC (`retention_expires_at`).
 * @param nowIso - Fecha actual ISO-8601 UTC del reloj inyectable.
 * @returns `true` si todavía está vigente y requiere doble confirmación para purgar (`RF-23`).
 * @satisfies RF-21, RF-23
 */
export function isWithinRetentionPeriod(
  retentionExpiresAt: string | null,
  nowIso: string,
): boolean {
  if (!retentionExpiresAt) {
    return false;
  }
  const expiresMs = Date.parse(retentionExpiresAt);
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(expiresMs) || Number.isNaN(nowMs)) {
    return false;
  }
  return nowMs < expiresMs;
}

/** Calcula los días completos restantes de retención (`0` si ya expiró). */
export function getRemainingRetentionDays(
  retentionExpiresAt: string | null,
  nowIso: string,
): number {
  if (!retentionExpiresAt) {
    return 0;
  }
  const expiresMs = Date.parse(retentionExpiresAt);
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(expiresMs) || Number.isNaN(nowMs) || nowMs >= expiresMs) {
    return 0;
  }
  return Math.ceil((expiresMs - nowMs) / MS_PER_DAY);
}

/** Genera nombre de archivo PDF seguro para compartir comprobantes de ticket (`LP-...`). */
export function buildTicketPdfFilename(folio: string): string {
  return buildSafeDocumentFilename('ticket', folio, 'venta');
}
