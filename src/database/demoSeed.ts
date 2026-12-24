/**
 * @file demoSeed.ts
 * @description Sembrador idempotente y determinista de datos ficticios para **Lector Pobre POS**
 * (estudio independiente de arte y manualidades: stickers, llaveros, pines y prints).
 * Reutiliza los repositorios reales 3FN sin SQL duplicado (`RC-07`, `SEC-01`).
 * @satisfies RF-01, RF-02, RF-32, RF-36, RC-07
 */
import type { AppRepositories } from '@/platform/appServices';
import { seedDemoPartners } from './demoPartnerSeed';

/** Resumen numérico retornado al completar o omitir la siembra de demostración. */
export interface DemoSeedSummary {
  readonly seeded: boolean;
  readonly categoriesCount: number;
  readonly productsCount: number;
  readonly promotionsCount: number;
  readonly partnersCount: number;
  readonly inventoryNotesCount: number;
  readonly settlementsCount: number;
}

/** Opciones de ejecución de `seedDemoDatabase`. */
export interface DemoSeedOptions {
  /** Si es `true`, omite la guarda de catálogo existente (útil solo en BD nueva o test). */
  readonly force?: boolean;
}

/** Imagen SVG ficticia de código QR para previsualizar el recuadro blanco en Modo Demo. */
const DEMO_TRANSFER_QR_DATA_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21" shape-rendering="crispEdges">' +
      '<rect width="21" height="21" fill="#ffffff"/>' +
      '<path fill="#18181b" d="' +
      'M1 1h7v7H1V1zm1 1v5h5V2H2zm1 1h3v3H3V3z' +
      'M13 1h7v7h-7V1zm1 1v5h5V2h-5zm1 1h3v3h-3V3z' +
      'M1 13h7v7H1v-7zm1 1v5h5v-5H2zm1 1h3v3H3v-3z' +
      'M9 2h1v1H9zm2 0h1v2h-1zm-2 2h1v2H9zm1 2h2v1h-2zm-1 2h1v2H9zm2 0h1v1h-1z' +
      'M1 9h2v1H1zm3 0h2v1H4zm3 0h1v2H7zm-5 2h2v1H2zm3 0h1v1H5z' +
      'M9 9h2v2H9zm3 0h1v1h-1zm2 0h2v1h-2zm3 0h3v1h-3zm-5 2h3v1h-3zm4 0h2v2h-2z' +
      'M9 12h1v2H9zm2 1h2v1h-2zm3 0h1v2h-1zm2 1h2v1h-2zm3 0h1v3h-1z' +
      'M9 15h2v2H9zm3 1h1v1h-1zm2 1h2v1h-2zm-5 2h1v1H9zm2 0h3v1h-3zm4 0h2v1h-2zm3 0h2v1h-2z' +
      '"/></svg>',
  );

type DemoSeedRepos = Pick<
  AppRepositories,
  'products' | 'promotions' | 'settings' | 'partners' | 'inventoryNotes'
>;

async function seedCatalog(repos: DemoSeedRepos) {
  const stickers = await repos.products.createCategory({
    name: 'Stickers',
    slug: 'stickers',
    sortOrder: 1,
  });
  const keychains = await repos.products.createCategory({
    name: 'Llaveros',
    slug: 'llaveros',
    sortOrder: 2,
  });
  const pins = await repos.products.createCategory({
    name: 'Pines',
    slug: 'pines',
    sortOrder: 3,
  });
  const prints = await repos.products.createCategory({
    name: 'Prints',
    slug: 'prints',
    sortOrder: 4,
  });

  const holographicSub = await repos.products.createSubcategory({
    categoryId: stickers.id,
    name: 'Holográficos',
    slug: 'holograficos',
    sortOrder: 1,
  });
  const acrylicSub = await repos.products.createSubcategory({
    categoryId: keychains.id,
    name: 'Acrílicos',
    slug: 'acrilicos',
    sortOrder: 1,
  });
  const enamelSub = await repos.products.createSubcategory({
    categoryId: pins.id,
    name: 'Esmaltados',
    slug: 'esmaltados',
    sortOrder: 1,
  });
  const artPrintsSub = await repos.products.createSubcategory({
    categoryId: prints.id,
    name: 'Postales',
    slug: 'postales',
    sortOrder: 1,
  });

  // Ejecutar de forma secuencial para evitar `BEGIN IMMEDIATE` anidados sobre la misma conexión SQLite.
  const productInputs = [
    {
      name: 'Sticker Periquito Lector',
      categoryId: stickers.id,
      subcategoryIds: [holographicSub.id],
      keywords: ['periquito', 'holo', 'ave'],
      stock: 18,
      priceCents: 2500,
      costCents: 600,
      sku: 'STK-PERI-01',
    },
    {
      name: 'Sticker Gato Café',
      categoryId: stickers.id,
      subcategoryIds: [holographicSub.id],
      keywords: ['gato', 'cafe', 'kawaii'],
      stock: 12,
      priceCents: 2500,
      costCents: 600,
      sku: 'STK-GATO-02',
    },
    {
      name: 'Sticker Ajolote Nocturno',
      categoryId: stickers.id,
      keywords: ['ajolote', 'noche', 'mexico'],
      stock: 1,
      priceCents: 3000,
      costCents: 750,
      sku: 'STK-AJOL-03',
    },
    {
      name: 'Llavero Dragón Acrílico',
      categoryId: keychains.id,
      subcategoryIds: [acrylicSub.id],
      keywords: ['dragon', 'acrilico', 'llavero'],
      variants: [
        {
          label: 'Azul Maya',
          isDefault: true,
          sku: 'LLA-DRG-AZ',
          stock: 6,
          priceCents: 9500,
          costCents: 3000,
          sortOrder: 0,
          attributes: [{ attrName: 'Color', attrValue: 'Azul Maya' }],
        },
        {
          label: 'Rosa Mexicano',
          isDefault: false,
          sku: 'LLA-DRG-RS',
          stock: 4,
          priceCents: 11000,
          costCents: 3400,
          sortOrder: 1,
          attributes: [{ attrName: 'Color', attrValue: 'Rosa Mexicano' }],
        },
      ],
    },
    {
      name: 'Llavero Fantasma Tornasol',
      categoryId: keychains.id,
      subcategoryIds: [acrylicSub.id],
      keywords: ['fantasma', 'tornasol'],
      stock: 0,
      priceCents: 8500,
      costCents: 2800,
      sku: 'LLA-FAN-01',
    },
    {
      name: 'Pin Zorro Astral',
      categoryId: pins.id,
      subcategoryIds: [enamelSub.id],
      keywords: ['zorro', 'pin', 'esmalte'],
      variants: [
        {
          label: 'Dorado',
          isDefault: true,
          sku: 'PIN-ZOR-DR',
          stock: 5,
          priceCents: 14000,
          costCents: 4800,
          sortOrder: 0,
          attributes: [{ attrName: 'Acabado', attrValue: 'Dorado' }],
        },
        {
          label: 'Níquel',
          isDefault: false,
          sku: 'PIN-ZOR-NQ',
          stock: 3,
          priceCents: 13000,
          costCents: 4400,
          sortOrder: 1,
          attributes: [{ attrName: 'Acabado', attrValue: 'Níquel' }],
        },
      ],
    },
    {
      name: 'Pin Luna Mérida',
      categoryId: pins.id,
      subcategoryIds: [enamelSub.id],
      keywords: ['luna', 'merida', 'esmalte'],
      stock: 7,
      priceCents: 12000,
      costCents: 4100,
      sku: 'PIN-LUN-01',
    },
    {
      name: 'Print Jardín Nocturno',
      categoryId: prints.id,
      subcategoryIds: [artPrintsSub.id],
      keywords: ['print', 'postal', 'jardin'],
      variants: [
        {
          label: 'A6 Postal',
          isDefault: true,
          sku: 'PRT-JAR-A6',
          stock: 9,
          priceCents: 6000,
          costCents: 1500,
          sortOrder: 0,
          attributes: [{ attrName: 'Tamaño', attrValue: 'A6' }],
        },
        {
          label: 'A5 Arte',
          isDefault: false,
          sku: 'PRT-JAR-A5',
          stock: 4,
          priceCents: 11000,
          costCents: 2800,
          sortOrder: 1,
          attributes: [{ attrName: 'Tamaño', attrValue: 'A5' }],
        },
      ],
    },
  ];

  const products = [];
  for (const input of productInputs) {
    products.push(await repos.products.createProduct(input));
  }

  return { stickers, keychains, pins, products };
}

/**
 * Siembra un catálogo ficticio realista, 3 promociones locales y datos ficticios de
 * transferencia cuando la base de datos aún no tiene productos.
 *
 * @param repos - Repositorios reales de productos, promociones y configuración.
 * @param options - Opciones para omitir la comprobación de idempotencia.
 * @returns Resumen con los totales creados o `seeded: false` si ya existían datos.
 * @satisfies RF-01, RF-02, RF-32, RF-36, RC-07
 */
export async function seedDemoDatabase(
  repos: DemoSeedRepos,
  options: DemoSeedOptions = {},
): Promise<DemoSeedSummary> {
  const existing = await repos.products.listProductsWithVariants(true);
  const existingPartners = await repos.partners.listPartners(true);
  if (existing.length > 0 && existingPartners.length > 0 && !options.force) {
    return {
      seeded: false,
      categoriesCount: 0,
      productsCount: existing.length,
      promotionsCount: 0,
      partnersCount: existingPartners.length,
      inventoryNotesCount: 0,
      settlementsCount: 0,
    };
  }
  if (existing.length > 0 && existingPartners.length === 0 && !options.force) {
    const partnerStats = await seedDemoPartners(repos, existing);
    return {
      seeded: true,
      categoriesCount: 0,
      productsCount: existing.length,
      promotionsCount: 0,
      ...partnerStats,
    };
  }

  const { stickers, keychains, pins, products } = await seedCatalog(repos);

  await repos.promotions.createPromotion({
    name: '3 Stickers por $60',
    description: 'Paquete automático en stickers participantes.',
    promoType: 'bundle_price',
    scopeType: 'category',
    minQty: 3,
    bundlePriceCents: 6000,
    priority: 10,
    isAutoApply: true,
    isStackable: false,
    isActive: true,
    targets: [{ targetType: 'category', categoryId: stickers.id, requiredQty: 1 }],
  });

  await repos.promotions.createPromotion({
    name: '15 % Cliente Frecuente',
    description: 'Aplicación manual desde la caja.',
    promoType: 'percent_off',
    scopeType: 'all',
    discountBps: 1500,
    priority: 50,
    isAutoApply: false,
    isStackable: false,
    isActive: true,
    targets: [],
  });

  await repos.promotions.createPromotion({
    name: 'Combo Bazar: Llavero + Pin',
    description: 'Precio especial al combinar un llavero y un pin.',
    promoType: 'combo',
    scopeType: 'combo',
    bundlePriceCents: 19500,
    priority: 20,
    isAutoApply: true,
    isStackable: false,
    isActive: true,
    targets: [
      { targetType: 'category', categoryId: keychains.id, requiredQty: 1 },
      { targetType: 'category', categoryId: pins.id, requiredQty: 1 },
    ],
  });

  await repos.settings.updateTransferPaymentInfo({
    bankName: 'Banco Demo Taller',
    clabe: '012345678901234567',
    beneficiary: 'Lector Pobre Estudio (Demo)',
    qrLocalPath: DEMO_TRANSFER_QR_DATA_URI,
  });

  const partnerStats = await seedDemoPartners(repos, products);

  return {
    seeded: true,
    categoriesCount: 4,
    productsCount: products.length,
    promotionsCount: 3,
    ...partnerStats,
  };
}
