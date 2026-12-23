/**
 * @file ticketDisplay.ts
 * @description Helpers puros compartidos para presentar etiquetas y conteos de tickets borrador
 * de forma consistente entre pestañas, lista vertical, encabezado y modales de confirmación.
 * @satisfies RF-08, RF-09, RF-10
 */
import type { TicketDetail } from '@/core/domain';

/** Límite máximo de caracteres permitido para la referencia opcional del ticket. */
export const MAX_TICKET_LABEL_LENGTH = 24;

/**
 * Determina si el ticket tiene una referencia personalizada distinta del folio automático.
 *
 * @param detail - Detalle completo del borrador.
 * @returns `true` cuando `customerLabel` contiene texto no vacío.
 */
export function hasCustomCustomerLabel(detail: TicketDetail): boolean {
  return (detail.ticket.customerLabel?.trim().length ?? 0) > 0;
}

/**
 * Obtiene el nombre legible del ticket priorizando la referencia del cliente sobre el folio corto.
 *
 * @param detail - Detalle completo del borrador.
 * @param index - Posición opcional dentro de la lista abierta como respaldo.
 * @returns Etiqueta corta en español (ej. `"Mesa 2"` o `"Ticket #4"`).
 */
export function getTicketDisplayLabel(detail: TicketDetail, index = 0): string {
  const custom = detail.ticket.customerLabel?.trim() ?? '';
  if (custom.length > 0) {
    return custom;
  }
  if (detail.ticket.sessionNumber && detail.ticket.sessionNumber > 0) {
    return `Ticket #${detail.ticket.sessionNumber}`;
  }
  const folioSuffix = detail.ticket.folio.split('-').at(-1);
  return folioSuffix ? `Ticket #${Number(folioSuffix)}` : `Ticket ${index + 1}`;
}

/**
 * Formatea el objeto directo en preguntas de modal evitando redundancia en folios automáticos.
 *
 * @param detail - Detalle completo del borrador.
 * @param index - Posición opcional dentro de la lista abierta.
 * @returns `'el ticket "Mesa 2"'` o `'el Ticket #9'`.
 */
export function formatTicketQuestionTarget(detail: TicketDetail, index = 0): string {
  const label = getTicketDisplayLabel(detail, index);
  return hasCustomCustomerLabel(detail) ? `el ticket "${label}"` : `el ${label}`;
}

/**
 * Construye el título en infinitivo del modal de eliminación de un borrador.
 *
 * @param detail - Detalle completo del borrador.
 * @param index - Posición opcional dentro de la lista abierta.
 * @returns Pregunta concisa en infinitivo.
 */
export function formatDeleteTicketTitle(detail: TicketDetail, index = 0): string {
  return `¿Eliminar ${formatTicketQuestionTarget(detail, index)}?`;
}

/**
 * Construye el título en infinitivo del modal de vaciado de un borrador.
 *
 * @param detail - Detalle completo del borrador.
 * @param index - Posición opcional dentro de la lista abierta.
 * @returns Pregunta concisa en infinitivo.
 */
export function formatClearTicketTitle(detail: TicketDetail, index = 0): string {
  return `¿Vaciar ${formatTicketQuestionTarget(detail, index)}?`;
}

/**
 * Resume de forma cuantitativa las piezas reservadas que se liberarán al vaciar o eliminar.
 *
 * @param units - Total entero de piezas contenidas en el borrador.
 * @returns Oración impersonal en singular o plural.
 */
export function formatReleasedPiecesMessage(units: number): string {
  return units === 1 ? 'Se liberará 1 pieza reservada.' : `Se liberarán ${units} piezas reservadas.`;
}

function formatTicketToastSubject(detail: TicketDetail, index = 0): string {
  const label = getTicketDisplayLabel(detail, index);
  return hasCustomCustomerLabel(detail) ? `Ticket "${label}"` : label;
}

/**
 * Construye el mensaje breve de toast al crear un borrador.
 *
 * @param detail - Detalle del borrador recién creado.
 * @param index - Posición opcional dentro de la lista abierta.
 * @returns Texto breve sin exclamaciones (ej. `'Ticket "Mesa 2" creado'` o `'Ticket #9 creado'`).
 */
export function formatTicketCreatedToast(detail: TicketDetail, index = 0): string {
  return `${formatTicketToastSubject(detail, index)} creado`;
}

/**
 * Construye el mensaje breve de toast al eliminar un borrador.
 *
 * @param detail - Detalle del borrador eliminado.
 * @param index - Posición opcional dentro de la lista abierta.
 * @returns Texto breve sin exclamaciones (ej. `'Ticket "Mesa 2" eliminado'` o `'Ticket #9 eliminado'`).
 */
export function formatTicketDeletedToast(detail: TicketDetail, index = 0): string {
  return `${formatTicketToastSubject(detail, index)} eliminado`;
}

/**
 * Suma el número total de piezas físicas contenidas en los renglones de un borrador.
 *
 * @param detail - Detalle completo del borrador.
 * @returns Cantidad entera total de piezas (`>= 0`).
 */
export function getTicketItemsCount(detail: TicketDetail): number {
  return detail.items.reduce((sum, item) => sum + item.quantity, 0);
}
