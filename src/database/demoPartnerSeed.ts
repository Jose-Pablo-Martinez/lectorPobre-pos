/**
 * @file demoPartnerSeed.ts
 * @description Sembrador modular de aliados comerciales ficticios (`partner_locations`),
 * nota de entrada inicial (`ENT-`), remisiones en consignación/compra en firme (`REM-`) y
 * liquidación de muestra (`LIQ-`) para pruebas manuales en Web y Android (`RC-07`).
 * @satisfies RF-28, RF-29, RF-30, RF-31, RC-07
 */
import type { ProductVariant, ProductWithVariants } from '@/core/domain';
import type { AppRepositories } from '@/platform/appServices';

/** Subconjunto mínimo de repositorios necesario para sembrar el módulo de aliados. */
export type DemoPartnerSeedRepos = Pick<AppRepositories, 'partners' | 'inventoryNotes'>;

/** Conteo numérico retornado al sembrar aliados y su libro independiente. */
export interface DemoPartnerSeedSummary {
  readonly partnersCount: number;
  readonly inventoryNotesCount: number;
  readonly settlementsCount: number;
}

const REQUIRED_DEMO_SKUS = [
  'STK-PERI-01',
  'STK-GATO-02',
  'LLA-DRG-AZ',
  'PIN-ZOR-DR',
  'PIN-LUN-01',
  'PRT-JAR-A6',
  'PRT-JAR-A5',
] as const;

type DemoSku = (typeof REQUIRED_DEMO_SKUS)[number];
type DemoVariantMap = Record<DemoSku, ProductVariant>;

const REQUIRED_STOCK_FOR_DISPATCH: Readonly<Record<DemoSku, number>> = {
  'STK-PERI-01': 10,
  'STK-GATO-02': 4,
  'LLA-DRG-AZ': 3,
  'PIN-ZOR-DR': 2,
  'PIN-LUN-01': 3,
  'PRT-JAR-A6': 7,
  'PRT-JAR-A5': 2,
};

const BASE_ENTRY_REPLENISHMENT: Readonly<Partial<Record<DemoSku, number>>> = {
  'STK-PERI-01': 6,
  'PRT-JAR-A6': 5,
  'PIN-LUN-01': 3,
};

function indexDemoVariantsBySku(products: readonly ProductWithVariants[]): DemoVariantMap | null {
  const bySku = new Map<string, ProductVariant>();
  for (const product of products) {
    for (const variant of product.variants) {
      if (variant.sku) {
        bySku.set(variant.sku, variant);
      }
    }
  }
  const result: Partial<DemoVariantMap> = {};
  for (const sku of REQUIRED_DEMO_SKUS) {
    const found = bySku.get(sku);
    if (!found) {
      return null;
    }
    result[sku] = found;
  }
  return result as DemoVariantMap;
}

function buildInitialEntryItems(variants: DemoVariantMap) {
  const items: { variantId: string; quantity: number }[] = [];
  for (const sku of REQUIRED_DEMO_SKUS) {
    const baseQty = BASE_ENTRY_REPLENISHMENT[sku] ?? 0;
    const projected = variants[sku].stock + baseQty;
    const deficit = Math.max(0, REQUIRED_STOCK_FOR_DISPATCH[sku] - projected);
    const totalQty = baseQty + deficit;
    if (totalQty > 0) {
      items.push({ variantId: variants[sku].id, quantity: totalQty });
    }
  }
  return items;
}

async function createDemoPartners(repos: DemoPartnerSeedRepos) {
  const casaEsmeralda = await repos.partners.createPartner({
    name: 'Casa Esmeralda',
    businessModel: 'both',
    defaultCommissionBps: 2000,
    contactName: 'Sofía Pech',
    contactPhone: '9991234567',
    address: 'Calle 60 #412, Centro, Mérida',
    notes: 'Tienda colectiva de diseño independiente. Corte quincenal los viernes.',
  });
  const galeriaNube = await repos.partners.createPartner({
    name: 'Galería Nube Papel',
    businessModel: 'consignment',
    defaultCommissionBps: 2500,
    contactName: 'Mateo Carrillo',
    contactPhone: '9994567890',
    address: 'Av. Montejo #215, Local 4',
    notes: 'Exhibición en vitrina principal. Liquidación mensual por transferencia.',
  });
  const cafeLibreta = await repos.partners.createPartner({
    name: 'Café & Libreta Sur',
    businessModel: 'wholesale',
    defaultCommissionBps: 0,
    contactName: 'Valeria Dzib',
    contactPhone: '9997890123',
    address: 'Calle 47 #508, Santa Ana',
    notes: 'Pedidos mayoristas mensuales de stickers y prints A6.',
  });
  return { casaEsmeralda, galeriaNube, cafeLibreta };
}

async function seedCasaEsmeraldaMovements(
  repos: DemoPartnerSeedRepos,
  partnerId: string,
  v: DemoVariantMap,
): Promise<void> {
  await repos.inventoryNotes.createPartnerDispatchNote({
    noteType: 'partner_consignment_out',
    partnerId,
    items: [
      { variantId: v['STK-PERI-01'].id, quantity: 6 },
      { variantId: v['LLA-DRG-AZ'].id, quantity: 3 },
      { variantId: v['PIN-LUN-01'].id, quantity: 3 },
    ],
    notes: 'Reposición quincenal en vitrina principal.',
  });
  await repos.inventoryNotes.createPartnerReturnNote({
    partnerId,
    items: [{ variantId: v['LLA-DRG-AZ'].id, quantity: 1 }],
    notes: 'Devolución de 1 llavero por rotación de exhibición.',
  });
  await repos.partners.settleConsignment({
    partnerId,
    paymentMethodCode: 'transfer',
    items: [
      { variantId: v['STK-PERI-01'].id, quantitySold: 2 },
      { variantId: v['PIN-LUN-01'].id, quantitySold: 1 },
    ],
    notes: 'Corte quincenal de prueba liquidado por transferencia.',
  });
  await repos.inventoryNotes.createPartnerDispatchNote({
    noteType: 'partner_wholesale_out',
    partnerId,
    paymentStatus: 'pending',
    items: [{ variantId: v['PRT-JAR-A6'].id, quantity: 4, unitPriceCentsOverride: 4200 }],
    notes: 'Pedido mayorista de postales con pago pendiente al corte.',
  });
}

/**
 * Siembra 3 aliados comerciales ficticios, 1 nota `ENT-`, 5 remisiones `REM-` y 1 liquidación
 * `LIQ-` de forma estrictamente secuencial para evitar transacciones SQLite anidadas.
 *
 * @param repos - Repositorios reales de aliados y notas de inventario.
 * @param products - Catálogo cargado en SQLite del que se resuelven los SKUs demo.
 * @returns Resumen numérico de registros creados en el libro de aliados.
 * @satisfies RF-28, RF-29, RF-30, RF-31, RC-07
 */
export async function seedDemoPartners(
  repos: DemoPartnerSeedRepos,
  products: readonly ProductWithVariants[],
): Promise<DemoPartnerSeedSummary> {
  const { casaEsmeralda, galeriaNube, cafeLibreta } = await createDemoPartners(repos);
  const v = indexDemoVariantsBySku(products);
  if (!v) {
    return { partnersCount: 3, inventoryNotesCount: 0, settlementsCount: 0 };
  }

  await repos.inventoryNotes.createEntryNote({
    items: buildInitialEntryItems(v),
    notes: 'Reposición inicial de taller para surtido a aliados.',
  });
  await seedCasaEsmeraldaMovements(repos, casaEsmeralda.id, v);
  await repos.inventoryNotes.createPartnerDispatchNote({
    noteType: 'partner_consignment_out',
    partnerId: galeriaNube.id,
    items: [
      { variantId: v['STK-GATO-02'].id, quantity: 4 },
      { variantId: v['PIN-ZOR-DR'].id, quantity: 2 },
      { variantId: v['PRT-JAR-A5'].id, quantity: 2 },
    ],
    notes: 'Primera entrega en consignación para exhibidor de arte.',
  });
  await repos.inventoryNotes.createPartnerDispatchNote({
    noteType: 'partner_wholesale_out',
    partnerId: cafeLibreta.id,
    paymentStatus: 'paid',
    paymentMethodCode: 'cash',
    items: [
      { variantId: v['STK-PERI-01'].id, quantity: 4, unitPriceCentsOverride: 1800 },
      { variantId: v['PRT-JAR-A6'].id, quantity: 3, unitPriceCentsOverride: 4500 },
    ],
    notes: 'Compra en firme liquidada en efectivo al entregar.',
  });

  return { partnersCount: 3, inventoryNotesCount: 6, settlementsCount: 1 };
}
