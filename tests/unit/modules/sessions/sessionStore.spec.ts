/**
 * @file sessionStore.spec.ts
 * @description Pruebas reales de `useSessionStore` sobre SQLite 3FN (`better-sqlite3`) + `FakeClock`:
 * edición de jornada y fondo inicial, corte en vivo con Pago Mixto + Terminal 5 %, cancelación
 * con/sin devolución de stock, exportación Ticket PDF, archivo de 60 días y purga aislada.
 * @satisfies RF-14, RF-16, RF-17..RF-23, RF-37, RNF-06, RC-03
 */
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/core/domain';
import { useSessionStore } from '@/modules/sessions/store/sessionStore';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

let ctx: PosTestContext;

beforeEach(async () => {
  setActivePinia(createPinia());
  ctx = await setupPosTestServices();
});

afterEach(async () => {
  await ctx.cleanup();
});

describe('useSessionStore — sesiones, cortes, cancelaciones, PDF y retención 60 días', () => {
  it('actualiza jornada/fondo, calcula corte con Pago Mixto y arqueo, y exporta Ticket PDF', async () => {
    const seeded = await seedSamplePosCatalog(ctx.services);
    const store = useSessionStore();
    await store.loadActiveSession();
    expect(store.activeSession).not.toBeNull();
    expect(store.hasActiveSession).toBe(true);

    // Actualizar metadatos y fondo inicial $500.00
    const updated = await store.updateSessionMetadata({
      name: 'Bazar Primavera',
      sessionType: 'bazar',
      location: 'Parque Santa Lucía',
      openingCashFloatCents: 50000,
    });
    expect(updated?.openingCashFloatCents).toBe(50000);

    // Crear venta confirmada con Pago Mixto ($70 efectivo + $60 terminal 5 %)
    // simplePin price = $65, cost = $20 -> 2 pzas = $130 gross, $40 cost
    const ticket = await ctx.services.repos.tickets.createDraftTicket({
      sessionId: store.activeSession!.id,
      customerLabel: 'Mesa 4',
    });
    await ctx.services.repos.tickets.upsertTicketItem({
      ticketId: ticket.id,
      variantId: seeded.simplePin.variants[0]!.id,
      quantity: 2,
    });
    await ctx.services.repos.tickets.confirmTicket({
      ticketId: ticket.id,
      payments: [
        { paymentMethodCode: 'cash', amountCents: 7000 },
        { paymentMethodCode: 'terminal', amountCents: 6000 },
      ],
    });

    await store.loadActiveSession();
    expect(store.activeTickets).toHaveLength(1);

    // Corte en vivo con arqueo contado $10 abajo ($560 vs $570 esperados)
    const live = store.getLiveCutSummary(56000);
    expect(live).toMatchObject({
      openingCashFloatCents: 50000,
      physicalCashGrossCents: 7000,
      expectedPhysicalCashCents: 57000,
      countedPhysicalCashCents: 56000,
      cashDiscrepancyCents: -1000,
      totalAllMethodsGrossCents: 13000,
      totalCommissionCents: 300,
      totalProductionCostCents: 4000,
      grossProfitBeforeFeesCents: 9000,
      netProfitCents: 8700,
    });

    // Exportar Ticket PDF
    const shared = await store.exportTicketPdf(ticket.id);
    expect(shared).toBe(true);
    expect(ctx.sharedBinaries[0]?.filename).toMatch(/^ticket-lp-/);

    // Cancelación de compartición no registra error
    vi.spyOn(ctx.services.fileTransfer, 'saveAndShareBinary').mockRejectedValueOnce(
      new AppError('FILE_TRANSFER_CANCELLED', 'Cancelado'),
    );
    expect(await store.exportTicketPdf(ticket.id)).toBe(false);
    expect(store.errorMessage).toBeNull();
    expect(await store.exportTicketPdf('no-existe')).toBe(false);

    // Cerrar sesión y comprobar retención de 60 días + purga sin afectar catálogo ni aliados
    const partner = await ctx.services.repos.partners.createPartner({
      name: 'Casa Esmeralda',
      businessModel: 'consignment',
      defaultCommissionBps: 2000,
    });
    const closed = await store.executeSessionCut({
      countedPhysicalCashCents: 59000,
      nextSessionName: 'Siguiente Bazar',
      nextSessionType: 'workshop',
      nextSessionLocation: 'Estudio',
      nextOpeningCashFloatCents: 20000,
    });
    expect(closed?.closedSession.status).toBe('closed');
    expect(closed?.nextSession.openingCashFloatCents).toBe(20000);
    expect(store.archivedSessions).toHaveLength(1);

    const archiveDetail = await store.loadArchivedSessionDetail(closed!.closedSession.id);
    expect(archiveDetail?.tickets).toHaveLength(1);
    expect(await store.loadArchivedSessionDetail('no-existe')).toBeNull();

    // Verifica que el consecutivo visible por sesión reinicia en 1 mientras el folio global sigue subiendo
    expect(ticket.sessionNumber).toBe(1);
    const nextTicket = await ctx.services.repos.tickets.createDraftTicket({
      sessionId: closed!.nextSession.id,
    });
    expect(nextTicket.sessionNumber).toBe(1);
    expect(nextTicket.folio).not.toBe(ticket.folio);

    // Un borrador vacío no activa alerta de corte; uno con artículos sí suma contador y piezas
    await store.loadActiveSession();
    expect(store.draftTicketsCount).toBe(0);
    expect(store.draftReservedPiecesCount).toBe(0);
    await ctx.services.repos.tickets.upsertTicketItem({
      ticketId: nextTicket.id,
      variantId: seeded.multiKeychain.variants[1]!.id,
      quantity: 2,
    });
    await store.loadActiveSession();
    expect(store.draftTicketsCount).toBe(1);
    expect(store.draftReservedPiecesCount).toBe(2);

    expect(await store.purgeArchivedSession(closed!.closedSession.id)).toBe(true);
    expect(store.archivedSessions).toHaveLength(0);
    expect(store.selectedArchiveDetail).toBeNull();
    expect(await ctx.services.repos.partners.getPartnerById(partner.id)).not.toBeNull();
    expect(await ctx.services.repos.products.listProductsWithVariants(true)).toHaveLength(3);
  });

  it('cancela tickets confirmados eligiendo devolver o no piezas al inventario', async () => {
    const seeded = await seedSamplePosCatalog(ctx.services);
    const store = useSessionStore();
    await store.loadActiveSession();
    const variantId = seeded.simplePin.variants[0]!.id;
    const initialStock = seeded.simplePin.variants[0]!.stock;

    // Venta 1: cancelar devolviendo stock
    const t1 = await ctx.services.repos.tickets.createDraftTicket({
      sessionId: store.activeSession!.id,
    });
    await ctx.services.repos.tickets.upsertTicketItem({ ticketId: t1.id, variantId, quantity: 1 });
    await ctx.services.repos.tickets.confirmTicket({
      ticketId: t1.id,
      payments: [{ paymentMethodCode: 'cash', amountCents: 6500 }],
    });
    const c1 = await store.cancelConfirmedTicket(t1.id, true, 'Devolución cliente');
    expect(c1?.ticket.status).toBe('cancelled');
    const afterRestore = await ctx.services.repos.products.getProductById(seeded.simplePin.id);
    expect(afterRestore?.variants[0]?.stock).toBe(initialStock);

    // Venta 2: cancelar SIN devolver stock
    const t2 = await ctx.services.repos.tickets.createDraftTicket({
      sessionId: store.activeSession!.id,
    });
    await ctx.services.repos.tickets.upsertTicketItem({ ticketId: t2.id, variantId, quantity: 1 });
    await ctx.services.repos.tickets.confirmTicket({
      ticketId: t2.id,
      payments: [{ paymentMethodCode: 'transfer', amountCents: 6500 }],
    });
    const c2 = await store.cancelConfirmedTicket(t2.id, false, 'Merma');
    expect(c2?.ticket.status).toBe('cancelled');
    const afterNoRestore = await ctx.services.repos.products.getProductById(seeded.simplePin.id);
    expect(afterNoRestore?.variants[0]?.stock).toBe(initialStock - 1);
  });

  it('maneja errores de SQLite sin romper el estado reactivo', async () => {
    const store = useSessionStore();
    expect(store.getLiveCutSummary(null)).toBeNull();
    expect(await store.updateSessionMetadata({ name: 'Sin sesión' })).toBeNull();
    expect(
      await store.executeSessionCut({
        countedPhysicalCashCents: null,
        nextSessionName: 'Nueva',
        nextSessionType: 'bazar',
        nextSessionLocation: null,
        nextOpeningCashFloatCents: 0,
      }),
    ).toBeNull();

    vi.spyOn(ctx.services.repos.sessions, 'getOrCreateActiveSession').mockRejectedValueOnce(
      new Error('fallo carga'),
    );
    await store.loadActiveSession();
    expect(store.errorMessage).not.toBeNull();

    vi.spyOn(ctx.services.repos.sessions, 'listArchivedSessions').mockRejectedValueOnce(
      new Error('fallo archivo'),
    );
    await store.loadArchivedSessions();
    expect(store.errorMessage).not.toBeNull();

    vi.spyOn(ctx.services.repos.sessions, 'getArchivedSessionDetail').mockRejectedValueOnce(
      new Error('fallo detalle'),
    );
    expect(await store.loadArchivedSessionDetail('x')).toBeNull();

    vi.spyOn(ctx.services.repos.sessions, 'purgeArchivedSession').mockRejectedValueOnce(
      new Error('fallo purga'),
    );
    expect(await store.purgeArchivedSession('x')).toBe(false);
    expect(store.errorMessage).not.toBeNull();

    // Cubre errores en updateSessionMetadata, cancelConfirmedTicket, exportTicketPdf y executeSessionCut
    await store.loadActiveSession();
    vi.spyOn(ctx.services.repos.sessions, 'updateActiveSessionMetadata').mockRejectedValueOnce(
      new Error('fallo meta'),
    );
    expect(await store.updateSessionMetadata({ name: 'Prueba Error' })).toBeNull();

    vi.spyOn(ctx.services.repos.tickets, 'cancelConfirmedTicket').mockRejectedValueOnce(
      new Error('fallo cancel'),
    );
    expect(await store.cancelConfirmedTicket('t-err', true)).toBeNull();

    vi.spyOn(ctx.services.repos.tickets, 'getTicketDetail').mockRejectedValueOnce(
      new Error('fallo pdf'),
    );
    expect(await store.exportTicketPdf('t-err')).toBe(false);

    vi.spyOn(ctx.services.repos.sessions, 'closeSessionWithCut').mockRejectedValueOnce(
      new Error('fallo corte'),
    );
    expect(
      await store.executeSessionCut({
        countedPhysicalCashCents: null,
        nextSessionName: 'Sig',
        nextSessionType: 'bazar',
        nextSessionLocation: null,
        nextOpeningCashFloatCents: 0,
      }),
    ).toBeNull();
    expect(store.errorMessage).not.toBeNull();

    // Cubre validaciones de sessionRepository.updateActiveSessionMetadata
    await expect(
      ctx.services.repos.sessions.updateActiveSessionMetadata(store.activeSession!.id, {
        name: 'a',
      }),
    ).rejects.toThrow();
    await expect(
      ctx.services.repos.sessions.updateActiveSessionMetadata('no-existe', {
        name: 'Válida',
      }),
    ).rejects.toThrow();
  });
});
