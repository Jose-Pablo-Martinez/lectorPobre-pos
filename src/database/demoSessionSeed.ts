/**
 * @file demoSessionSeed.ts
 * @description Sembrador modular e idempotente de sesiones de trabajo, tickets confirmados
 * (Efectivo, Transferencia, Terminal 5 %, Pago Mixto y promoción `3 Stickers por $60`),
 * ticket cancelado con devolución de stock, corte exacto, borrador abierto y registro inicial
 * en `sync_logs` para la Demo Web de portafolio (`RC-07`).
 * @satisfies RF-08, RF-12, RF-14, RF-17..RF-22, RF-32, RF-37, RF-38, RC-07
 */
import type { ProductVariant, ProductWithVariants } from '@/core/domain';
import type { AppRepositories } from '@/platform/appServices';

/** Subconjunto mínimo de repositorios necesario para sembrar sesiones y bitácora CSV. */
export type DemoSessionSeedRepos = Pick<
  AppRepositories,
  'sessions' | 'tickets' | 'promotions' | 'sync'
>;

/** Resumen numérico retornado al sembrar sesiones de muestra y logs CSV. */
export interface DemoSessionSeedSummary {
  readonly sessionsCount: number;
  readonly syncLogsCount: number;
}

const REQUIRED_SESSION_SKUS = [
  'STK-PERI-01',
  'STK-GATO-02',
  'LLA-DRG-AZ',
  'LLA-DRG-RS',
  'PIN-ZOR-DR',
  'PIN-ZOR-NQ',
  'PIN-LUN-01',
  'PRT-JAR-A6',
] as const;

type SessionDemoSku = (typeof REQUIRED_SESSION_SKUS)[number];
type SessionVariantMap = Record<SessionDemoSku, ProductVariant>;

function indexSessionVariants(products: readonly ProductWithVariants[]): SessionVariantMap | null {
  const bySku = new Map<string, ProductVariant>();
  for (const product of products) {
    for (const variant of product.variants) {
      if (variant.sku) {
        bySku.set(variant.sku, variant);
      }
    }
  }
  const result: Partial<SessionVariantMap> = {};
  for (const sku of REQUIRED_SESSION_SKUS) {
    const found = bySku.get(sku);
    if (!found) {
      return null;
    }
    result[sku] = found;
  }
  return result as SessionVariantMap;
}

async function createAndFillDraft(
  repos: DemoSessionSeedRepos,
  sessionId: string,
  items: readonly { readonly variantId: string; readonly quantity: number }[],
  customerLabel?: string,
) {
  const draft = await repos.tickets.createDraftTicket({
    sessionId,
    customerLabel: customerLabel ?? null,
  });
  for (const item of items) {
    await repos.tickets.upsertTicketItem({
      ticketId: draft.id,
      variantId: item.variantId,
      quantity: item.quantity,
    });
  }
  return draft;
}

async function seedArchivedTsunamiSession(
  repos: DemoSessionSeedRepos,
  v: SessionVariantMap,
) {
  const session = await repos.sessions.getOrCreateActiveSession({
    name: 'Bazar Tsunami Mérida · Demo',
    sessionType: 'tsunami',
    location: 'Centro de Convenciones Siglo XXI',
    openingCashFloatCents: 50_000,
  });

  // Ticket 1: Efectivo con promoción automática "3 Stickers por $60" ($75 - $15 = $60)
  const t1 = await createAndFillDraft(repos, session.id, [
    { variantId: v['STK-PERI-01'].id, quantity: 2 },
    { variantId: v['STK-GATO-02'].id, quantity: 1 },
  ]);
  const promos = await repos.promotions.listPromotions(false);
  const stickerPromo = promos.find((promo) => promo.name === '3 Stickers por $60');
  if (stickerPromo) {
    await repos.tickets.syncAutoPromotions(t1.id, [
      {
        promotionId: stickerPromo.id,
        ticketItemId: null,
        sourceType: 'auto_promo',
        discountKind: 'bundle_price',
        labelSnapshot: stickerPromo.name,
        discountBps: null,
        appliedAmountCents: 1500,
      },
    ]);
  }
  await repos.tickets.confirmTicket({
    ticketId: t1.id,
    payments: [{ paymentMethodCode: 'cash', amountCents: stickerPromo ? 6000 : 7500 }],
  });

  // Ticket 2: Transferencia bancaria ($110 + $60 = $170)
  const t2 = await createAndFillDraft(repos, session.id, [
    { variantId: v['LLA-DRG-RS'].id, quantity: 1 },
    { variantId: v['PRT-JAR-A6'].id, quantity: 1 },
  ]);
  await repos.tickets.confirmTicket({
    ticketId: t2.id,
    payments: [{ paymentMethodCode: 'transfer', amountCents: 17_000 }],
  });

  // Ticket 3: Terminal con comisión 5 % ($140)
  const t3 = await createAndFillDraft(repos, session.id, [
    { variantId: v['PIN-ZOR-DR'].id, quantity: 1 },
  ]);
  await repos.tickets.confirmTicket({
    ticketId: t3.id,
    payments: [{ paymentMethodCode: 'terminal', amountCents: 14_000 }],
  });

  // Ticket 4: Pago Mixto Efectivo + Terminal ($95 + $120 = $215)
  const t4 = await createAndFillDraft(repos, session.id, [
    { variantId: v['LLA-DRG-AZ'].id, quantity: 1 },
    { variantId: v['PIN-LUN-01'].id, quantity: 1 },
  ]);
  await repos.tickets.confirmTicket({
    ticketId: t4.id,
    payments: [
      { paymentMethodCode: 'cash', amountCents: 11_500 },
      { paymentMethodCode: 'terminal', amountCents: 10_000 },
    ],
  });

  // Ticket 5: Cancelado con devolución automática de stock ($60)
  const t5 = await createAndFillDraft(repos, session.id, [
    { variantId: v['PRT-JAR-A6'].id, quantity: 1 },
  ]);
  await repos.tickets.confirmTicket({
    ticketId: t5.id,
    payments: [{ paymentMethodCode: 'cash', amountCents: 6000 }],
  });
  await repos.tickets.cancelConfirmedTicket({
    ticketId: t5.id,
    restoreStock: true,
    reason: 'Cliente cambió de artículo en bazar',
  });

  // Arqueo exacto: fondo ($500) + efectivo confirmado ($60 + $115) = $675
  const expectedCash = stickerPromo ? 67_500 : 69_000;
  return repos.sessions.closeSessionWithCut({
    sessionId: session.id,
    countedPhysicalCashCents: expectedCash,
    nextSessionName: 'FILEY · Stand Demo',
    nextSessionType: 'filey',
    nextSessionLocation: 'Centro de Convenciones Siglo XXI',
    nextOpeningCashFloatCents: 40_000,
  });
}

async function seedActiveFileySession(
  repos: DemoSessionSeedRepos,
  sessionId: string,
  v: SessionVariantMap,
): Promise<void> {
  const t6 = await createAndFillDraft(repos, sessionId, [
    { variantId: v['STK-PERI-01'].id, quantity: 1 },
    { variantId: v['PRT-JAR-A6'].id, quantity: 1 },
  ]);
  await repos.tickets.confirmTicket({
    ticketId: t6.id,
    payments: [{ paymentMethodCode: 'cash', amountCents: 8500 }],
  });

  const t7 = await createAndFillDraft(repos, sessionId, [
    { variantId: v['PIN-ZOR-NQ'].id, quantity: 1 },
  ]);
  await repos.tickets.confirmTicket({
    ticketId: t7.id,
    payments: [{ paymentMethodCode: 'transfer', amountCents: 13_000 }],
  });

  // Ticket borrador abierto listo para editar o cobrar al entrar a /pos
  await createAndFillDraft(
    repos,
    sessionId,
    [
      { variantId: v['LLA-DRG-AZ'].id, quantity: 1 },
      { variantId: v['STK-GATO-02'].id, quantity: 1 },
    ],
    'Mesa 2 · Demo',
  );
}

/**
 * Siembra 1 sesión archivada con corte exacto, 1 sesión activa con borrador abierto y 1 entrada
 * inicial en `sync_logs` de forma secuencial e idempotente (`RC-07`).
 *
 * @param repos - Repositorios reales de sesiones, tickets, promociones y sincronización CSV.
 * @param products - Catálogo ya persistido del que se resuelven los SKUs demo.
 * @returns Conteo de sesiones y logs creados en esta ejecución.
 * @satisfies RF-14, RF-17..RF-22, RF-37, RF-38, RC-07
 */
export async function seedDemoSessions(
  repos: DemoSessionSeedRepos,
  products: readonly ProductWithVariants[],
): Promise<DemoSessionSeedSummary> {
  const [active, archived, logs] = await Promise.all([
    repos.sessions.getActiveSession(),
    repos.sessions.listArchivedSessions(),
    repos.sync.listSyncLogs(1),
  ]);

  let sessionsCount = 0;
  let syncLogsCount = 0;

  if (!active && archived.length === 0) {
    const v = indexSessionVariants(products);
    if (v) {
      const cutResult = await seedArchivedTsunamiSession(repos, v);
      await seedActiveFileySession(repos, cutResult.nextSession.id, v);
      sessionsCount = 2;
    }
  }

  if (logs.length === 0) {
    await repos.sync.recordDemoImportSyncLog({
      fileName: 'catalogo_sanity_demo.csv',
      rowsTotal: 7,
      rowsCreated: 5,
      rowsUpdated: 2,
    });
    syncLogsCount = 1;
  }

  return { sessionsCount, syncLogsCount };
}
