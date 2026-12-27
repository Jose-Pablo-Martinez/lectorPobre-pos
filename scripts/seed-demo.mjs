/**
 * @file seed-demo.mjs
 * @description Generador determinista de base SQLite 3FN ficticia (`lectorpobre_demo.db`)
 * alineada con `001_initial_schema.sql` para pruebas manuales en Web y hardware Android real.
 * Cumple `SEC-01` (el archivo `.db` generado queda ignorado por `.gitignore`).
 *
 * Uso:
 *   pnpm run seed:demo
 *   pnpm run seed:demo -- --out=ruta/custom.db
 *   pnpm run seed:demo -- --push-android
 *   pnpm run seed:demo -- --push-android=demo
 * @satisfies RF-26, RC-07, SEC-01
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import Database from 'better-sqlite3';

const APP_ID = 'com.lectorpobre.pos';
const MIGRATION_PATHS = [
  resolve(process.cwd(), 'src/database/migrations/001_initial_schema.sql'),
  resolve(process.cwd(), 'src/database/migrations/002_session_types_and_ticket_seq.sql'),
  resolve(process.cwd(), 'src/database/migrations/003_subcategory_unique_per_category.sql'),
];
const DEFAULT_OUT_PATH = resolve(process.cwd(), 'lectorpobre_demo.db');
const NOW_ISO = new Date().toISOString();

function encodeSvgThumb(innerSvg, background) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">` +
    `<rect x="2" y="2" width="92" height="92" rx="16" fill="${background}" stroke="#18181b" stroke-width="3"/>` +
    `${innerSvg}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const DEMO_THUMBS = {
  periquito: encodeSvgThumb(
    '<circle cx="48" cy="48" r="28" fill="#ffd000" stroke="#18181b" stroke-width="3"/>' +
      '<ellipse cx="48" cy="54" rx="16" ry="20" fill="#0073a8" stroke="#18181b" stroke-width="3"/>' +
      '<circle cx="48" cy="37" r="12" fill="#edf8f1" stroke="#18181b" stroke-width="3"/>' +
      '<path d="M44 40 L52 40 L48 47 Z" fill="#e4007c" stroke="#18181b" stroke-width="2"/>',
    '#edf8f1',
  ),
  gato: encodeSvgThumb(
    '<rect x="24" y="42" width="48" height="32" rx="10" fill="#0073a8" stroke="#18181b" stroke-width="3"/>' +
      '<path d="M32 42 L34 26 L44 38 L52 38 L62 26 L64 42 Z" fill="#ffd000" stroke="#18181b" stroke-width="3"/>',
    '#fff8db',
  ),
  ajolote: encodeSvgThumb(
    '<ellipse cx="48" cy="48" rx="25" ry="20" fill="#ffd6e8" stroke="#18181b" stroke-width="3"/>' +
      '<path d="M24 34 L12 28 M24 44 L10 44 M72 34 L84 28 M72 44 L86 44" stroke="#e4007c" stroke-width="5" stroke-linecap="round"/>',
    '#f1f5f9',
  ),
  dragon: encodeSvgThumb(
    '<circle cx="48" cy="20" r="8" fill="none" stroke="#18181b" stroke-width="3.5"/>' +
      '<path d="M30 42 L48 30 L66 42 L60 72 L36 72 Z" fill="#0073a8" stroke="#18181b" stroke-width="3"/>',
    '#e0f2fe',
  ),
  fantasma: encodeSvgThumb(
    '<path d="M28 74 V44 a20 20 0 0 1 40 0 v30 l-10 -8 l-10 8 l-10 -8 Z" fill="#ffffff" stroke="#18181b" stroke-width="3"/>',
    '#fdf2f8',
  ),
  zorro: encodeSvgThumb(
    '<path d="M22 30 L34 22 L42 36 H54 L62 22 L74 30 L68 58 L48 76 L28 58 Z" fill="#ffd000" stroke="#18181b" stroke-width="3"/>',
    '#fef3c7',
  ),
  luna: encodeSvgThumb(
    '<circle cx="48" cy="48" r="30" fill="#0073a8" stroke="#18181b" stroke-width="3"/>' +
      '<path d="M56 26 a22 22 0 1 0 12 38 a17 17 0 1 1 -12 -38 Z" fill="#ffd000" stroke="#18181b" stroke-width="2.5"/>',
    '#e0f2fe',
  ),
  jardin: encodeSvgThumb(
    '<rect x="20" y="14" width="56" height="68" rx="4" fill="#edf8f1" stroke="#18181b" stroke-width="3"/>' +
      '<circle cx="36" cy="32" r="9" fill="#ffd000" stroke="#18181b" stroke-width="2.5"/>' +
      '<circle cx="62" cy="36" r="7" fill="#e4007c" stroke="#18181b" stroke-width="2.5"/>',
    '#ffffff',
  ),
};

function parseCliArgs(argv) {
  let outPath = DEFAULT_OUT_PATH;
  let pushAndroidTarget = null;
  for (const arg of argv) {
    if (arg.startsWith('--out=')) {
      outPath = resolve(process.cwd(), arg.slice('--out='.length));
    } else if (arg === '--push-android') {
      pushAndroidTarget = 'prod';
    } else if (arg.startsWith('--push-android=')) {
      const value = arg.slice('--push-android='.length).trim().toLowerCase();
      pushAndroidTarget = value === 'demo' ? 'demo' : 'prod';
    }
  }
  return { outPath, pushAndroidTarget };
}

function nextDemoFolio(db, settingKey, prefix) {
  db.prepare(
    'UPDATE app_settings SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT), updated_at = ? WHERE key = ?',
  ).run(NOW_ISO, settingKey);
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(settingKey);
  const datePart = NOW_ISO.slice(0, 10).replaceAll('-', '');
  return `${prefix}-${datePart}-${String(row.value).padStart(4, '0')}`;
}

function insertInventoryNoteFixture(db, variantBySku, spec) {
  const noteId = randomUUID();
  const prefix = spec.noteType === 'entry' ? 'ENT' : 'REM';
  const folio = nextDemoFolio(db, 'last_inventory_note_seq', prefix);
  const paymentStatus = spec.paymentStatus ?? 'not_applicable';
  const paymentMethodCode = spec.paymentMethodCode ?? null;
  const paidAt = paymentStatus === 'paid' ? NOW_ISO : null;

  db.prepare(
    `INSERT INTO inventory_notes (
      id, folio, note_type, partner_id, source, sync_log_id,
      payment_method_code, payment_status, paid_at, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'manual', NULL, ?, ?, ?, ?, ?, ?)`,
  ).run(
    noteId,
    folio,
    spec.noteType,
    spec.partnerId ?? null,
    paymentMethodCode,
    paymentStatus,
    paidAt,
    spec.notes,
    NOW_ISO,
    NOW_ISO,
  );

  const insItem = db.prepare(
    `INSERT INTO inventory_note_items (
      id, note_id, variant_id, product_name_snapshot, variant_label_snapshot,
      sku_snapshot, quantity, unit_price_cents_snapshot, unit_cost_cents_snapshot
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const updStock = db.prepare(
    'UPDATE product_variants SET stock = ?, updated_at = ? WHERE id = ?',
  );
  const insMove = db.prepare(
    `INSERT INTO inventory_movements (
      id, variant_id, movement_type, quantity_delta, stock_before, stock_after,
      reference_type, reference_id, reason, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'inventory_note', ?, ?, ?)`,
  );
  const movementType = spec.noteType === 'entry' ? 'restock' : spec.noteType;

  for (const line of spec.items) {
    const v = variantBySku.get(line.sku);
    const delta = line.stockDelta;
    const stockBefore = v.stock;
    const stockAfter = stockBefore + delta;
    v.stock = stockAfter;

    insItem.run(
      randomUUID(),
      noteId,
      v.id,
      v.productName,
      v.variantLabel,
      v.sku,
      line.quantity,
      line.unitPriceCents ?? v.priceCents,
      v.costCents,
    );
    updStock.run(stockAfter, NOW_ISO, v.id);
    insMove.run(
      randomUUID(),
      v.id,
      movementType,
      delta,
      stockBefore,
      stockAfter,
      noteId,
      spec.notes,
      NOW_ISO,
    );
  }
}

function insertSettlementFixture(db, variantBySku, partnerId) {
  const settlementId = randomUUID();
  const folio = nextDemoFolio(db, 'last_settlement_seq', 'LIQ');
  db.prepare(
    `INSERT INTO partner_settlements (
      id, folio, partner_id, payment_method_code, applied_partner_commission_bps,
      gross_sales_cents, partner_commission_cents, net_payout_cents,
      total_production_cost_cents, net_profit_cents, period_start_at, period_end_at,
      settled_at, notes, created_at
    ) VALUES (?, ?, ?, 'transfer', 2000, 17000, 3400, 13600, 5300, 8300, NULL, NULL, ?, ?, ?)`,
  ).run(
    settlementId,
    folio,
    partnerId,
    NOW_ISO,
    'Corte quincenal de prueba liquidado por transferencia.',
    NOW_ISO,
  );

  const insSettlementItem = db.prepare(
    `INSERT INTO partner_settlement_items (
      id, settlement_id, variant_id, product_name_snapshot, variant_label_snapshot,
      quantity_sold, unit_price_cents_snapshot, unit_cost_cents_snapshot
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const [sku, quantitySold] of [
    ['STK-PERI-01', 2],
    ['PIN-LUN-01', 1],
  ]) {
    const v = variantBySku.get(sku);
    insSettlementItem.run(
      randomUUID(),
      settlementId,
      v.id,
      v.productName,
      v.variantLabel,
      quantitySold,
      v.priceCents,
      v.costCents,
    );
  }
}

function insertPartnerFixtures(db, variantBySku) {
  const insPartner = db.prepare(
    `INSERT INTO partner_locations (
      id, name, business_model, default_commission_bps, contact_name,
      contact_phone, address, notes, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  );

  const casaEsmeraldaId = randomUUID();
  const galeriaNubeId = randomUUID();
  const cafeLibretaId = randomUUID();

  insPartner.run(
    casaEsmeraldaId,
    'Casa Esmeralda',
    'both',
    2000,
    'Sofía Pech',
    '9991234567',
    'Calle 60 #412, Centro, Mérida',
    'Tienda colectiva de diseño independiente. Corte quincenal los viernes.',
    NOW_ISO,
    NOW_ISO,
  );
  insPartner.run(
    galeriaNubeId,
    'Galería Nube Papel',
    'consignment',
    2500,
    'Mateo Carrillo',
    '9994567890',
    'Av. Montejo #215, Local 4',
    'Exhibición en vitrina principal. Liquidación mensual por transferencia.',
    NOW_ISO,
    NOW_ISO,
  );
  insPartner.run(
    cafeLibretaId,
    'Café & Libreta Sur',
    'wholesale',
    0,
    'Valeria Dzib',
    '9997890123',
    'Calle 47 #508, Santa Ana',
    'Pedidos mayoristas mensuales de stickers y prints A6.',
    NOW_ISO,
    NOW_ISO,
  );

  insertInventoryNoteFixture(db, variantBySku, {
    noteType: 'entry',
    notes: 'Reposición inicial de taller para surtido a aliados.',
    items: [
      { sku: 'STK-PERI-01', quantity: 6, stockDelta: 6 },
      { sku: 'PRT-JAR-A6', quantity: 5, stockDelta: 5 },
      { sku: 'PIN-LUN-01', quantity: 3, stockDelta: 3 },
    ],
  });
  insertInventoryNoteFixture(db, variantBySku, {
    noteType: 'partner_consignment_out',
    partnerId: casaEsmeraldaId,
    notes: 'Reposición quincenal en vitrina principal.',
    items: [
      { sku: 'STK-PERI-01', quantity: 6, stockDelta: -6 },
      { sku: 'LLA-DRG-AZ', quantity: 3, stockDelta: -3 },
      { sku: 'PIN-LUN-01', quantity: 3, stockDelta: -3 },
    ],
  });
  insertInventoryNoteFixture(db, variantBySku, {
    noteType: 'partner_consignment_return',
    partnerId: casaEsmeraldaId,
    notes: 'Devolución de 1 llavero por rotación de exhibición.',
    items: [{ sku: 'LLA-DRG-AZ', quantity: 1, stockDelta: 1 }],
  });
  insertSettlementFixture(db, variantBySku, casaEsmeraldaId);
  insertInventoryNoteFixture(db, variantBySku, {
    noteType: 'partner_wholesale_out',
    partnerId: casaEsmeraldaId,
    paymentStatus: 'pending',
    notes: 'Pedido mayorista de postales con pago pendiente al corte.',
    items: [{ sku: 'PRT-JAR-A6', quantity: 4, stockDelta: -4, unitPriceCents: 4200 }],
  });
  insertInventoryNoteFixture(db, variantBySku, {
    noteType: 'partner_consignment_out',
    partnerId: galeriaNubeId,
    notes: 'Primera entrega en consignación para exhibidor de arte.',
    items: [
      { sku: 'STK-GATO-02', quantity: 4, stockDelta: -4 },
      { sku: 'PIN-ZOR-DR', quantity: 2, stockDelta: -2 },
      { sku: 'PRT-JAR-A5', quantity: 2, stockDelta: -2 },
    ],
  });
  insertInventoryNoteFixture(db, variantBySku, {
    noteType: 'partner_wholesale_out',
    partnerId: cafeLibretaId,
    paymentStatus: 'paid',
    paymentMethodCode: 'cash',
    notes: 'Pedido liquidado en efectivo al entregar.',
    items: [
      { sku: 'STK-PERI-01', quantity: 4, stockDelta: -4, unitPriceCents: 1800 },
      { sku: 'PRT-JAR-A6', quantity: 3, stockDelta: -3, unitPriceCents: 4500 },
    ],
  });

  return { partnersCount: 3, inventoryNotesCount: 6, settlementsCount: 1 };
}

function insertDemoFixtures(db) {
  const insCat = db.prepare(
    `INSERT INTO categories (id, name, slug, sort_order, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const insSub = db.prepare(
    `INSERT INTO subcategories (id, category_id, name, slug, sort_order, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const insProd = db.prepare(
    `INSERT INTO products (id, sanity_id, product_scope, name, slug, category_id, local_image_path, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  );
  const insProdSub = db.prepare(
    `INSERT INTO product_subcategories (product_id, subcategory_id) VALUES (?, ?)`,
  );
  const insKeyword = db.prepare(
    `INSERT INTO product_keywords (product_id, keyword) VALUES (?, ?)`,
  );
  const insVar = db.prepare(
    `INSERT INTO product_variants (id, product_id, sanity_variant_key, label, is_default, sku, stock, price_cents, cost_cents, sort_order, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  );
  const insAttr = db.prepare(
    `INSERT INTO variant_attributes (variant_id, attr_name, attr_value) VALUES (?, ?, ?)`,
  );
  const insPromo = db.prepare(
    `INSERT INTO promotions (id, name, description, promo_type, scope_type, min_qty, buy_qty, pay_qty, bundle_price_cents, discount_bps, discount_cents, min_subtotal_cents, priority, is_stackable, is_auto_apply, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, 1, ?, ?)`,
  );
  const insPromoTarget = db.prepare(
    `INSERT INTO promotion_targets (id, promotion_id, target_type, category_id, required_qty)
     VALUES (?, ?, 'category', ?, ?)`,
  );
  const upsertSetting = db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  );

  const catIds = {};
  for (const [slug, name, order] of [
    ['stickers', 'Stickers', 1],
    ['llaveros', 'Llaveros', 2],
    ['pines', 'Pines', 3],
    ['prints', 'Prints', 4],
  ]) {
    const id = randomUUID();
    catIds[slug] = id;
    insCat.run(id, name, slug, order, NOW_ISO);
  }

  const subIds = {};
  for (const [slug, catSlug, name] of [
    ['holograficos', 'stickers', 'Holográficos'],
    ['acrilicos', 'llaveros', 'Acrílicos'],
    ['esmaltados', 'pines', 'Esmaltados'],
    ['postales', 'prints', 'Postales'],
  ]) {
    const id = randomUUID();
    subIds[slug] = id;
    insSub.run(id, catIds[catSlug], name, slug, 1, NOW_ISO);
  }

  const catalog = [
    {
      name: 'Sticker Periquito Lector',
      slug: 'sticker-periquito-lector',
      scope: 'pos_only',
      sanityId: null,
      thumb: DEMO_THUMBS.periquito,
      cat: 'stickers',
      sub: 'holograficos',
      keywords: ['periquito', 'holo', 'ave'],
      variants: [{ key: null, label: 'Estándar', def: 1, sku: 'STK-PERI-01', stock: 18, price: 2500, cost: 600, attrs: [] }],
    },
    {
      name: 'Sticker Gato Café',
      slug: 'sticker-gato-cafe',
      scope: 'web_sync',
      sanityId: 'demo-san-01',
      thumb: DEMO_THUMBS.gato,
      cat: 'stickers',
      sub: 'holograficos',
      keywords: ['gato', 'cafe', 'kawaii'],
      variants: [{ key: null, label: 'Estándar', def: 1, sku: 'STK-GATO-02', stock: 12, price: 2500, cost: 600, attrs: [] }],
    },
    {
      name: 'Sticker Ajolote Nocturno',
      slug: 'sticker-ajolote-nocturno',
      scope: 'web_sync',
      sanityId: 'demo-san-02',
      thumb: DEMO_THUMBS.ajolote,
      cat: 'stickers',
      sub: null,
      keywords: ['ajolote', 'noche', 'mexico'],
      variants: [{ key: null, label: 'Estándar', def: 1, sku: 'STK-AJOL-03', stock: 1, price: 3000, cost: 750, attrs: [] }],
    },
    {
      name: 'Llavero Dragón Acrílico',
      slug: 'llavero-dragon-acrilico',
      scope: 'web_sync',
      sanityId: 'demo-san-03',
      thumb: DEMO_THUMBS.dragon,
      cat: 'llaveros',
      sub: 'acrilicos',
      keywords: ['dragon', 'acrilico', 'llavero'],
      variants: [
        { key: 'azul-maya', label: 'Azul Maya', def: 1, sku: 'LLA-DRG-AZ', stock: 6, price: 9500, cost: 3000, attrs: [['Color', 'Azul Maya']] },
        { key: 'rosa-mexicano', label: 'Rosa Mexicano', def: 0, sku: 'LLA-DRG-RS', stock: 4, price: 11000, cost: 3400, attrs: [['Color', 'Rosa Mexicano']] },
      ],
    },
    {
      name: 'Llavero Fantasma Tornasol',
      slug: 'llavero-fantasma-tornasol',
      scope: 'pos_only',
      sanityId: null,
      thumb: DEMO_THUMBS.fantasma,
      cat: 'llaveros',
      sub: 'acrilicos',
      keywords: ['fantasma', 'tornasol'],
      variants: [{ key: null, label: 'Estándar', def: 1, sku: 'LLA-FAN-01', stock: 0, price: 8500, cost: 2800, attrs: [] }],
    },
    {
      name: 'Pin Zorro Astral',
      slug: 'pin-zorro-astral',
      scope: 'web_sync',
      sanityId: 'demo-san-04',
      thumb: DEMO_THUMBS.zorro,
      cat: 'pines',
      sub: 'esmaltados',
      keywords: ['zorro', 'pin', 'esmalte'],
      variants: [
        { key: 'dorado', label: 'Dorado', def: 1, sku: 'PIN-ZOR-DR', stock: 5, price: 14000, cost: 4800, attrs: [['Acabado', 'Dorado']] },
        { key: 'niquel', label: 'Níquel', def: 0, sku: 'PIN-ZOR-NQ', stock: 3, price: 13000, cost: 4400, attrs: [['Acabado', 'Níquel']] },
      ],
    },
    {
      name: 'Pin Luna Mérida',
      slug: 'pin-luna-merida',
      scope: 'pos_only',
      sanityId: null,
      thumb: DEMO_THUMBS.luna,
      cat: 'pines',
      sub: 'esmaltados',
      keywords: ['luna', 'merida', 'esmalte'],
      variants: [{ key: null, label: 'Estándar', def: 1, sku: 'PIN-LUN-01', stock: 7, price: 12000, cost: 4100, attrs: [] }],
    },
    {
      name: 'Print Jardín Nocturno',
      slug: 'print-jardin-nocturno',
      scope: 'web_sync',
      sanityId: 'demo-san-05',
      thumb: DEMO_THUMBS.jardin,
      cat: 'prints',
      sub: 'postales',
      keywords: ['print', 'postal', 'jardin'],
      variants: [
        { key: 'a6-postal', label: 'A6 Postal', def: 1, sku: 'PRT-JAR-A6', stock: 9, price: 6000, cost: 1500, attrs: [['Tamaño', 'A6']] },
        { key: 'a5-arte', label: 'A5 Arte', def: 0, sku: 'PRT-JAR-A5', stock: 4, price: 11000, cost: 2800, attrs: [['Tamaño', 'A5']] },
      ],
    },
  ];

  let variantsCount = 0;
  const variantBySku = new Map();
  for (const item of catalog) {
    const prodId = randomUUID();
    insProd.run(
      prodId,
      item.sanityId,
      item.scope,
      item.name,
      item.slug,
      catIds[item.cat],
      item.thumb,
      NOW_ISO,
      NOW_ISO,
    );
    if (item.sub) {
      insProdSub.run(prodId, subIds[item.sub]);
    }
    for (const kw of item.keywords) {
      insKeyword.run(prodId, kw);
    }
    item.variants.forEach((variant, index) => {
      const varId = randomUUID();
      insVar.run(
        varId,
        prodId,
        variant.key,
        variant.label,
        variant.def,
        variant.sku,
        variant.stock,
        variant.price,
        variant.cost,
        index,
        NOW_ISO,
        NOW_ISO,
      );
      variantBySku.set(variant.sku, {
        id: varId,
        productName: item.name,
        variantLabel: variant.label,
        sku: variant.sku,
        stock: variant.stock,
        priceCents: variant.price,
        costCents: variant.cost,
      });
      for (const [attrName, attrValue] of variant.attrs) {
        insAttr.run(varId, attrName, attrValue);
      }
      variantsCount += 1;
    });
  }

  const p1 = randomUUID();
  insPromo.run(p1, '3 Stickers por $60', 'Paquete automático en stickers participantes.', 'bundle_price', 'category', 3, null, null, 6000, null, null, 10, 1, NOW_ISO, NOW_ISO);
  insPromoTarget.run(randomUUID(), p1, catIds.stickers, 1);

  const p2 = randomUUID();
  insPromo.run(p2, '15 % Cliente Frecuente', 'Aplicación manual desde la caja.', 'percent_off', 'all', null, null, null, null, 1500, null, 50, 0, NOW_ISO, NOW_ISO);

  const p3 = randomUUID();
  insPromo.run(p3, 'Combo Bazar: Llavero + Pin', 'Precio especial al combinar un llavero y un pin.', 'combo', 'combo', null, null, null, 19500, null, null, 20, 1, NOW_ISO, NOW_ISO);
  insPromoTarget.run(randomUUID(), p3, catIds.llaveros, 1);
  insPromoTarget.run(randomUUID(), p3, catIds.pines, 1);

  const demoQrSvg =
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

  upsertSetting.run('transfer_bank_name', 'Banco Demo Taller', NOW_ISO);
  upsertSetting.run('transfer_clabe', '012345678901234567', NOW_ISO);
  upsertSetting.run('transfer_beneficiary', 'Lector Pobre Estudio (Demo)', NOW_ISO);
  upsertSetting.run('transfer_qr_local_path', demoQrSvg, NOW_ISO);

  const partnerStats = insertPartnerFixtures(db, variantBySku);
  const sessionStats = insertSessionAndSyncFixtures(db, variantBySku, p1);

  return {
    productsCount: catalog.length,
    variantsCount,
    promotionsCount: 3,
    ...partnerStats,
    ...sessionStats,
  };
}

function insertSessionAndSyncFixtures(db, variantBySku, stickerPromoId) {
  const insSession = db.prepare(
    `INSERT INTO work_sessions (
      id, name, session_type, location, opening_cash_float_cents, status, started_at, closed_at, retention_expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insTicket = db.prepare(
    `INSERT INTO tickets (
      id, folio, session_id, session_number, customer_label, status, created_at, updated_at, confirmed_at, cancelled_at, cancel_reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insTicketItem = db.prepare(
    `INSERT INTO ticket_items (
      id, ticket_id, variant_id, product_name_snapshot, variant_label_snapshot,
      unit_price_cents_snapshot, unit_cost_cents_snapshot, quantity
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insTicketDiscount = db.prepare(
    `INSERT INTO ticket_discounts (
      id, ticket_id, ticket_item_id, promotion_id, source_type, discount_kind,
      label_snapshot, discount_bps, applied_amount_cents, reason, created_at
    ) VALUES (?, ?, NULL, ?, 'auto_promo', 'bundle_price', '3 Stickers por $60', NULL, 1500, NULL, ?)`,
  );
  const insPayment = db.prepare(
    `INSERT INTO ticket_payments (
      id, ticket_id, payment_method_code, amount_cents, applied_commission_bps,
      applied_fixed_fee_cents, applied_commission_tax_bps, created_at
    ) VALUES (?, ?, ?, ?, ?, 0, 0, ?)`,
  );
  const updStock = db.prepare('UPDATE product_variants SET stock = ?, updated_at = ? WHERE id = ?');
  const insMove = db.prepare(
    `INSERT INTO inventory_movements (
      id, variant_id, movement_type, quantity_delta, stock_before, stock_after,
      reference_type, reference_id, reason, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'ticket', ?, ?, ?)`,
  );

  const archivedId = randomUUID();
  const activeId = randomUUID();
  const fiveDaysAgo = new Date(Date.parse(NOW_ISO) - 5 * 86_400_000).toISOString();
  const retentionIso = new Date(Date.parse(NOW_ISO) + 55 * 86_400_000).toISOString();
  insSession.run(archivedId, 'Bazar Tsunami Mérida · Demo', 'tsunami', 'Centro de Convenciones Siglo XXI', 50_000, 'closed', fiveDaysAgo, fiveDaysAgo, retentionIso);
  insSession.run(activeId, 'FILEY · Stand Demo', 'filey', 'Centro de Convenciones Siglo XXI', 40_000, 'active', NOW_ISO, null, null);

  let sessionSeq = 0;
  function createTicket(spec) {
    const id = randomUUID();
    const folio = nextDemoFolio(db, 'last_ticket_seq', 'LP');
    sessionSeq += 1;
    insTicket.run(
      id,
      folio,
      spec.sessionId,
      spec.sessionNumber ?? sessionSeq,
      spec.customerLabel ?? null,
      spec.status,
      spec.at,
      spec.at,
      spec.status === 'confirmed' || spec.status === 'cancelled' ? spec.at : null,
      spec.status === 'cancelled' ? spec.at : null,
      spec.cancelReason ?? null,
    );
    for (const line of spec.items) {
      const v = variantBySku.get(line.sku);
      insTicketItem.run(randomUUID(), id, v.id, v.productName, v.variantLabel, v.priceCents, v.costCents, line.qty);
      if (spec.status === 'confirmed') {
        const before = v.stock;
        const after = before - line.qty;
        v.stock = after;
        updStock.run(after, spec.at, v.id);
        insMove.run(randomUUID(), v.id, 'ticket_sale', -line.qty, before, after, id, 'Venta demo', spec.at);
      }
    }
    if (spec.promo) {
      insTicketDiscount.run(randomUUID(), id, stickerPromoId, spec.at);
    }
    for (const leg of spec.payments ?? []) {
      const bps = leg.code === 'terminal' ? 500 : 0;
      insPayment.run(randomUUID(), id, leg.code, leg.amount, bps, spec.at);
    }
    return id;
  }

  createTicket({ sessionId: archivedId, status: 'confirmed', at: fiveDaysAgo, promo: true, items: [{ sku: 'STK-PERI-01', qty: 2 }, { sku: 'STK-GATO-02', qty: 1 }], payments: [{ code: 'cash', amount: 6000 }] });
  createTicket({ sessionId: archivedId, status: 'confirmed', at: fiveDaysAgo, items: [{ sku: 'LLA-DRG-RS', qty: 1 }, { sku: 'PRT-JAR-A6', qty: 1 }], payments: [{ code: 'transfer', amount: 17_000 }] });
  createTicket({ sessionId: archivedId, status: 'confirmed', at: fiveDaysAgo, items: [{ sku: 'PIN-ZOR-DR', qty: 1 }], payments: [{ code: 'terminal', amount: 14_000 }] });
  createTicket({ sessionId: archivedId, status: 'confirmed', at: fiveDaysAgo, items: [{ sku: 'LLA-DRG-AZ', qty: 1 }, { sku: 'PIN-LUN-01', qty: 1 }], payments: [{ code: 'cash', amount: 11_500 }, { code: 'terminal', amount: 10_000 }] });
  createTicket({ sessionId: archivedId, status: 'cancelled', at: fiveDaysAgo, cancelReason: 'Cliente cambió de artículo en bazar', items: [{ sku: 'PRT-JAR-A6', qty: 1 }], payments: [{ code: 'cash', amount: 6000 }] });

  const cutId = randomUUID();
  db.prepare(
    `INSERT INTO session_cuts (
      id, session_id, opening_cash_float_cents, physical_cash_gross_cents,
      expected_physical_cash_cents, counted_physical_cash_cents, cash_discrepancy_cents,
      total_all_methods_gross_cents, total_discount_cents, total_commission_cents,
      total_production_cost_cents, net_profit_cents, confirmed_tickets_count,
      cancelled_tickets_count, created_at
    ) VALUES (?, ?, 50000, 17500, 67500, 67500, 0, 58500, 1500, 1200, 18600, 38700, 4, 1, ?)`,
  ).run(cutId, archivedId, fiveDaysAgo);
  const insBreakdown = db.prepare(
    `INSERT INTO session_cut_breakdowns (cut_id, payment_method_code, gross_cents, commission_cents, net_cents, tickets_count)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  insBreakdown.run(cutId, 'cash', 17_500, 0, 17_500, 2);
  insBreakdown.run(cutId, 'transfer', 17_000, 0, 17_000, 1);
  insBreakdown.run(cutId, 'terminal', 24_000, 1200, 22_800, 2);

  sessionSeq = 0;
  createTicket({ sessionId: activeId, status: 'confirmed', at: NOW_ISO, items: [{ sku: 'STK-PERI-01', qty: 1 }, { sku: 'PRT-JAR-A6', qty: 1 }], payments: [{ code: 'cash', amount: 8500 }] });
  createTicket({ sessionId: activeId, status: 'confirmed', at: NOW_ISO, items: [{ sku: 'PIN-ZOR-NQ', qty: 1 }], payments: [{ code: 'transfer', amount: 13_000 }] });
  createTicket({ sessionId: activeId, status: 'draft', at: NOW_ISO, customerLabel: 'Mesa 2 · Demo', items: [{ sku: 'LLA-DRG-AZ', qty: 1 }, { sku: 'STK-GATO-02', qty: 1 }] });

  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ('last_session_ticket_seq', '3', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(NOW_ISO);

  db.prepare(
    `INSERT INTO sync_logs (
      id, direction, mode, file_name, file_sha256, idempotency_key,
      rows_total, rows_created, rows_updated, rows_skipped, rows_failed, status, summary_json, created_at
    ) VALUES (?, 'import', 'set', 'catalogo_sanity_demo.csv', NULL, NULL, 7, 5, 2, 0, 0, 'success', NULL, ?)`,
  ).run(randomUUID(), NOW_ISO);

  return { sessionsCount: 2, syncLogsCount: 1 };
}

/**
 * Resuelve la ruta absoluta de `adb` priorizando `ANDROID_HOME`/`ANDROID_SDK_ROOT`
 * para evitar búsquedas implícitas sobre `PATH` (`javascript:S4036`).
 */
function resolveAdbBinary() {
  const adbName = process.platform === 'win32' ? 'adb.exe' : 'adb';
  const candidates = [];
  for (const sdkVar of [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT]) {
    if (sdkVar?.trim()) {
      candidates.push(join(sdkVar.trim(), 'platform-tools', adbName));
    }
  }
  if (process.platform === 'win32' && process.env.LOCALAPPDATA?.trim()) {
    candidates.push(join(process.env.LOCALAPPDATA.trim(), 'Android', 'Sdk', 'platform-tools', adbName));
  }
  for (const entry of (process.env.PATH ?? '').split(delimiter)) {
    const trimmed = entry.trim();
    if (trimmed) {
      candidates.push(join(trimmed, adbName));
    }
  }
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error(
      'No se encontró el binario adb. Configura ANDROID_HOME / Android SDK Platform-Tools.',
    );
  }
  return found;
}

function pushDatabaseToAndroid(outPath, targetMode) {
  const adbPath = resolveAdbBinary();
  const devicesOut = execFileSync(adbPath, ['devices'], { encoding: 'utf8' });
  const hasDevice = devicesOut
    .split(/\r?\n/)
    .slice(1)
    .some((line) => line.trim().endsWith('\tdevice'));
  if (!hasDevice) {
    throw new Error('No hay dispositivo Android autorizado conectado vía adb.');
  }
  const targetDbFile = targetMode === 'demo' ? 'lectorpobre_demoSQLite.db' : 'lectorpobre_prodSQLite.db';
  execFileSync(adbPath, ['shell', 'am', 'force-stop', APP_ID], { stdio: 'inherit' });
  execFileSync(
    adbPath,
    [
      'shell',
      `run-as ${APP_ID} sh -c "mkdir -p databases && rm -f databases/${targetDbFile}-wal databases/${targetDbFile}-shm"`,
    ],
    { stdio: 'inherit' },
  );
  const bytes = readFileSync(outPath);
  execFileSync(
    adbPath,
    ['exec-in', `run-as ${APP_ID} sh -c "cat > databases/${targetDbFile}"`],
    { input: bytes },
  );
  execFileSync(adbPath, ['shell', 'am', 'start', '-n', `${APP_ID}/.MainActivity`], {
    stdio: 'inherit',
  });
  console.log(`[OK] Base de prueba sembrada en Android: databases/${targetDbFile}`);
}

function main() {
  const { outPath, pushAndroidTarget } = parseCliArgs(process.argv.slice(2));
  for (const suffix of ['', '-wal', '-shm']) {
    rmSync(`${outPath}${suffix}`, { force: true });
  }

  const db = new Database(outPath);
  let stats;
  try {
    db.pragma('auto_vacuum = INCREMENTAL');
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    db.pragma('synchronous = NORMAL');
    for (const [index, migrationPath] of MIGRATION_PATHS.entries()) {
      const sql = readFileSync(migrationPath, 'utf8');
      if (index > 0) {
        db.pragma('foreign_keys = OFF');
      }
      db.exec(sql);
      if (index > 0) {
        db.pragma('foreign_keys = ON');
      }
    }
    const fkErrors = db.pragma('foreign_key_check');
    if (Array.isArray(fkErrors) && fkErrors.length > 0) {
      throw new Error(`PRAGMA foreign_key_check falló: ${JSON.stringify(fkErrors)}`);
    }
    const runSeed = db.transaction(() => insertDemoFixtures(db));
    stats = runSeed();
    db.pragma('user_version = 3');
    const integrity = db.pragma('integrity_check', { simple: true });
    if (integrity !== 'ok') {
      const detail = typeof integrity === 'string' ? integrity : JSON.stringify(integrity);
      throw new Error(`PRAGMA integrity_check falló: ${detail}`);
    }
    db.pragma('wal_checkpoint(TRUNCATE)');
  } finally {
    db.close();
  }

  console.log(
    `[OK] Base demo v3 generada en ${outPath} (4 categorías, ${stats.productsCount} productos, ${stats.variantsCount} variantes, ${stats.promotionsCount} promociones, ${stats.partnersCount} aliados, ${stats.inventoryNotesCount} notas, ${stats.settlementsCount} liquidación, ${stats.sessionsCount} sesiones, ${stats.syncLogsCount} log CSV).`,
  );
  if (pushAndroidTarget) {
    pushDatabaseToAndroid(outPath, pushAndroidTarget);
  }
}

main();
