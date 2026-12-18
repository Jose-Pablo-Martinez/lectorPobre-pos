/**
 * @file sessionsCuts.integration.spec.ts
 * @description Pruebas reales SQLite 3FN de cortes de sesión, retención de 60 días y purga
 * (`IT-DB-08`), así como tarifas configurables `% + fija + IVA`, Pago Mixto y arqueo (`IT-DB-15`).
 * @satisfies RF-17..RF-23, RF-35, RF-37, RF-38, RNF-03, RNF-06
 */
import { describe, expect, it } from 'vitest';
import { expectAsyncAppError } from '../factories/assertAppError';
import { seedBaseCatalogAndSession, useSqliteTestHarness } from './sqliteTestHelper';

const openContext = useSqliteTestHarness();

describe('Sesiones, Cortes, Retención 60 días, Tarifas Variables y Pago Mixto [IT-DB-08, IT-DB-15]', () => {
  it('calcula corte excluyendo transferencia/terminal de caja física, retiene 60 días y purga sin afectar stock ni folios [IT-DB-08]', async () => {
    const activeCtx = await openContext({ initialIso: '2026-12-01T10:00:00.000Z' });
    expect(await activeCtx.sessions.getActiveSession()).toBeNull();
    const defaultSession = await activeCtx.sessions.getOrCreateActiveSession();
    expect(defaultSession.name).toBe('Sesión Bazar');
    expect((await activeCtx.sessions.getOrCreateActiveSession()).id).toBe(defaultSession.id);
    expect(await activeCtx.sessions.getArchivedSessionDetail('non-existent')).toBeNull();
    expect((await activeCtx.sessions.getArchivedSessionDetail(defaultSession.id))?.cut).toBeNull();
    expect(await activeCtx.sessions.listPaymentMethods()).toHaveLength(3);

    const { keychainsCat, session } = await seedBaseCatalogAndSession(activeCtx);

    const keychain = await activeCtx.products.createProduct({
      name: 'Llavero Luchador',
      categoryId: keychainsCat.id,
      stock: 20,
      priceCents: 10000,
      costCents: 3000,
    });
    const variantId = keychain.variants[0]!.id;

    // 3 ventas ($300 cash, $200 transfer, $100 terminal 5%), 1 cancelado y 1 borrador residual
    const tCash = await activeCtx.tickets.createDraftTicket({ sessionId: session.id });
    await activeCtx.tickets.upsertTicketItem({ ticketId: tCash.id, variantId, quantity: 3 });
    await activeCtx.tickets.confirmTicket({
      ticketId: tCash.id,
      payments: [{ paymentMethodCode: 'cash', amountCents: 30000 }],
    });

    const tTransfer = await activeCtx.tickets.createDraftTicket({ sessionId: session.id });
    await activeCtx.tickets.upsertTicketItem({ ticketId: tTransfer.id, variantId, quantity: 2 });
    await activeCtx.tickets.confirmTicket({
      ticketId: tTransfer.id,
      payments: [{ paymentMethodCode: 'transfer', amountCents: 20000 }],
    });

    const tTerm = await activeCtx.tickets.createDraftTicket({ sessionId: session.id });
    await activeCtx.tickets.upsertTicketItem({ ticketId: tTerm.id, variantId, quantity: 1 });
    await activeCtx.tickets.confirmTicket({
      ticketId: tTerm.id,
      payments: [{ paymentMethodCode: 'terminal', amountCents: 10000 }],
    });

    const tCancelled = await activeCtx.tickets.createDraftTicket({ sessionId: session.id });
    await activeCtx.tickets.upsertTicketItem({ ticketId: tCancelled.id, variantId, quantity: 1 });
    await activeCtx.tickets.cancelConfirmedTicket({ ticketId: tCancelled.id, restoreStock: true });

    await activeCtx.tickets.createDraftTicket({ sessionId: session.id }); // Borrador sin confirmar

    activeCtx.clock.setNow('2026-12-01T20:00:00.000Z');
    const closeResult = await activeCtx.sessions.closeSessionWithCut({
      sessionId: session.id,
      countedPhysicalCashCents: null,
      nextSessionName: 'Bazar Domingo',
      nextSessionType: 'bazar',
      nextOpeningCashFloatCents: 20000,
    });

    expect(closeResult.closedSession.status).toBe('closed');
    expect(closeResult.closedSession.retentionExpiresAt).toBe('2027-01-30T20:00:00.000Z');
    expect(closeResult.cut.physicalCashGrossCents).toBe(30000);
    expect(closeResult.cut.totalAllMethodsGrossCents).toBe(60000);
    expect(closeResult.cut.totalCommissionCents).toBe(500);
    expect(closeResult.cut.totalProductionCostCents).toBe(18000);
    expect(closeResult.cut.netProfitCents).toBe(41500);
    expect(closeResult.cut.confirmedTicketsCount).toBe(3);
    expect(closeResult.cut.cancelledTicketsCount).toBe(1);
    expect(closeResult.nextSession.status).toBe('active');
    expect(closeResult.nextSession.openingCashFloatCents).toBe(20000);

    // Consulta en memoria archivada conserva detalle completo
    const archived = await activeCtx.sessions.listArchivedSessions();
    expect(archived).toHaveLength(1);
    const archivedDetail = await activeCtx.sessions.getArchivedSessionDetail(session.id);
    expect(archivedDetail?.tickets).toHaveLength(4); // El borrador se descartó al cerrar
    expect(archivedDetail?.breakdowns).toHaveLength(3);

    // Purgar sesión archivada conserva stock actual y consecutivo monotónico LP-
    await expectAsyncAppError(
      () => activeCtx.sessions.purgeArchivedSession(closeResult.nextSession.id),
      'SESSION_ALREADY_CLOSED',
    );
    await activeCtx.sessions.purgeArchivedSession(session.id);
    expect(await activeCtx.sessions.listArchivedSessions()).toHaveLength(0);
    expect(await activeCtx.sessions.getArchivedSessionDetail(session.id)).toBeNull();
    expect((await activeCtx.products.getProductById(keychain.id))?.variants[0]?.stock).toBe(14);

    // Siguiente folio no repite 0001..0005 sino avanza a 0006
    const nextTicket = await activeCtx.tickets.createDraftTicket({
      sessionId: closeResult.nextSession.id,
    });
    expect(nextTicket.folio).toBe('LP-20261201-0006');
  });

  it('congela tarifa variable (% + fija + IVA), soporta Pago Mixto sin duplicar tickets y reconcilia arqueo [IT-DB-15]', async () => {
    const activeCtx = await openContext();
    const { keychainsCat, session } = await seedBaseCatalogAndSession(activeCtx);

    const updatedSession = await activeCtx.sessions.updateOpeningCashFloat(session.id, 50000);
    expect(updatedSession.openingCashFloatCents).toBe(50000);

    const printItem = await activeCtx.products.createProduct({
      name: 'Print Edición Especial',
      categoryId: keychainsCat.id,
      stock: 10,
      priceCents: 10000,
      costCents: 2500,
    });
    const variantId = printItem.variants[0]!.id;

    // 1. Configurar Terminal a 2.99% + $1.00 + 16% IVA -> sobre $500 = 1850 centavos ($18.50)
    await activeCtx.sessions.updatePaymentMethodFees('terminal', {
      commissionBps: 299,
      fixedFeeCents: 100,
      commissionTaxBps: 1600,
    });

    const t1 = await activeCtx.tickets.createDraftTicket({ sessionId: session.id });
    await activeCtx.tickets.upsertTicketItem({ ticketId: t1.id, variantId, quantity: 5 });
    const confirmedT1 = await activeCtx.tickets.confirmTicket({
      ticketId: t1.id,
      payments: [{ paymentMethodCode: 'terminal', amountCents: 50000 }],
    });
    expect(confirmedT1.totals.commissionCents).toBe(1850);

    // 2. Restaurar Terminal a 5% plano y cobrar Pago Mixto $180 ($100 cash + $80 terminal) -> $4.00 comisión solo sobre $80
    await activeCtx.sessions.updatePaymentMethodFees('terminal', {
      commissionBps: 500,
      fixedFeeCents: 0,
      commissionTaxBps: 0,
    });
    await activeCtx.products.updateVariant(variantId, { priceCents: 9000 });

    const t2Split = await activeCtx.tickets.createDraftTicket({ sessionId: session.id });
    await activeCtx.tickets.upsertTicketItem({ ticketId: t2Split.id, variantId, quantity: 2 });

    // Suma incorrecta rechazada por INVALID_AMOUNT
    await expectAsyncAppError(
      () =>
        activeCtx.tickets.confirmTicket({
          ticketId: t2Split.id,
          payments: [
            { paymentMethodCode: 'cash', amountCents: 10000 },
            { paymentMethodCode: 'terminal', amountCents: 7000 },
          ],
        }),
      'INVALID_AMOUNT',
    );

    const confirmedT2 = await activeCtx.tickets.confirmTicket({
      ticketId: t2Split.id,
      payments: [
        { paymentMethodCode: 'cash', amountCents: 10000 },
        { paymentMethodCode: 'terminal', amountCents: 8000 },
      ],
    });
    expect(confirmedT2.totals.paymentMethodCode).toBe('mixed');
    expect(confirmedT2.totals.commissionCents).toBe(400);

    // Ticket 1 conserva intacta su tarifa histórica congelada (1850)
    expect((await activeCtx.tickets.getTicketDetail(t1.id))?.totals.commissionCents).toBe(1850);

    // 3. Cierre con conteo físico $590.00 -> esperado $600.00 ($500 fondo + $100 cash) => discrepancia -$10.00
    const cutRes = await activeCtx.sessions.closeSessionWithCut({
      sessionId: session.id,
      countedPhysicalCashCents: 59000,
      nextSessionName: 'Turno Siguiente',
      nextSessionType: 'workshop',
    });

    expect(cutRes.cut.openingCashFloatCents).toBe(50000);
    expect(cutRes.cut.physicalCashGrossCents).toBe(10000);
    expect(cutRes.cut.expectedPhysicalCashCents).toBe(60000);
    expect(cutRes.cut.countedPhysicalCashCents).toBe(59000);
    expect(cutRes.cut.cashDiscrepancyCents).toBe(-1000);
    expect(cutRes.cut.totalCommissionCents).toBe(2250);
    expect(cutRes.cut.confirmedTicketsCount).toBe(2);

    // Validar guardas sobre sesión cerrada
    await expectAsyncAppError(
      () => activeCtx.sessions.updateOpeningCashFloat(session.id, 1000),
      'SESSION_ALREADY_CLOSED',
    );
    await expectAsyncAppError(
      () =>
        activeCtx.sessions.closeSessionWithCut({
          sessionId: session.id,
          countedPhysicalCashCents: null,
          nextSessionName: 'Repetida',
          nextSessionType: 'bazar',
        }),
      'SESSION_ALREADY_CLOSED',
    );
    await expectAsyncAppError(
      () => activeCtx.tickets.createDraftTicket({ sessionId: session.id }),
      'SESSION_ALREADY_CLOSED',
    );
  });
});
