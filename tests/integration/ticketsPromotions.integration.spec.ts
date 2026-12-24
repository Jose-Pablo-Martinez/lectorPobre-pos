/**
 * @file ticketsPromotions.integration.spec.ts
 * @description Pruebas reales SQLite 3FN de multi-ticket `'draft'`, `v_variant_available_stock`,
 * rollback ACID (`IT-DB-05`), cancelación (`IT-DB-06`) y motor/descuentos en `v_ticket_totals` (`IT-DB-14`).
 * @satisfies RF-08..RF-14, RF-32..RF-34, RF-38, RNF-06, RNF-09
 */
import { describe, expect, it } from 'vitest';
import { evaluateAutoPromotions } from '@/core/services/promotionEngine';
import { createProductRepository } from '@/database/repositories/productRepository';
import { createTicketRepository } from '@/database/repositories/ticketRepository';
import { NodeSqliteAdapter } from '@/platform/web/nodeSqliteAdapter';
import { expectAsyncAppError } from '../factories/assertAppError';
import { seedBaseCatalogAndSession, useSqliteTestHarness } from './sqliteTestHelper';

const openContext = useSqliteTestHarness();

describe('Tickets Multi-Borrador, Rollback ACID, Cancelación y Promos [IT-DB-04..06, IT-DB-14]', () => {
  it('soporta multi-ticket draft, persistencia en disco, precios en vivo y confirmación [IT-DB-04, RNF-09]', async () => {
    const activeCtx = await openContext({ onDisk: true });
    const { keychainsCat, session } = await seedBaseCatalogAndSession(activeCtx);

    const keychain = await activeCtx.products.createProduct({
      name: 'Llavero Ajolote',
      categoryId: keychainsCat.id,
      stock: 3,
      priceCents: 8000,
      costCents: 2500,
    });
    const variantId = keychain.variants[0]!.id;

    const ticketA = await activeCtx.tickets.createDraftTicket({
      sessionId: session.id,
      customerLabel: 'Mesa 1',
    });
    const ticketB = await activeCtx.tickets.createDraftTicket({
      sessionId: session.id,
      customerLabel: 'Mesa 2',
    });
    expect(ticketA.folio).toBe('LP-20261218-0001');
    expect(ticketB.folio).toBe('LP-20261218-0002');

    // Ticket A reserva 2 de 3 -> disponible baja a 1
    await activeCtx.tickets.upsertTicketItem({ ticketId: ticketA.id, variantId, quantity: 2 });
    expect((await activeCtx.products.getVariantStockAvailability(variantId))?.availableStock).toBe(
      1,
    );

    // Ticket B no puede reservar 2 cuando solo queda 1 disponible
    await expectAsyncAppError(
      () => activeCtx.tickets.upsertTicketItem({ ticketId: ticketB.id, variantId, quantity: 2 }),
      'INSUFFICIENT_STOCK',
    );
    // Ticket B sí puede reservar el último 1 disponible
    await activeCtx.tickets.upsertTicketItem({ ticketId: ticketB.id, variantId, quantity: 1 });

    // Rescate de precios en vivo mientras ticket sigue en draft (RF-12)
    await activeCtx.products.updateVariant(variantId, { priceCents: 9000 });
    expect((await activeCtx.tickets.getTicketDetail(ticketA.id))?.totals.grossTotalCents).toBe(
      18000,
    );

    // Cierre y reapertura física en disco: los 2 borradores persisten intactos (RNF-09)
    await activeCtx.db.close();
    const reopenedDb = new NodeSqliteAdapter();
    await reopenedDb.open(activeCtx.dbPath);
    const reopenedProducts = createProductRepository(reopenedDb, activeCtx.clock);
    const reopenedTickets = createTicketRepository(reopenedDb, activeCtx.clock);

    const recoveredA = await reopenedTickets.getTicketDetail(ticketA.id);
    expect(recoveredA?.ticket.status).toBe('draft');
    expect(recoveredA?.items[0]?.quantity).toBe(2);

    // Confirma Ticket A por Terminal (5 % = 900 centavos) y congela snapshots ante futuros cambios de precio
    const confirmedA = await reopenedTickets.confirmTicket({
      ticketId: ticketA.id,
      payments: [{ paymentMethodCode: 'terminal', amountCents: 18000 }],
    });
    expect(confirmedA.ticket.status).toBe('confirmed');
    expect(confirmedA.totals.commissionCents).toBe(900);
    expect(confirmedA.payments[0]?.appliedCommissionBps).toBe(500);

    await reopenedProducts.updateVariant(variantId, { priceCents: 11000 });
    expect((await reopenedTickets.getTicketDetail(ticketA.id))?.totals.grossTotalCents).toBe(18000);

    // Bloquea edición tras confirmar, rechaza vacíos y limpia ticket B antes de probar EMPTY_TICKET
    await expectAsyncAppError(
      () => reopenedTickets.upsertTicketItem({ ticketId: ticketA.id, variantId, quantity: 1 }),
      'TICKET_NOT_EDITABLE',
    );
    expect(await reopenedTickets.getTicketDetail('missing-ticket')).toBeNull();
    expect(await reopenedTickets.listTicketsBySession(session.id)).toHaveLength(2);
    expect(await reopenedTickets.listTicketsBySession(session.id, 'confirmed')).toHaveLength(1);
    await expectAsyncAppError(
      () =>
        reopenedTickets.upsertTicketItem({
          ticketId: ticketB.id,
          variantId: 'missing-var',
          quantity: 1,
        }),
      'VARIANT_NOT_FOUND',
    );
    await reopenedTickets.removeTicketItem(ticketB.id, variantId);
    await expectAsyncAppError(
      () =>
        reopenedTickets.confirmTicket({
          ticketId: ticketB.id,
          payments: [{ paymentMethodCode: 'cash', amountCents: 0 }],
        }),
      'EMPTY_TICKET',
    );
    await reopenedTickets.clearDraftTicket(ticketB.id);
    await reopenedTickets.discardDraftTicket(ticketB.id);
    expect(await reopenedTickets.getTicketDetail(ticketB.id)).toBeNull();
    await expectAsyncAppError(
      () => reopenedTickets.discardDraftTicket(ticketA.id),
      'TICKET_NOT_EDITABLE',
    );
    await reopenedDb.close();
    // Re-abre en context solo para que afterEach cierre/borre tempDir sin errores
    await activeCtx.db.open(activeCtx.dbPath);
  });

  it('hace rollback ACID total si el 2do artículo carece de stock [IT-DB-05]', async () => {
    const activeCtx = await openContext();
    const { keychainsCat, stickersCat, session } = await seedBaseCatalogAndSession(activeCtx);

    const item1 = await activeCtx.products.createProduct({
      name: 'Sticker Sol',
      categoryId: stickersCat.id,
      stock: 5,
      priceCents: 3000,
    });
    const item2 = await activeCtx.products.createProduct({
      name: 'Llavero Luna',
      categoryId: keychainsCat.id,
      stock: 2,
      priceCents: 7000,
    });
    const v1Id = item1.variants[0]!.id;
    const v2Id = item2.variants[0]!.id;

    const draft = await activeCtx.tickets.createDraftTicket({ sessionId: session.id });
    await activeCtx.tickets.upsertTicketItem({ ticketId: draft.id, variantId: v1Id, quantity: 2 });
    await activeCtx.tickets.upsertTicketItem({ ticketId: draft.id, variantId: v2Id, quantity: 2 });

    // Se descuenta stock físico de v2 antes de confirmar para provocar falla atómica en el 2do ítem
    await activeCtx.inventory.adjustVariantStock({
      variantId: v2Id,
      quantityDelta: -1,
      movementType: 'manual_adjust',
      reason: 'Salida externa simultánea',
    });

    await expectAsyncAppError(
      () =>
        activeCtx.tickets.confirmTicket({
          ticketId: draft.id,
          payments: [{ paymentMethodCode: 'cash', amountCents: 20000 }],
        }),
      'INSUFFICIENT_STOCK',
    );

    const afterItem1 = await activeCtx.products.getProductById(item1.id);
    const afterDraft = await activeCtx.tickets.getTicketDetail(draft.id);
    const kardexV1 = await activeCtx.inventory.listMovementsByVariant(v1Id);

    // Ítem 1 intacto, ticket sigue 'draft', 0 ticket_payments y 0 ticket_sale en Kardex
    expect(afterItem1?.variants[0]?.stock).toBe(5);
    expect(afterDraft?.ticket.status).toBe('draft');
    expect(afterDraft?.payments).toHaveLength(0);
    expect(kardexV1.filter((m) => m.movementType === 'ticket_sale')).toHaveLength(0);
  });

  it('cancela ticket decidiendo restaurar o no el stock en Kardex [IT-DB-06]', async () => {
    const activeCtx = await openContext();
    const { stickersCat, session } = await seedBaseCatalogAndSession(activeCtx);

    const sticker = await activeCtx.products.createProduct({
      name: 'Sticker Máscara',
      categoryId: stickersCat.id,
      stock: 10,
      priceCents: 4000,
    });
    const variantId = sticker.variants[0]!.id;

    const ticketA = await activeCtx.tickets.createDraftTicket({ sessionId: session.id });
    await activeCtx.tickets.upsertTicketItem({ ticketId: ticketA.id, variantId, quantity: 3 });
    await activeCtx.tickets.confirmTicket({
      ticketId: ticketA.id,
      payments: [{ paymentMethodCode: 'cash', amountCents: 12000 }],
    });

    const ticketB = await activeCtx.tickets.createDraftTicket({ sessionId: session.id });
    await activeCtx.tickets.upsertTicketItem({ ticketId: ticketB.id, variantId, quantity: 2 });
    await activeCtx.tickets.confirmTicket({
      ticketId: ticketB.id,
      payments: [{ paymentMethodCode: 'cash', amountCents: 8000 }],
    });

    const ticketDraft = await activeCtx.tickets.createDraftTicket({ sessionId: session.id });
    const cancelledDraft = await activeCtx.tickets.cancelConfirmedTicket({
      ticketId: ticketDraft.id,
      restoreStock: true,
      reason: 'Cliente desistió',
    });
    expect(cancelledDraft.ticket.stockRestoredOnCancel).toBeNull();

    // Ticket A devuelve 3 piezas (stock 5 -> 8)
    const cancelledA = await activeCtx.tickets.cancelConfirmedTicket({
      ticketId: ticketA.id,
      restoreStock: true,
      reason: 'Devolución en bazar',
    });
    expect(cancelledA.ticket.stockRestoredOnCancel).toBe(true);
    expect((await activeCtx.products.getProductById(sticker.id))?.variants[0]?.stock).toBe(8);

    // Ticket B no devuelve piezas (stock se queda en 8 + auditoría ticket_cancel_no_restore)
    const cancelledB = await activeCtx.tickets.cancelConfirmedTicket({
      ticketId: ticketB.id,
      restoreStock: false,
      reason: 'Pieza ya abierta por el cliente',
    });
    expect(cancelledB.ticket.stockRestoredOnCancel).toBe(false);
    expect((await activeCtx.products.getProductById(sticker.id))?.variants[0]?.stock).toBe(8);

    const kardex = await activeCtx.inventory.listMovementsByVariant(variantId);
    expect(kardex.map((m) => m.movementType)).toContain('ticket_cancel_restore');
    expect(kardex.map((m) => m.movementType)).toContain('ticket_cancel_no_restore');

    await expectAsyncAppError(
      () => activeCtx.tickets.cancelConfirmedTicket({ ticketId: ticketB.id, restoreStock: false }),
      'TICKET_NOT_EDITABLE',
    );
  });

  it('persiste promociones 3FN, evita producto cartesiano en v_ticket_totals y congela snapshots [IT-DB-14]', async () => {
    const activeCtx = await openContext();
    const { stickersCat, session } = await seedBaseCatalogAndSession(activeCtx);

    const sticker = await activeCtx.products.createProduct({
      name: 'Sticker Luchador',
      categoryId: stickersCat.id,
      stock: 20,
      priceCents: 2000,
      costCents: 400,
    });
    const variantId = sticker.variants[0]!.id;

    // 3x$50 ($5,000 centavos) sobre categoría Stickers
    const promo = await activeCtx.promotions.createPromotion({
      name: 'Paquete 3x$50 Stickers',
      promoType: 'bundle_price',
      scopeType: 'category',
      minQty: 3,
      bundlePriceCents: 5000,
      priority: 10,
      isStackable: true,
      targets: [{ targetType: 'category', categoryId: stickersCat.id }],
    });
    expect(promo.targets).toHaveLength(1);

    const updatedPromo = await activeCtx.promotions.updatePromotion(promo.id, {
      name: 'Promo 3x$50 Stickers',
      promoType: 'bundle_price',
      scopeType: 'category',
      minQty: 3,
      bundlePriceCents: 5000,
      priority: 5,
      isStackable: true,
      targets: [{ targetType: 'category', categoryId: stickersCat.id }],
    });
    expect(updatedPromo.name).toBe('Promo 3x$50 Stickers');
    expect(await activeCtx.promotions.listPromotions(true)).toHaveLength(1);

    const draft = await activeCtx.tickets.createDraftTicket({ sessionId: session.id });
    const afterItem = await activeCtx.tickets.upsertTicketItem({
      ticketId: draft.id,
      variantId,
      quantity: 3,
    });

    const autoDiscounts = evaluateAutoPromotions({
      lines: [
        {
          ticketItemId: afterItem.items[0]!.id,
          variantId,
          productId: sticker.id,
          categoryId: stickersCat.id,
          subcategoryIds: [],
          unitPriceCents: 2000,
          quantity: 3,
        },
      ],
      promotions: [updatedPromo],
      nowIso: activeCtx.clock.nowIso(),
    });
    expect(autoDiscounts[0]?.appliedAmountCents).toBe(1000);

    await activeCtx.tickets.syncAutoPromotions(draft.id, autoDiscounts);
    const withManual = await activeCtx.tickets.addManualDiscount({
      ticketId: draft.id,
      sourceType: 'house_discount',
      discountKind: 'fixed_cents',
      labelSnapshot: 'Descuento amigo',
      appliedAmountCents: 500,
      reason: 'Cliente frecuente',
    });

    // Subtotal 3 * $20 = $60 (6000) - $10 promo (1000) - $5 manual (500) = $45 neto (4500), sin multiplicarse por 2 filas!
    expect(withManual.totals.subtotalCents).toBe(6000);
    expect(withManual.totals.discountCents).toBe(1500);
    expect(withManual.totals.grossTotalCents).toBe(4500);

    // Eliminar descuento manual restaura neto a 5000 y luego se vuelve a aplicar cortesía/descuento
    const manualId = withManual.discounts.find((d) => d.sourceType === 'house_discount')!.id;
    const afterRemoveDiscount = await activeCtx.tickets.removeTicketDiscount(draft.id, manualId);
    expect(afterRemoveDiscount.totals.grossTotalCents).toBe(5000);
    await activeCtx.tickets.addManualDiscount({
      ticketId: draft.id,
      sourceType: 'house_discount',
      discountKind: 'fixed_cents',
      labelSnapshot: 'Descuento amigo',
      appliedAmountCents: 500,
    });

    // Rechazo si método de pago está desactivado en SQLite
    await activeCtx.db.execute("UPDATE payment_methods SET is_active = 0 WHERE code = 'transfer'");
    await expectAsyncAppError(
      () =>
        activeCtx.tickets.confirmTicket({
          ticketId: draft.id,
          payments: [{ paymentMethodCode: 'transfer', amountCents: 4500 }],
        }),
      'INVALID_AMOUNT',
    );
    await activeCtx.db.execute("UPDATE payment_methods SET is_active = 1 WHERE code = 'transfer'");

    // Exceso > subtotal rechazado antes de escribir
    await expectAsyncAppError(
      () =>
        activeCtx.tickets.addManualDiscount({
          ticketId: draft.id,
          sourceType: 'courtesy',
          discountKind: 'fixed_cents',
          labelSnapshot: 'Exceso',
          appliedAmountCents: 5000,
        }),
      'INVALID_AMOUNT',
    );

    await activeCtx.tickets.confirmTicket({
      ticketId: draft.id,
      payments: [{ paymentMethodCode: 'cash', amountCents: 4500 }],
    });

    // Eliminar la promoción maestra conserva el descuento congelado en el ticket confirmado
    await activeCtx.promotions.deletePromotion(promo.id);
    const archivedTicket = await activeCtx.tickets.getTicketDetail(draft.id);
    expect(archivedTicket?.discounts).toHaveLength(2);
    const archivedPromoDiscount = archivedTicket?.discounts.find(
      (d) => d.sourceType === 'auto_promo',
    );
    expect(archivedPromoDiscount?.promotionId).toBeNull();
    expect(archivedPromoDiscount?.labelSnapshot).toBe('Promo 3x$50 Stickers');

    // Segunda promoción inactiva con múltiples targets + consultas de lectura/faltante
    await activeCtx.promotions.createPromotion({
      name: 'Descuento Fijo Inactivo',
      promoType: 'fixed_amount_off',
      scopeType: 'product',
      discountCents: 500,
      isStackable: false,
      isAutoApply: false,
      isActive: false,
      targets: [
        { targetType: 'product', productId: sticker.id },
        { targetType: 'product', productId: sticker.id, requiredQty: 2 },
      ],
    });
    expect(await activeCtx.promotions.listPromotions()).toHaveLength(1);
    expect(await activeCtx.promotions.listPromotions(true)).toHaveLength(0);
    expect(await activeCtx.promotions.getPromotionById('missing')).toBeNull();

    // Errores esperados en CRUD de promociones y secuencia monotónica
    await expectAsyncAppError(
      () =>
        activeCtx.promotions.updatePromotion('missing', {
          name: 'X',
          promoType: 'fixed_amount_off',
          scopeType: 'all',
          discountCents: 100,
          targets: [],
        }),
      'PROMOTION_NOT_FOUND',
    );
    await expectAsyncAppError(
      () => activeCtx.promotions.deletePromotion('missing'),
      'PROMOTION_NOT_FOUND',
    );
    await activeCtx.db.execute("DELETE FROM app_settings WHERE key = 'last_ticket_seq'");
    await expectAsyncAppError(
      () => activeCtx.tickets.createDraftTicket({ sessionId: session.id }),
      'MIGRATION_FAILED',
    );
    await expectAsyncAppError(
      () =>
        activeCtx.promotions.createPromotion({
          name: 'Inválida',
          promoType: 'percent_off',
          scopeType: 'all',
          discountBps: null,
          targets: [],
        }),
      'INVALID_PROMOTION_RULE',
    );
  });
});
