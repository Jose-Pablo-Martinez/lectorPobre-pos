/**
 * @file ticketStoreOps.ts
 * @description Operaciones cohesivas sin estado Pinia para hidratar borradores, sincronizar
 * promociones automáticas (`RF-33`), asegurar continuidad de ticket activo y compartir PDF (`RF-16`).
 * @satisfies RF-08, RF-16, RF-33, RF-34, RNF-09, RC-03
 */
import type { PromotionWithTargets, TicketDetail } from '@/core/domain';
import type { HapticImpact } from '@/core/ports';
import { evaluateAutoPromotions } from '@/core/services/promotionEngine';
import { buildTicketPdf } from '@/core/services/ticketPdfBuilder';
import { getAppServices } from '@/platform/appServices';
import {
  buildPromoCartLines,
  buildTicketPdfFilename,
  computeManualDiscountsCents,
} from '../utils/ticketPromoHelpers';
import type { CatalogVariantSnapshot } from './catalogStore';

/** Emite feedback háptico tolerante a fallos para nunca interrumpir una venta en caja. */
export async function emitTicketHaptic(style: HapticImpact): Promise<void> {
  try {
    await getAppServices().feedback.impact(style);
  } catch {
    // La vibración nunca debe bloquear operaciones de venta en caja.
  }
}

/** Carga los tickets `'draft'` de la sesión ordenados de forma determinista por folio. */
export async function fetchHydratedDrafts(sessionId: string): Promise<readonly TicketDetail[]> {
  const { repos } = getAppServices();
  // Ordenar por folio monotónico garantiza secuencia estable incluso si dos tickets nacen en el mismo ms.
  const orderedHeaders = (await repos.tickets.listTicketsBySession(sessionId, 'draft')).toSorted(
    (a, b) => a.folio.localeCompare(b.folio),
  );
  const details = await Promise.all(
    orderedHeaders.map((ticket) => repos.tickets.getTicketDetail(ticket.id)),
  );
  return details.filter((detail): detail is TicketDetail => detail !== null);
}

/** Retira descuentos manuales cuando el subtotal reducido queda por debajo del total manual aplicado. */
export async function pruneOverflowManualDiscounts(detail: TicketDetail): Promise<number> {
  const manualTotal = computeManualDiscountsCents(detail.discounts);
  if (manualTotal <= detail.totals.subtotalCents) {
    return manualTotal;
  }
  const { repos } = getAppServices();
  const manualRows = detail.discounts.filter((discount) => discount.sourceType !== 'auto_promo');
  for (const discount of manualRows) {
    await repos.tickets.removeTicketDiscount(detail.ticket.id, discount.id);
  }
  return 0;
}

/** Parámetros para recalcular y persistir promociones automáticas sobre un borrador. */
export interface SyncDraftAutoPromotionsInput {
  readonly ticketId: string;
  readonly cachedActivePromotions: readonly PromotionWithTargets[] | null;
  readonly findVariantSnapshot: (variantId: string) => CatalogVariantSnapshot | null;
}

/** Sincroniza promociones automáticas de un borrador `'draft'` en SQLite 3FN. */
export async function syncDraftAutoPromotionsOp(
  input: SyncDraftAutoPromotionsInput,
): Promise<void> {
  const { repos, clock } = getAppServices();
  const detail = await repos.tickets.getTicketDetail(input.ticketId);
  if (!detail) {
    return;
  }
  if (detail.items.length === 0) {
    if (detail.discounts.length > 0) {
      await repos.tickets.clearDraftTicket(input.ticketId);
    }
    return;
  }
  const manualDiscountCents = await pruneOverflowManualDiscounts(detail);
  const promos =
    input.cachedActivePromotions ?? (await repos.promotions.listPromotions(true));
  const lines = buildPromoCartLines(detail.items, input.findVariantSnapshot);
  const evaluated = evaluateAutoPromotions({
    lines,
    promotions: promos,
    nowIso: clock.nowIso(),
    existingManualDiscountCents: manualDiscountCents,
  });
  await repos.tickets.syncAutoPromotions(input.ticketId, evaluated);
}

/**
 * Determina el borrador que debe quedar activo tras descartar o confirmar un ticket;
 * si no queda ninguno en la sesión, crea un reemplazo vacío en SQLite.
 */
export async function resolveRemainingOrReplacementDraftId(
  sessionId: string | null,
  preferredId?: string,
): Promise<string | undefined> {
  if (!sessionId) {
    return undefined;
  }
  const { repos } = getAppServices();
  const remaining = await fetchHydratedDrafts(sessionId);
  if (remaining.length === 0) {
    const replacement = await repos.tickets.createDraftTicket({ sessionId });
    return replacement.id;
  }
  return preferredId ?? remaining[0]?.ticket.id;
}

/** Genera el comprobante PDF puro en memoria y delega su compartición al adaptador de archivos. */
export async function shareTicketPdfOp(detail: TicketDetail): Promise<void> {
  const pdfBytes = buildTicketPdf(detail);
  const filename = buildTicketPdfFilename(detail.ticket.folio);
  await getAppServices().fileTransfer.saveAndShareBinary(
    filename,
    pdfBytes,
    'application/pdf',
    `Ticket ${detail.ticket.folio}`,
  );
}
