/**
 * @file ticketDisplay.ts
 * @description Helpers puros compartidos para presentar etiquetas y conteos de tickets borrador
 * de forma consistente entre pestañas, lista vertical, encabezado y modales de confirmación.
 * @satisfies RF-08, RF-09, RF-10
 */
import type { TicketDetail } from '@/core/domain';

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
  const folioSuffix = detail.ticket.folio.split('-').at(-1);
  return folioSuffix ? `Ticket #${Number(folioSuffix)}` : `Ticket ${index + 1}`;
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
