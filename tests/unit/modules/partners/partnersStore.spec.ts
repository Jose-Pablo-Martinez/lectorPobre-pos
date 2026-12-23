/**
 * @file partnersStore.spec.ts
 * @description Pruebas de integración del store `usePartnersStore` sobre SQLite 3FN real:
 * ciclo completo *Casa Esmeralda* (`20 %`: envío `6` de `10`, devolución `2`, liquidación `3`),
 * compra en firme `pending` → `paid`, PDFs `REM-`/`LIQ-` y aislamiento total frente a `session_cuts`.
 * @satisfies RF-28, RF-29, RF-30, RF-31, RNF-06, RC-05
 */
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/core/domain';
import { usePartnersStore } from '@/modules/partners/store/partnersStore';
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

describe('usePartnersStore — Consignación, Compra en Firme, Liquidación y Aislamiento', () => {
  it('opera ciclo Casa Esmeralda completo sin alterar session_cuts y comparte PDFs REM-/LIQ-', async () => {
    const seeded = await seedSamplePosCatalog(ctx.services);
    const pin = await ctx.services.repos.products.createProduct({
      name: 'Pin Galería',
      categoryId: seeded.pinsCat.id,
      stock: 10,
      priceCents: 10000,
      costCents: 3000,
    });
    const variantId = pin.variants[0]!.id;

    const store = usePartnersStore();
    await store.loadWorkspace(false);

    // 1. Alta y edición de Casa Esmeralda (20 %)
    const created = await store.savePartner({
      mode: 'create',
      input: {
        name: 'Casa Esmeralda',
        businessModel: 'both',
        defaultCommissionBps: 2000,
      },
    });
    expect(created).not.toBeNull();
    expect(store.selectedPartnerId).toBe(created!.id);

    const updated = await store.savePartner({
      mode: 'update',
      partnerId: created!.id,
      patch: { contactName: 'Sofía' },
    });
    expect(updated?.contactName).toBe('Sofía');

    // 2. Envío en consignación: 6 de 10 → stock local 4
    const dispatch = await store.createDispatchNote({
      noteType: 'partner_consignment_out',
      partnerId: created!.id,
      items: [{ variantId, quantity: 6 }],
      notes: 'Entrega inicial',
    });
    expect(dispatch?.note.folio).toMatch(/^REM-/);
    expect((await ctx.services.repos.products.getProductById(pin.id))?.variants[0]?.stock).toBe(4);
    expect(store.consignmentTotalsByPartnerId[created!.id]).toBe(6);

    // 3. Devolución: 2 → stock local 6, saldo consignación 4
    const returned = await store.createReturnNote({
      partnerId: created!.id,
      items: [{ variantId, quantity: 2 }],
    });
    expect(returned?.note.noteType).toBe('partner_consignment_return');
    expect((await ctx.services.repos.products.getProductById(pin.id))?.variants[0]?.stock).toBe(6);
    expect(store.selectedBalances[0]?.currentConsignmentStock).toBe(4);

    // 4. Rechazar liquidación que excede saldo (5 > 4)
    expect(
      await store.settleConsignment({
        partnerId: created!.id,
        paymentMethodCode: 'transfer',
        items: [{ variantId, quantitySold: 5 }],
      }),
    ).toBeNull();
    expect(store.errorMessage).not.toBeNull();

    // 5. Liquidación válida de 3 piezas (20 % comisión) sin alterar stock local
    const settlement = await store.settleConsignment({
      partnerId: created!.id,
      paymentMethodCode: 'transfer',
      commissionBpsOverride: 2000,
      items: [{ variantId, quantitySold: 3 }],
    });
    expect(settlement?.settlement.folio).toMatch(/^LIQ-/);
    expect(settlement?.settlement.grossSalesCents).toBe(30000);
    expect(settlement?.settlement.partnerCommissionCents).toBe(6000);
    expect(settlement?.settlement.netPayoutCents).toBe(24000);
    expect(settlement?.settlement.netProfitCents).toBe(15000);
    expect((await ctx.services.repos.products.getProductById(pin.id))?.variants[0]?.stock).toBe(6);
    expect(store.selectedBalances[0]?.currentConsignmentStock).toBe(1);

    // 6. Compra en firme pendiente -> pagada
    const wholesale = await store.createDispatchNote({
      noteType: 'partner_wholesale_out',
      partnerId: created!.id,
      items: [{ variantId, quantity: 2, unitPriceCentsOverride: 7500 }],
      paymentStatus: 'pending',
    });
    expect(store.pendingWholesaleNotesByPartnerId[created!.id]).toHaveLength(1);
    const paid = await store.markWholesalePaid(wholesale!.note.id, 'cash');
    expect(paid?.note.paymentStatus).toBe('paid');
    expect(store.pendingWholesaleNotesByPartnerId[created!.id] ?? []).toHaveLength(0);

    // 7. Verificar aislamiento total frente a cortes de caja
    const session = await ctx.services.repos.sessions.getOrCreateActiveSession();
    const cutResult = await ctx.services.repos.sessions.closeSessionWithCut({
      sessionId: session.id,
      countedPhysicalCashCents: 0,
      nextSessionName: 'Siguiente',
      nextSessionType: 'bazar',
    });
    expect(cutResult.cut.totalAllMethodsGrossCents).toBe(0);
    expect(cutResult.cut.physicalCashGrossCents).toBe(0);

    // 8. Compartir PDFs REM- y LIQ-, más manejo de cancelación y error
    expect(await store.loadPartnerNoteDetail(dispatch!.note.id)).not.toBeNull();
    expect(await store.loadPartnerSettlementDetail(settlement!.settlement.id)).not.toBeNull();
    expect(await store.sharePartnerNotePdf(dispatch!)).toBe(true);
    expect(await store.sharePartnerSettlementPdf(settlement!)).toBe(true);
    expect(ctx.sharedBinaries).toHaveLength(2);

    vi.spyOn(ctx.services.fileTransfer, 'saveAndShareBinary').mockRejectedValueOnce(
      new AppError('FILE_TRANSFER_CANCELLED', 'Cancelado'),
    );
    expect(await store.sharePartnerNotePdf(dispatch!)).toBe(false);
    vi.spyOn(ctx.services.fileTransfer, 'saveAndShareBinary').mockRejectedValueOnce(
      new Error('fallo disco'),
    );
    expect(await store.sharePartnerNotePdf(dispatch!)).toBe(false);

    vi.spyOn(ctx.services.fileTransfer, 'saveAndShareBinary').mockRejectedValueOnce(
      new AppError('FILE_TRANSFER_CANCELLED', 'Cancelado'),
    );
    expect(await store.sharePartnerSettlementPdf(settlement!)).toBe(false);
    vi.spyOn(ctx.services.fileTransfer, 'saveAndShareBinary').mockRejectedValueOnce(
      new Error('fallo disco'),
    );
    expect(await store.sharePartnerSettlementPdf(settlement!)).toBe(false);
  });

  it('maneja errores de lectura y selección explícita sin dejar el store inconsistente', async () => {
    const store = usePartnersStore();
    store.selectPartner('p-test');
    expect(store.selectedPartnerId).toBe('p-test');

    vi.spyOn(ctx.services.repos.partners, 'listPartners').mockRejectedValueOnce(
      new Error('fallo lectura'),
    );
    await store.loadWorkspace();
    expect(store.errorMessage).not.toBeNull();

    vi.spyOn(ctx.services.repos.inventoryNotes, 'getInventoryNoteDetail').mockRejectedValueOnce(
      new Error('fallo detalle nota'),
    );
    expect(await store.loadPartnerNoteDetail('n-1')).toBeNull();

    vi.spyOn(ctx.services.repos.partners, 'getPartnerSettlementDetail').mockRejectedValueOnce(
      new Error('fallo detalle liquidacion'),
    );
    expect(await store.loadPartnerSettlementDetail('s-1')).toBeNull();
  });
});
