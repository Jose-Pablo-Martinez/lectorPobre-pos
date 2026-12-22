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
const SCHEMA_PATH = resolve(process.cwd(), 'src/database/migrations/001_initial_schema.sql');
const DEFAULT_OUT_PATH = resolve(process.cwd(), 'lectorpobre_demo.db');
const NOW_ISO = new Date().toISOString();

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
    `INSERT INTO products (id, sanity_id, product_scope, name, slug, category_id, is_active, created_at, updated_at)
     VALUES (?, NULL, 'pos_only', ?, ?, ?, 1, ?, ?)`,
  );
  const insProdSub = db.prepare(
    `INSERT INTO product_subcategories (product_id, subcategory_id) VALUES (?, ?)`,
  );
  const insKeyword = db.prepare(
    `INSERT INTO product_keywords (product_id, keyword) VALUES (?, ?)`,
  );
  const insVar = db.prepare(
    `INSERT INTO product_variants (id, product_id, label, is_default, sku, stock, price_cents, cost_cents, sort_order, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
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
      cat: 'stickers',
      sub: 'holograficos',
      keywords: ['periquito', 'holo', 'ave'],
      variants: [{ label: 'Estándar', def: 1, sku: 'STK-PERI-01', stock: 18, price: 2500, cost: 600, attrs: [] }],
    },
    {
      name: 'Sticker Gato Café',
      slug: 'sticker-gato-cafe',
      cat: 'stickers',
      sub: 'holograficos',
      keywords: ['gato', 'cafe', 'kawaii'],
      variants: [{ label: 'Estándar', def: 1, sku: 'STK-GATO-02', stock: 12, price: 2500, cost: 600, attrs: [] }],
    },
    {
      name: 'Sticker Ajolote Nocturno',
      slug: 'sticker-ajolote-nocturno',
      cat: 'stickers',
      sub: null,
      keywords: ['ajolote', 'noche', 'mexico'],
      variants: [{ label: 'Estándar', def: 1, sku: 'STK-AJOL-03', stock: 1, price: 3000, cost: 750, attrs: [] }],
    },
    {
      name: 'Llavero Dragón Acrílico',
      slug: 'llavero-dragon-acrilico',
      cat: 'llaveros',
      sub: 'acrilicos',
      keywords: ['dragon', 'acrilico', 'llavero'],
      variants: [
        { label: 'Azul Maya', def: 1, sku: 'LLA-DRG-AZ', stock: 6, price: 9500, cost: 3000, attrs: [['Color', 'Azul Maya']] },
        { label: 'Rosa Mexicano', def: 0, sku: 'LLA-DRG-RS', stock: 4, price: 11000, cost: 3400, attrs: [['Color', 'Rosa Mexicano']] },
      ],
    },
    {
      name: 'Llavero Fantasma Tornasol',
      slug: 'llavero-fantasma-tornasol',
      cat: 'llaveros',
      sub: 'acrilicos',
      keywords: ['fantasma', 'tornasol'],
      variants: [{ label: 'Estándar', def: 1, sku: 'LLA-FAN-01', stock: 0, price: 8500, cost: 2800, attrs: [] }],
    },
    {
      name: 'Pin Zorro Astral',
      slug: 'pin-zorro-astral',
      cat: 'pines',
      sub: 'esmaltados',
      keywords: ['zorro', 'pin', 'esmalte'],
      variants: [
        { label: 'Dorado', def: 1, sku: 'PIN-ZOR-DR', stock: 5, price: 14000, cost: 4800, attrs: [['Acabado', 'Dorado']] },
        { label: 'Níquel', def: 0, sku: 'PIN-ZOR-NQ', stock: 3, price: 13000, cost: 4400, attrs: [['Acabado', 'Níquel']] },
      ],
    },
    {
      name: 'Pin Luna Mérida',
      slug: 'pin-luna-merida',
      cat: 'pines',
      sub: 'esmaltados',
      keywords: ['luna', 'merida', 'esmalte'],
      variants: [{ label: 'Estándar', def: 1, sku: 'PIN-LUN-01', stock: 7, price: 12000, cost: 4100, attrs: [] }],
    },
    {
      name: 'Print Jardín Nocturno',
      slug: 'print-jardin-nocturno',
      cat: 'prints',
      sub: 'postales',
      keywords: ['print', 'postal', 'jardin'],
      variants: [
        { label: 'A6 Postal', def: 1, sku: 'PRT-JAR-A6', stock: 9, price: 6000, cost: 1500, attrs: [['Tamaño', 'A6']] },
        { label: 'A5 Arte', def: 0, sku: 'PRT-JAR-A5', stock: 4, price: 11000, cost: 2800, attrs: [['Tamaño', 'A5']] },
      ],
    },
  ];

  let variantsCount = 0;
  for (const item of catalog) {
    const prodId = randomUUID();
    insProd.run(prodId, item.name, item.slug, catIds[item.cat], NOW_ISO, NOW_ISO);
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

  return { productsCount: catalog.length, variantsCount, promotionsCount: 3 };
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
  const schemaSql = readFileSync(SCHEMA_PATH, 'utf8');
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
    db.exec(schemaSql);
    const runSeed = db.transaction(() => insertDemoFixtures(db));
    stats = runSeed();
    db.pragma('user_version = 1');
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
    `[OK] Base demo generada en ${outPath} (4 categorías, ${stats.productsCount} productos, ${stats.variantsCount} variantes, ${stats.promotionsCount} promociones).`,
  );
  if (pushAndroidTarget) {
    pushDatabaseToAndroid(outPath, pushAndroidTarget);
  }
}

main();
