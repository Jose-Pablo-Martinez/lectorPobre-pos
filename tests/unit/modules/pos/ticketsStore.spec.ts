/**
 * @file ticketsStore.spec.ts
 * @description Pruebas reales `UT-UI-01` de `useTicketsStore` sobre SQLite físico en disco:
 * multi-ticket concurrente, bloqueo por stock insuficiente con háptico `heavy`, vaciado/descarte
 * y supervivencia de borradores tras reapertura completa (`RNF-09`).
 * @satisfies RF-08, RF-09, RF-10, RF-11, RF-12, RNF-09, RC-03
 */
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useCatalogStore } from '@/modules/pos/store/catalogStore';
import { useTicketsStore } from '@/modules/pos/store/ticketsStore';
import { createAppServicesFromAdapters, setAppServices } from '@/platform/appServices';
import { NodeSqliteAdapter } from '@/platform/web/nodeSqliteAdapter';
import { clearToasts, useToast } from '@/shared/composables/useToast';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

describe('ticketsStore — multi-ticket concurrente y persistencia inmediata [UT-UI-01, RNF-09]', () => {
  let ctx: PosTestContext;

  beforeEach(async () => {
    setActivePinia(createPinia());
    clearToasts();
    ctx = await setupPosTestServices({ onDisk: true });
  });

  afterEach(async () => {
    clearToasts();
    await ctx.cleanup();
  });

  it('crea 2 borradores, bloquea sobreventa entre pestañas y persiste tras reapertura en disco', async () => {
    const seeded = await seedSamplePosCatalog(ctx.services);
    const pinVarId = seeded.simplePin.variants[0]!.id;
    const blueKeychainId = seeded.multiKeychain.variants[1]!.id;

    const catalogStore = useCatalogStore();
    const ticketsStore = useTicketsStore();
    await Promise.all([catalogStore.loadCatalog(), ticketsStore.initializeSessionDrafts()]);

    // Arranca automáticamente con 1 borrador vacío listo para venta en 1 toque
    expect(ticketsStore.hasDraftTickets).toBe(true);
    expect(ticketsStore.draftTickets).toHaveLength(1);
    const firstId = ticketsStore.activeTicketId!;

    expect(await ticketsStore.addVariantToActiveTicket(pinVarId, 2)).toBe(true);
    expect(ticketsStore.activeItemCount).toBe(2);
    expect(catalogStore.getAvailableStockForVariant(pinVarId)).toBe(0);
    expect(ctx.haptics.at(-1)).toBe('light');

    // Abre 2º ticket concurrente e intenta tomar el Pin Zorro ya reservado por el 1º
    const secondId = await ticketsStore.createDraftTicket('Mesa 2');
    expect(secondId).toBeTruthy();
    expect(ticketsStore.activeTicketId).toBe(secondId);
    expect(await ticketsStore.addVariantToActiveTicket(pinVarId, 1)).toBe(false);
    expect(ctx.haptics.at(-1)).toBe('heavy');
    expect(useToast().toasts.value.at(-1)?.variant).toBe('error');

    // Sí permite agregar una variante disponible en el 2º ticket
    expect(await ticketsStore.addVariantToActiveTicket(blueKeychainId, 1)).toBe(true);
    expect(ticketsStore.activeTicket?.totals.grossTotalCents).toBe(11000);

    // Simula cierre forzado / recarga F5 reabriendo el mismo archivo SQLite en disco
    await ctx.services.db.close();
    const reopenedDb = new NodeSqliteAdapter();
    await reopenedDb.open(ctx.dbPath);
    setAppServices(
      createAppServicesFromAdapters(
        {
          db: reopenedDb,
          clock: ctx.clock,
          feedback: ctx.services.feedback,
          preferences: ctx.services.preferences,
          fileTransfer: ctx.services.fileTransfer,
          appLifecycle: ctx.services.appLifecycle,
        },
        { dbMode: 'prod', dbName: 'lectorpobre_prod' },
      ),
    );
    setActivePinia(createPinia());

    const reloadedCatalog = useCatalogStore();
    const reloadedTickets = useTicketsStore();
    await Promise.all([reloadedCatalog.loadCatalog(), reloadedTickets.initializeSessionDrafts()]);

    expect(reloadedTickets.draftTickets).toHaveLength(2);
    reloadedTickets.selectDraftTicket(firstId);
    expect(reloadedTickets.activeTicket?.items[0]?.quantity).toBe(2);
    expect(reloadedTickets.activeTicket?.totals.grossTotalCents).toBe(13000);

    // Editar cantidad a 0 elimina renglón, vaciar limpia ítems y descartar libera reservas
    expect(await reloadedTickets.updateItemQuantity(pinVarId, 1)).toBe(true);
    expect(reloadedCatalog.getAvailableStockForVariant(pinVarId)).toBe(1);
    expect(await reloadedTickets.updateItemQuantity(pinVarId, 0)).toBe(true);
    expect(reloadedTickets.activeItemCount).toBe(0);
    expect(useToast().toasts.value.at(-1)?.message).toBe('Artículo quitado');

    expect(await reloadedTickets.addVariantToActiveTicket(pinVarId, 1)).toBe(true);
    expect(await reloadedTickets.clearActiveTicket()).toBe(true);
    expect(useToast().toasts.value.at(-1)?.message).toBe('Ticket vaciado');
    expect(reloadedTickets.activeItemCount).toBe(0);
    expect(reloadedCatalog.getAvailableStockForVariant(pinVarId)).toBe(2);

    // Descartar ambos borradores deja siempre 1 nuevo borrador listo
    expect(await reloadedTickets.discardDraftTicket(firstId)).toBe(true);
    expect(reloadedTickets.draftTickets).toHaveLength(1);
    expect(await reloadedTickets.discardDraftTicket(secondId!)).toBe(true);
    expect(reloadedTickets.draftTickets).toHaveLength(1);
    expect(reloadedTickets.activeItemCount).toBe(0);
    expect(reloadedCatalog.getAvailableStockForVariant(blueKeychainId)).toBe(3);

    reloadedTickets.reset();
    expect(reloadedTickets.activeSessionId).toBeNull();
    await reopenedDb.close();
  });
});
