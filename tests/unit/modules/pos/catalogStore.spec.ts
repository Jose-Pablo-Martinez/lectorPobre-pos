/**
 * @file catalogStore.spec.ts
 * @description Pruebas reales de `useCatalogStore` sobre SQLite 3FN (`better-sqlite3`):
 * carga de catálogo, búsqueda difusa/AND, mapa de disponibilidad y reseteo (`RNF-02`, `RNF-04`).
 * @satisfies RF-05, RF-06, RF-07, RNF-02, RNF-04
 */
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useCatalogStore } from '@/modules/pos/store/catalogStore';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

describe('catalogStore — carga SQLite real, búsqueda difusa y disponibilidad en vivo', () => {
  let ctx: PosTestContext;

  beforeEach(async () => {
    setActivePinia(createPinia());
    ctx = await setupPosTestServices();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('carga catálogo activo, umbral y filtra con sinónimos/typos y subcategorías AND', async () => {
    const seeded = await seedSamplePosCatalog(ctx.services);
    await ctx.services.repos.settings.setLowStockThreshold(2);

    const store = useCatalogStore();
    await store.loadCatalog();

    expect(store.loading).toBe(false);
    expect(store.errorMessage).toBeNull();
    expect(store.products).toHaveLength(3);
    expect(store.categories).toHaveLength(2);
    expect(store.subcategories).toHaveLength(1);
    expect(store.lowStockThreshold).toBe(2);

    const simpleVariantId = seeded.simplePin.variants[0]!.id;
    expect(store.getAvailableStockForVariant(simpleVariantId)).toBe(2);
    expect(store.getAvailableStockForVariant('missing-id')).toBe(0);
    expect(store.findVariantSnapshot(simpleVariantId)?.product.name).toBe('Pin Zorro');
    expect(store.findVariantSnapshot('missing-id')).toBeNull();

    // Búsqueda tolerante a sinónimo/typo ("yavero dragon") + filtro AND
    const hits = store.filterProducts({
      query: 'yavero dragon',
      categoryId: seeded.keychainsCat.id,
      subcategoryIds: [seeded.dragonsSub.id],
    });
    expect(hits.map((item) => item.id)).toEqual([seeded.multiKeychain.id]);

    store.reset();
    expect(store.products).toHaveLength(0);
    expect(store.availabilityMap).toEqual({});
  });

  it('refresca disponibilidad en vivo tras reservar stock en un borrador', async () => {
    const seeded = await seedSamplePosCatalog(ctx.services);
    const session = await ctx.services.repos.sessions.getOrCreateActiveSession();
    const draft = await ctx.services.repos.tickets.createDraftTicket({ sessionId: session.id });
    const variantId = seeded.simplePin.variants[0]!.id;

    const store = useCatalogStore();
    await store.loadCatalog();
    expect(store.getAvailableStockForVariant(variantId)).toBe(2);

    await ctx.services.repos.tickets.upsertTicketItem({ ticketId: draft.id, variantId, quantity: 1 });
    await store.refreshAvailability();
    expect(store.getAvailableStockForVariant(variantId)).toBe(1);
  });
});
