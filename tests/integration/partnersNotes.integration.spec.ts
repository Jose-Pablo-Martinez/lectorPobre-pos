/**
 * @file partnersNotes.integration.spec.ts
 * @description Pruebas reales en SQLite 3FN para el ciclo completo de puntos de venta terceros
 * (*Casa Esmeralda*: consignación, devolución, liquidaciones `LIQ-`, compra en firme), reportes
 * cronológicos independientes y aislamiento total frente a cortes/purgas (`IT-DB-13`).
 * @satisfies RF-29, RF-30, RF-31, RF-23, RNF-05, RNF-06
 */
import { describe, expect, it } from 'vitest';
import { buildPartnerSettlementPdf } from '@/core/services/inventoryNotePdfBuilder';
import { expectAsyncAppError } from '../factories/assertAppError';
import { seedBaseCatalogAndSession, useSqliteTestHarness } from './sqliteTestHelper';

const openContext = useSqliteTestHarness();

describe('Terceros (Casa Esmeralda), Consignación, Compra en Firme y Liquidaciones LIQ- [IT-DB-13]', () => {
  it('opera ciclo completo Casa Esmeralda y mantiene libro totalmente aislado de cortes y purgas', async () => {
    const ctx = await openContext({ initialIso: '2026-12-10T12:00:00.000Z' });
    const { keychainsCat, session } = await seedBaseCatalogAndSession(ctx);

    const keychain = await ctx.products.createProduct({
      name: 'Llavero Lucha Libre',
      categoryId: keychainsCat.id,
      sku: 'LP-LLV-LCH',
      stock: 30,
      priceCents: 10000,
      costCents: 3000,
    });
    const variantId = keychain.variants[0]!.id;

    // 1. Alta/edición/desactivación de aliados
    await expectAsyncAppError(() => ctx.partners.createPartner({ name: 'A' }), 'INVALID_AMOUNT');
    const esmeralda = await ctx.partners.createPartner({
      name: 'Casa Esmeralda',
      businessModel: 'both',
      defaultCommissionBps: 3000,
      contactName: 'Sofía',
      contactPhone: '9991112233',
    });
    await ctx.partners.updatePartner(esmeralda.id, {
      name: 'Casa Esmeralda',
      businessModel: 'both',
      defaultCommissionBps: 3000,
      contactName: 'Sofía G.',
      contactPhone: null,
      address: 'Paseo de Montejo #100',
      notes: 'Galería principal',
      isActive: true,
    });
    const inactivePartner = await ctx.partners.createPartner({
      name: 'Bazar Temporal Inactivo',
      isActive: false,
    });
    await ctx.partners.updatePartner(inactivePartner.id, { isActive: false });
    expect(await ctx.partners.listPartners()).toHaveLength(1);
    expect(await ctx.partners.listPartners(true)).toHaveLength(2);
    expect(await ctx.partners.getPartnerById('missing')).toBeNull();
    await expectAsyncAppError(
      () => ctx.partners.updatePartner('missing', { name: 'Otro' }),
      'PARTNER_NOT_FOUND',
    );
    await expectAsyncAppError(
      () =>
        ctx.inventoryNotes.createPartnerDispatchNote({
          noteType: 'partner_consignment_out',
          partnerId: inactivePartner.id,
          items: [{ variantId, quantity: 1 }],
        }),
      'PARTNER_NOT_FOUND',
    );

    // 2. Envío en consignación de 10 pzas -> stock local 30 -> 20
    const dispatch = await ctx.inventoryNotes.createPartnerDispatchNote({
      noteType: 'partner_consignment_out',
      partnerId: esmeralda.id,
      items: [{ variantId, quantity: 10 }],
      notes: 'Entrega navideña vitrina',
    });
    expect(dispatch.note.folio).toBe('REM-20261210-0001');
    expect((await ctx.products.getProductById(keychain.id))?.variants[0]?.stock).toBe(20);

    await expectAsyncAppError(
      () =>
        ctx.inventoryNotes.createPartnerDispatchNote({
          noteType: 'partner_consignment_out',
          partnerId: esmeralda.id,
          items: [{ variantId, quantity: 50 }],
        }),
      'INSUFFICIENT_STOCK',
    );

    // 3. Devolución parcial de 3 pzas -> saldo consignación 7, stock local 23
    const returned = await ctx.inventoryNotes.createPartnerReturnNote({
      partnerId: esmeralda.id,
      items: [{ variantId, quantity: 3 }],
      notes: 'Retiro fin de temporada',
    });
    expect(returned.note.noteType).toBe('partner_consignment_return');
    expect((await ctx.products.getProductById(keychain.id))?.variants[0]?.stock).toBe(23);
    expect((await ctx.partners.getPartnerConsignmentBalances(esmeralda.id))[0]).toMatchObject({
      shippedQty: 10,
      returnedQty: 3,
      settledQty: 0,
      currentConsignmentStock: 7,
    });
    await expectAsyncAppError(
      () =>
        ctx.inventoryNotes.createPartnerReturnNote({
          partnerId: esmeralda.id,
          items: [{ variantId, quantity: 9 }],
        }),
      'INSUFFICIENT_CONSIGNMENT_STOCK',
    );

    // 4. Liquidaciones de consignación (4 pzas explícitas + 1 pza con defaults) sin alterar stock
    const settlement = await ctx.partners.settleConsignment({
      partnerId: esmeralda.id,
      paymentMethodCode: 'transfer',
      commissionBpsOverride: 3000,
      periodStartAt: '2026-12-01T00:00:00.000Z',
      periodEndAt: '2026-12-10T12:00:00.000Z',
      items: [{ variantId, quantitySold: 4 }],
      notes: 'Corte diciembre Casa Esmeralda',
    });
    expect(settlement.settlement.folio).toBe('LIQ-20261210-0001');
    expect(settlement.settlement.grossSalesCents).toBe(40000);
    expect(settlement.settlement.partnerCommissionCents).toBe(12000);
    expect(settlement.settlement.netPayoutCents).toBe(28000);
    expect(settlement.settlement.netProfitCents).toBe(16000);
    const settlementPdf = buildPartnerSettlementPdf(settlement);
    expect(new TextDecoder('latin1').decode(settlementPdf.slice(0, 5))).toBe('%PDF-');
    expect((await ctx.products.getProductById(keychain.id))?.variants[0]?.stock).toBe(23);
    expect(
      (await ctx.partners.getPartnerConsignmentBalances(esmeralda.id))[0]?.currentConsignmentStock,
    ).toBe(3);

    await expectAsyncAppError(
      () =>
        ctx.partners.settleConsignment({
          partnerId: esmeralda.id,
          paymentMethodCode: 'cash',
          items: [{ variantId, quantitySold: 4 }],
        }),
      'INSUFFICIENT_CONSIGNMENT_STOCK',
    );
    const partialSettlement = await ctx.partners.settleConsignment({
      partnerId: esmeralda.id,
      paymentMethodCode: 'cash',
      items: [{ variantId, quantitySold: 1 }],
    });
    expect(partialSettlement.settlement.appliedPartnerCommissionBps).toBe(3000);
    expect(partialSettlement.settlement.periodStartAt).toBeNull();

    // 5. Compra en firme pendiente -> cobro posterior y compra en firme pagada al entregar
    const wholesale = await ctx.inventoryNotes.createPartnerDispatchNote({
      noteType: 'partner_wholesale_out',
      partnerId: esmeralda.id,
      items: [{ variantId, quantity: 5, unitPriceCentsOverride: 7500 }],
      paymentStatus: 'pending',
    });
    expect(wholesale.note.paymentStatus).toBe('pending');
    expect((await ctx.products.getProductById(keychain.id))?.variants[0]?.stock).toBe(18);

    const paidWholesale = await ctx.inventoryNotes.markWholesaleNotePaid(
      wholesale.note.id,
      'transfer',
    );
    expect(paidWholesale.note.paymentStatus).toBe('paid');
    expect(paidWholesale.note.paymentMethodCode).toBe('transfer');

    const instantWholesale = await ctx.inventoryNotes.createPartnerDispatchNote({
      noteType: 'partner_wholesale_out',
      partnerId: esmeralda.id,
      items: [{ variantId, quantity: 1 }],
      paymentStatus: 'paid',
      paymentMethodCode: 'cash',
    });
    expect(instantWholesale.note.paymentStatus).toBe('paid');
    expect(instantWholesale.note.paidAt).not.toBeNull();

    await ctx.db.execute("UPDATE payment_methods SET is_active = 0 WHERE code = 'transfer'");
    await expectAsyncAppError(
      () => ctx.inventoryNotes.markWholesaleNotePaid(wholesale.note.id, 'transfer'),
      'INVALID_AMOUNT',
    );
    await ctx.db.execute("UPDATE payment_methods SET is_active = 1 WHERE code = 'transfer'");
    await expectAsyncAppError(
      () => ctx.inventoryNotes.markWholesaleNotePaid(wholesale.note.id, 'cash'),
      'INVALID_AMOUNT',
    );
    await expectAsyncAppError(
      () =>
        ctx.inventoryNotes.createPartnerDispatchNote({
          noteType: 'partner_wholesale_out',
          partnerId: esmeralda.id,
          items: [{ variantId, quantity: 1 }],
          paymentStatus: 'paid',
        }),
      'INVALID_AMOUNT',
    );

    // 6. Reporte cronológico y aislamiento frente a corte y purga de sesión
    expect(await ctx.inventoryNotes.listInventoryNotes({ partnerId: esmeralda.id })).toHaveLength(
      4,
    );
    expect(
      await ctx.inventoryNotes.listInventoryNotes({
        noteType: 'partner_wholesale_out',
        fromIso: '2026-12-01T00:00:00.000Z',
        toIso: '2026-12-31T23:59:59.999Z',
      }),
    ).toHaveLength(2);
    expect(
      await ctx.partners.listPartnerSettlements({
        partnerId: esmeralda.id,
        fromIso: '2026-12-01T00:00:00.000Z',
        toIso: '2026-12-31T23:59:59.999Z',
      }),
    ).toHaveLength(2);
    expect(await ctx.partners.getPartnerConsignmentBalances(esmeralda.id, true)).toHaveLength(1);
    expect(await ctx.inventoryNotes.getInventoryNoteDetail('missing')).toBeNull();
    expect(await ctx.partners.getPartnerSettlementDetail('missing')).toBeNull();

    const saleTicket = await ctx.tickets.createDraftTicket({ sessionId: session.id });
    await ctx.tickets.upsertTicketItem({ ticketId: saleTicket.id, variantId, quantity: 1 });
    await ctx.tickets.confirmTicket({
      ticketId: saleTicket.id,
      payments: [{ paymentMethodCode: 'cash', amountCents: 10000 }],
    });

    ctx.clock.setNow('2026-12-10T21:00:00.000Z');
    const closeResult = await ctx.sessions.closeSessionWithCut({
      sessionId: session.id,
      countedPhysicalCashCents: 10000,
      nextSessionName: 'Siguiente Día',
      nextSessionType: 'bazar',
    });
    expect(closeResult.cut.totalAllMethodsGrossCents).toBe(10000);

    await ctx.sessions.purgeArchivedSession(session.id);
    expect(await ctx.partners.listPartners()).toHaveLength(1);
    expect(await ctx.inventoryNotes.listInventoryNotes()).toHaveLength(4);
    expect(await ctx.partners.listPartnerSettlements()).toHaveLength(2);
  });
});
