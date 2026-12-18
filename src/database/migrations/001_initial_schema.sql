-- =============================================================================
-- Migration 001: Initial 3NF SQLite schema for lectorpobre-pos
-- Engine: SQLite 3 (auto_vacuum = INCREMENTAL applied in open() prior to WAL)
-- Monetary convention: INTEGER in MXN cents (e.g. $45.50 -> 4550)
-- Commission convention: INTEGER in basis points / bps (e.g. 5.00% -> 500)
-- Date convention: TEXT in ISO-8601 UTC (YYYY-MM-DDTHH:MM:SS.sssZ)
-- =============================================================================

PRAGMA foreign_keys = ON;

-- 1. Categories (mirrored from Sanity `categoria`)
CREATE TABLE IF NOT EXISTS categories (
    id          TEXT PRIMARY KEY,
    sanity_id   TEXT UNIQUE,
    name        TEXT NOT NULL CHECK (length(trim(name)) >= 1),
    slug        TEXT NOT NULL UNIQUE,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    updated_at  TEXT NOT NULL
);

-- 2. Subcategories (mirrored from Sanity `subcategoria`)
CREATE TABLE IF NOT EXISTS subcategories (
    id           TEXT PRIMARY KEY,
    sanity_id    TEXT UNIQUE,
    category_id  TEXT NOT NULL,
    name         TEXT NOT NULL CHECK (length(trim(name)) >= 1),
    slug         TEXT NOT NULL UNIQUE,
    sort_order   INTEGER NOT NULL DEFAULT 0,
    updated_at   TEXT NOT NULL,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
);

-- 3. Products (Parent commercial entity from Sanity `producto` + POS scope; NO quality_grade)
CREATE TABLE IF NOT EXISTS products (
    id                 TEXT PRIMARY KEY,
    sanity_id          TEXT UNIQUE,
    name               TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
    slug               TEXT,
    description        TEXT,
    category_id        TEXT NOT NULL,
    is_active          INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    product_scope      TEXT NOT NULL DEFAULT 'pos_only' CHECK (product_scope IN ('web_sync', 'pos_only')),
    remote_image_url   TEXT,
    local_image_path   TEXT,
    sanity_rev         TEXT,
    sanity_updated_at  TEXT,
    created_at         TEXT NOT NULL,
    updated_at         TEXT NOT NULL,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
    CHECK (
        (product_scope = 'pos_only' AND sanity_id IS NULL)
        OR (product_scope = 'web_sync' AND sanity_id IS NOT NULL AND length(trim(sanity_id)) > 0)
    )
);

-- 3b. Product Variants (sellable & inventory units: 1 implicit default row for simple products, N rows for variants)
CREATE TABLE IF NOT EXISTS product_variants (
    id                   TEXT PRIMARY KEY,
    product_id           TEXT NOT NULL,
    sanity_variant_key   TEXT,
    sku                  TEXT UNIQUE,
    label                TEXT NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 120),
    is_default           INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
    stock                INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0 AND stock <= 99999),
    price_cents          INTEGER NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
    cost_cents           INTEGER NOT NULL DEFAULT 0 CHECK (cost_cents >= 0),
    is_active            INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    low_stock_threshold  INTEGER CHECK (low_stock_threshold IS NULL OR low_stock_threshold >= 0),
    remote_image_url     TEXT,
    local_image_path     TEXT,
    sort_order           INTEGER NOT NULL DEFAULT 0,
    created_at           TEXT NOT NULL,
    updated_at           TEXT NOT NULL,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    UNIQUE (product_id, sanity_variant_key)
);

-- At most one implicit default variant per product
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_default_variant
ON product_variants(product_id) WHERE is_default = 1;

-- 3c. Variant Attributes (normalizes Sanity `variantes[].atributos[]` in 1NF/3FN)
CREATE TABLE IF NOT EXISTS variant_attributes (
    variant_id  TEXT NOT NULL,
    attr_name   TEXT NOT NULL CHECK (length(trim(attr_name)) BETWEEN 1 AND 60),
    attr_value  TEXT NOT NULL CHECK (length(trim(attr_value)) BETWEEN 1 AND 80),
    PRIMARY KEY (variant_id, attr_name),
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE
);

-- 4. Product <-> Subcategory N:M junction (1NF/3FN)
CREATE TABLE IF NOT EXISTS product_subcategories (
    product_id      TEXT NOT NULL,
    subcategory_id  TEXT NOT NULL,
    PRIMARY KEY (product_id, subcategory_id),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (subcategory_id) REFERENCES subcategories(id) ON DELETE CASCADE
);

-- Enforce Sanity rule on INSERT, UPDATE, and parent category change
CREATE TRIGGER IF NOT EXISTS trg_validate_product_subcategory_parent
BEFORE INSERT ON product_subcategories
FOR EACH ROW
WHEN (
    (SELECT category_id FROM products WHERE id = NEW.product_id)
    !=
    (SELECT category_id FROM subcategories WHERE id = NEW.subcategory_id)
)
BEGIN
    SELECT RAISE(ABORT, 'SUBCATEGORY_CATEGORY_MISMATCH');
END;

CREATE TRIGGER IF NOT EXISTS trg_validate_product_subcategory_parent_upd
BEFORE UPDATE ON product_subcategories
FOR EACH ROW
WHEN (
    (SELECT category_id FROM products WHERE id = NEW.product_id)
    !=
    (SELECT category_id FROM subcategories WHERE id = NEW.subcategory_id)
)
BEGIN
    SELECT RAISE(ABORT, 'SUBCATEGORY_CATEGORY_MISMATCH');
END;

CREATE TRIGGER IF NOT EXISTS trg_cleanup_subcategories_on_category_change
AFTER UPDATE OF category_id ON products
FOR EACH ROW
WHEN OLD.category_id != NEW.category_id
BEGIN
    DELETE FROM product_subcategories
    WHERE product_id = NEW.id
      AND subcategory_id IN (
          SELECT id FROM subcategories WHERE category_id != NEW.category_id
      );
END;

-- 5. Product Keywords (normalizes Sanity `palabrasClave[]` in 1NF/3FN)
CREATE TABLE IF NOT EXISTS product_keywords (
    product_id  TEXT NOT NULL,
    keyword     TEXT NOT NULL CHECK (length(trim(keyword)) >= 1),
    PRIMARY KEY (product_id, keyword),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- 6. Payment Methods Catalog (3NF separation of configurable fee structure & physical cash rule)
CREATE TABLE IF NOT EXISTS payment_methods (
    code                    TEXT PRIMARY KEY CHECK (code IN ('cash', 'transfer', 'terminal')),
    display_name            TEXT NOT NULL,
    commission_bps          INTEGER NOT NULL DEFAULT 0 CHECK (commission_bps BETWEEN 0 AND 10000),
    fixed_fee_cents         INTEGER NOT NULL DEFAULT 0 CHECK (fixed_fee_cents >= 0),
    commission_tax_bps      INTEGER NOT NULL DEFAULT 0 CHECK (commission_tax_bps BETWEEN 0 AND 10000),
    counts_as_physical_cash INTEGER NOT NULL DEFAULT 0 CHECK (counts_as_physical_cash IN (0, 1)),
    is_active               INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);

INSERT OR IGNORE INTO payment_methods (
    code, display_name, commission_bps, fixed_fee_cents, commission_tax_bps, counts_as_physical_cash, is_active
) VALUES
    ('cash',     'Efectivo',           0,   0, 0, 1, 1),
    ('transfer', 'Transferencia',      0,   0, 0, 0, 1),
    ('terminal', 'Terminal (Tarjeta)', 500, 0, 0, 0, 1);

-- 7. Work Sessions (Bazares, Lucha Libre, Taller) with optional opening float & 2-month retention
CREATE TABLE IF NOT EXISTS work_sessions (
    id                        TEXT PRIMARY KEY,
    name                      TEXT NOT NULL CHECK (length(trim(name)) >= 2),
    session_type              TEXT NOT NULL DEFAULT 'bazar' CHECK (session_type IN ('bazar', 'lucha_libre', 'workshop', 'other')),
    location                  TEXT,
    opening_cash_float_cents  INTEGER NOT NULL DEFAULT 0 CHECK (opening_cash_float_cents >= 0),
    status                    TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
    started_at                TEXT NOT NULL,
    closed_at                 TEXT,
    retention_expires_at      TEXT,
    notes                     TEXT
);

-- Only one work session can be active at a time
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_work_session
ON work_sessions(status) WHERE status = 'active';

-- 8. Tickets (supports multiple concurrent 'draft' tickets; payment legs normalized in ticket_payments)
CREATE TABLE IF NOT EXISTS tickets (
    id                        TEXT PRIMARY KEY,
    folio                     TEXT NOT NULL UNIQUE,
    session_id                TEXT NOT NULL,
    customer_label            TEXT,
    status                    TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'cancelled')),
    notes                     TEXT,
    created_at                TEXT NOT NULL,
    updated_at                TEXT NOT NULL,
    confirmed_at              TEXT,
    cancelled_at              TEXT,
    stock_restored_on_cancel  INTEGER CHECK (stock_restored_on_cancel IS NULL OR stock_restored_on_cancel IN (0, 1)),
    cancel_reason             TEXT,
    FOREIGN KEY (session_id) REFERENCES work_sessions(id) ON DELETE CASCADE
);

-- 8b. Ticket Payments (1..N payments per confirmed ticket supporting single & split payments in 3FN)
CREATE TABLE IF NOT EXISTS ticket_payments (
    id                          TEXT PRIMARY KEY,
    ticket_id                   TEXT NOT NULL,
    payment_method_code         TEXT NOT NULL,
    amount_cents                INTEGER NOT NULL CHECK (amount_cents >= 0),
    applied_commission_bps      INTEGER NOT NULL DEFAULT 0 CHECK (applied_commission_bps BETWEEN 0 AND 10000),
    applied_fixed_fee_cents     INTEGER NOT NULL DEFAULT 0 CHECK (applied_fixed_fee_cents >= 0),
    applied_commission_tax_bps  INTEGER NOT NULL DEFAULT 0 CHECK (applied_commission_tax_bps BETWEEN 0 AND 10000),
    created_at                  TEXT NOT NULL,
    UNIQUE (ticket_id, payment_method_code),
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    FOREIGN KEY (payment_method_code) REFERENCES payment_methods(code) ON DELETE RESTRICT
);

-- 9. Ticket Line Items (references sellable variant; no redundant line_total_cents column)
CREATE TABLE IF NOT EXISTS ticket_items (
    id                         TEXT PRIMARY KEY,
    ticket_id                  TEXT NOT NULL,
    variant_id                 TEXT NOT NULL,
    product_name_snapshot      TEXT NOT NULL,
    variant_label_snapshot     TEXT NOT NULL DEFAULT '',
    unit_price_cents_snapshot  INTEGER NOT NULL CHECK (unit_price_cents_snapshot >= 0),
    unit_cost_cents_snapshot   INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_cents_snapshot >= 0),
    quantity                   INTEGER NOT NULL CHECK (quantity > 0),
    UNIQUE (ticket_id, variant_id),
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT
);

-- 10. Session Cuts (immutable financial summary & optional cash count reconciliation)
CREATE TABLE IF NOT EXISTS session_cuts (
    id                             TEXT PRIMARY KEY,
    session_id                     TEXT NOT NULL UNIQUE,
    opening_cash_float_cents       INTEGER NOT NULL DEFAULT 0 CHECK (opening_cash_float_cents >= 0),
    physical_cash_gross_cents      INTEGER NOT NULL CHECK (physical_cash_gross_cents >= 0),
    expected_physical_cash_cents   INTEGER NOT NULL DEFAULT 0 CHECK (expected_physical_cash_cents >= 0),
    counted_physical_cash_cents    INTEGER CHECK (counted_physical_cash_cents IS NULL OR counted_physical_cash_cents >= 0),
    cash_discrepancy_cents         INTEGER,
    total_all_methods_gross_cents  INTEGER NOT NULL CHECK (total_all_methods_gross_cents >= 0),
    total_discount_cents           INTEGER NOT NULL DEFAULT 0 CHECK (total_discount_cents >= 0),
    total_commission_cents         INTEGER NOT NULL CHECK (total_commission_cents >= 0),
    total_production_cost_cents    INTEGER NOT NULL CHECK (total_production_cost_cents >= 0),
    net_profit_cents               INTEGER NOT NULL,
    confirmed_tickets_count        INTEGER NOT NULL CHECK (confirmed_tickets_count >= 0),
    cancelled_tickets_count        INTEGER NOT NULL CHECK (cancelled_tickets_count >= 0),
    created_at                     TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES work_sessions(id) ON DELETE CASCADE,
    CHECK (expected_physical_cash_cents = opening_cash_float_cents + physical_cash_gross_cents),
    CHECK (
        (counted_physical_cash_cents IS NULL AND cash_discrepancy_cents IS NULL)
        OR (
            counted_physical_cash_cents IS NOT NULL
            AND cash_discrepancy_cents = counted_physical_cash_cents - expected_physical_cash_cents
        )
    )
);

-- 11. Session Cut Breakdown by Payment Method (3FN — cash, transfer, terminal)
CREATE TABLE IF NOT EXISTS session_cut_breakdowns (
    cut_id               TEXT NOT NULL,
    payment_method_code  TEXT NOT NULL,
    gross_cents          INTEGER NOT NULL CHECK (gross_cents >= 0),
    commission_cents     INTEGER NOT NULL CHECK (commission_cents >= 0),
    net_cents            INTEGER NOT NULL,
    tickets_count        INTEGER NOT NULL CHECK (tickets_count >= 0),
    PRIMARY KEY (cut_id, payment_method_code),
    FOREIGN KEY (cut_id) REFERENCES session_cuts(id) ON DELETE CASCADE,
    FOREIGN KEY (payment_method_code) REFERENCES payment_methods(code) ON DELETE RESTRICT
);

-- 12. Inventory Kardex (append-only stock movement audit trail per variant)
CREATE TABLE IF NOT EXISTS inventory_movements (
    id              TEXT PRIMARY KEY,
    variant_id      TEXT NOT NULL,
    movement_type   TEXT NOT NULL CHECK (
        movement_type IN (
            'ticket_sale',
            'ticket_cancel_restore',
            'ticket_cancel_no_restore',
            'restock',
            'manual_adjust',
            'csv_import',
            'initial_load',
            'partner_consignment_out',
            'partner_consignment_return',
            'partner_wholesale_out'
        )
    ),
    quantity_delta  INTEGER NOT NULL,
    stock_before    INTEGER NOT NULL CHECK (stock_before >= 0),
    stock_after     INTEGER NOT NULL CHECK (stock_after >= 0),
    reference_type  TEXT,
    reference_id    TEXT,
    reason          TEXT,
    created_at      TEXT NOT NULL,
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT
);

-- 13. CSV Sync Logs (import/export traceability)
CREATE TABLE IF NOT EXISTS sync_logs (
    id               TEXT PRIMARY KEY,
    direction        TEXT NOT NULL CHECK (direction IN ('import', 'export')),
    mode             TEXT NOT NULL CHECK (mode IN ('set', 'delta', 'bootstrap_upsert')),
    file_name        TEXT NOT NULL,
    file_sha256      TEXT,
    idempotency_key  TEXT,
    rows_total       INTEGER NOT NULL DEFAULT 0 CHECK (rows_total >= 0),
    rows_created     INTEGER NOT NULL DEFAULT 0 CHECK (rows_created >= 0),
    rows_updated     INTEGER NOT NULL DEFAULT 0 CHECK (rows_updated >= 0),
    rows_skipped     INTEGER NOT NULL DEFAULT 0 CHECK (rows_skipped >= 0),
    rows_failed      INTEGER NOT NULL DEFAULT 0 CHECK (rows_failed >= 0),
    status           TEXT NOT NULL CHECK (status IN ('preview', 'success', 'partial', 'failed')),
    summary_json     TEXT,
    created_at       TEXT NOT NULL
);

-- 14. Partner Locations (Third-party points of sale e.g. Casa Esmeralda)
CREATE TABLE IF NOT EXISTS partner_locations (
    id                      TEXT PRIMARY KEY,
    name                    TEXT NOT NULL UNIQUE CHECK (length(trim(name)) BETWEEN 2 AND 100),
    business_model          TEXT NOT NULL DEFAULT 'consignment' CHECK (business_model IN ('consignment', 'wholesale', 'both')),
    default_commission_bps  INTEGER NOT NULL DEFAULT 0 CHECK (default_commission_bps BETWEEN 0 AND 10000),
    contact_name            TEXT,
    contact_phone           TEXT,
    address                 TEXT,
    notes                   TEXT,
    is_active               INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at              TEXT NOT NULL,
    updated_at              TEXT NOT NULL
);

-- 15. Inventory Notes (Chronological entries, partner dispatches & returns outside cash cuts)
CREATE TABLE IF NOT EXISTS inventory_notes (
    id                   TEXT PRIMARY KEY,
    folio                TEXT NOT NULL UNIQUE,
    note_type            TEXT NOT NULL CHECK (
        note_type IN (
            'entry',
            'partner_consignment_out',
            'partner_consignment_return',
            'partner_wholesale_out'
        )
    ),
    partner_id           TEXT,
    source               TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'csv_delta')),
    sync_log_id          TEXT,
    payment_method_code  TEXT,
    payment_status       TEXT NOT NULL DEFAULT 'not_applicable' CHECK (payment_status IN ('not_applicable', 'pending', 'paid')),
    paid_at              TEXT,
    notes                TEXT,
    created_at           TEXT NOT NULL,
    updated_at           TEXT NOT NULL,
    FOREIGN KEY (partner_id) REFERENCES partner_locations(id) ON DELETE RESTRICT,
    FOREIGN KEY (sync_log_id) REFERENCES sync_logs(id) ON DELETE SET NULL,
    FOREIGN KEY (payment_method_code) REFERENCES payment_methods(code) ON DELETE RESTRICT,
    CHECK ((note_type = 'entry' AND partner_id IS NULL) OR (note_type != 'entry' AND partner_id IS NOT NULL)),
    CHECK (source = 'manual' OR note_type = 'entry'),
    CHECK (
        (note_type != 'partner_wholesale_out' AND payment_status = 'not_applicable' AND payment_method_code IS NULL AND paid_at IS NULL)
        OR (note_type = 'partner_wholesale_out' AND payment_status = 'pending' AND payment_method_code IS NULL AND paid_at IS NULL)
        OR (note_type = 'partner_wholesale_out' AND payment_status = 'paid' AND payment_method_code IS NOT NULL AND paid_at IS NOT NULL)
    )
);

-- 16. Inventory Note Line Items (immutable snapshots per variant)
CREATE TABLE IF NOT EXISTS inventory_note_items (
    id                         TEXT PRIMARY KEY,
    note_id                    TEXT NOT NULL,
    variant_id                 TEXT NOT NULL,
    product_name_snapshot      TEXT NOT NULL,
    variant_label_snapshot     TEXT NOT NULL DEFAULT '',
    sku_snapshot               TEXT,
    quantity                   INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_cents_snapshot  INTEGER NOT NULL CHECK (unit_price_cents_snapshot >= 0),
    unit_cost_cents_snapshot   INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_cents_snapshot >= 0),
    UNIQUE (note_id, variant_id),
    FOREIGN KEY (note_id) REFERENCES inventory_notes(id) ON DELETE CASCADE,
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT
);

-- 17. Partner Consignment Settlements (liquidations independent of work_sessions / session_cuts)
CREATE TABLE IF NOT EXISTS partner_settlements (
    id                              TEXT PRIMARY KEY,
    folio                           TEXT NOT NULL UNIQUE,
    partner_id                      TEXT NOT NULL,
    payment_method_code             TEXT NOT NULL,
    applied_partner_commission_bps  INTEGER NOT NULL DEFAULT 0 CHECK (applied_partner_commission_bps BETWEEN 0 AND 10000),
    gross_sales_cents               INTEGER NOT NULL CHECK (gross_sales_cents >= 0),
    partner_commission_cents        INTEGER NOT NULL CHECK (partner_commission_cents >= 0),
    net_payout_cents                INTEGER NOT NULL CHECK (net_payout_cents >= 0),
    total_production_cost_cents     INTEGER NOT NULL CHECK (total_production_cost_cents >= 0),
    net_profit_cents                INTEGER NOT NULL,
    period_start_at                 TEXT,
    period_end_at                   TEXT,
    settled_at                      TEXT NOT NULL,
    notes                           TEXT,
    created_at                      TEXT NOT NULL,
    FOREIGN KEY (partner_id) REFERENCES partner_locations(id) ON DELETE RESTRICT,
    FOREIGN KEY (payment_method_code) REFERENCES payment_methods(code) ON DELETE RESTRICT
);

-- 18. Partner Consignment Settlement Line Items
CREATE TABLE IF NOT EXISTS partner_settlement_items (
    id                         TEXT PRIMARY KEY,
    settlement_id              TEXT NOT NULL,
    variant_id                 TEXT NOT NULL,
    product_name_snapshot      TEXT NOT NULL,
    variant_label_snapshot     TEXT NOT NULL DEFAULT '',
    quantity_sold              INTEGER NOT NULL CHECK (quantity_sold > 0),
    unit_price_cents_snapshot  INTEGER NOT NULL CHECK (unit_price_cents_snapshot >= 0),
    unit_cost_cents_snapshot   INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_cents_snapshot >= 0),
    UNIQUE (settlement_id, variant_id),
    FOREIGN KEY (settlement_id) REFERENCES partner_settlements(id) ON DELETE CASCADE,
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT
);

-- 19. Promotions Catalog (local POS offers & bundles; never exported to CSV P6.5-C)
CREATE TABLE IF NOT EXISTS promotions (
    id                  TEXT PRIMARY KEY,
    name                TEXT NOT NULL,
    description         TEXT,
    promo_type          TEXT NOT NULL CHECK (
        promo_type IN ('bundle_price', 'buy_x_get_y', 'percent_off', 'fixed_amount_off', 'combo')
    ),
    scope_type          TEXT NOT NULL CHECK (
        scope_type IN ('all', 'category', 'subcategory', 'product', 'variant', 'combo')
    ),
    min_qty             INTEGER CHECK (min_qty IS NULL OR min_qty > 0),
    buy_qty             INTEGER CHECK (buy_qty IS NULL OR buy_qty > 0),
    pay_qty             INTEGER CHECK (pay_qty IS NULL OR pay_qty > 0),
    bundle_price_cents  INTEGER CHECK (bundle_price_cents IS NULL OR bundle_price_cents >= 0),
    discount_bps        INTEGER CHECK (discount_bps IS NULL OR discount_bps BETWEEN 1 AND 10000),
    discount_cents      INTEGER CHECK (discount_cents IS NULL OR discount_cents > 0),
    min_subtotal_cents  INTEGER NOT NULL DEFAULT 0 CHECK (min_subtotal_cents >= 0),
    priority            INTEGER NOT NULL DEFAULT 100,
    is_stackable        INTEGER NOT NULL DEFAULT 0 CHECK (is_stackable IN (0, 1)),
    is_auto_apply       INTEGER NOT NULL DEFAULT 1 CHECK (is_auto_apply IN (0, 1)),
    starts_at           TEXT,
    ends_at             TEXT,
    is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at),
    CHECK (promo_type != 'bundle_price' OR (min_qty IS NOT NULL AND bundle_price_cents IS NOT NULL)),
    CHECK (promo_type != 'buy_x_get_y' OR (buy_qty IS NOT NULL AND pay_qty IS NOT NULL AND pay_qty < buy_qty)),
    CHECK (promo_type != 'percent_off' OR discount_bps IS NOT NULL),
    CHECK (promo_type != 'fixed_amount_off' OR discount_cents IS NOT NULL),
    CHECK (
        promo_type != 'combo' OR (
            scope_type = 'combo'
            AND (bundle_price_cents IS NOT NULL OR discount_cents IS NOT NULL OR discount_bps IS NOT NULL)
        )
    )
);

-- 20. Promotion Targets (3FN explicit FKs by scope without orphaned polymorphic references)
CREATE TABLE IF NOT EXISTS promotion_targets (
    id              TEXT PRIMARY KEY,
    promotion_id    TEXT NOT NULL,
    target_type     TEXT NOT NULL CHECK (target_type IN ('category', 'subcategory', 'product', 'variant')),
    category_id     TEXT,
    subcategory_id  TEXT,
    product_id      TEXT,
    variant_id      TEXT,
    required_qty    INTEGER NOT NULL DEFAULT 1 CHECK (required_qty > 0),
    FOREIGN KEY (promotion_id) REFERENCES promotions(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
    FOREIGN KEY (subcategory_id) REFERENCES subcategories(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE,
    CHECK (
        (target_type = 'category' AND category_id IS NOT NULL AND subcategory_id IS NULL AND product_id IS NULL AND variant_id IS NULL) OR
        (target_type = 'subcategory' AND subcategory_id IS NOT NULL AND category_id IS NULL AND product_id IS NULL AND variant_id IS NULL) OR
        (target_type = 'product' AND product_id IS NOT NULL AND category_id IS NULL AND subcategory_id IS NULL AND variant_id IS NULL) OR
        (target_type = 'variant' AND variant_id IS NOT NULL AND category_id IS NULL AND subcategory_id IS NULL AND product_id IS NULL)
    )
);

-- 21. Ticket Discounts & Applied Promotions (frozen snapshots on ticket confirmation)
CREATE TABLE IF NOT EXISTS ticket_discounts (
    id                    TEXT PRIMARY KEY,
    ticket_id             TEXT NOT NULL,
    ticket_item_id        TEXT,
    promotion_id          TEXT,
    source_type           TEXT NOT NULL CHECK (source_type IN ('auto_promo', 'manual_promo', 'house_discount', 'courtesy')),
    discount_kind         TEXT NOT NULL CHECK (discount_kind IN ('fixed_cents', 'percent_bps', 'bundle_price', 'buy_x_get_y', 'combo')),
    label_snapshot        TEXT NOT NULL,
    discount_bps          INTEGER CHECK (discount_bps IS NULL OR discount_bps BETWEEN 0 AND 10000),
    applied_amount_cents  INTEGER NOT NULL CHECK (applied_amount_cents >= 0),
    reason                TEXT,
    created_at            TEXT NOT NULL,
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    FOREIGN KEY (ticket_item_id) REFERENCES ticket_items(id) ON DELETE CASCADE,
    FOREIGN KEY (promotion_id) REFERENCES promotions(id) ON DELETE SET NULL
);

-- 22. Local App Settings (tables 1..22 + 3b/3c/8b = 25 3FN tables total)
CREATE TABLE IF NOT EXISTS app_settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES
    ('low_stock_threshold', '5', '1970-01-01T00:00:00.000Z'),
    ('session_retention_days', '60', '1970-01-01T00:00:00.000Z'),
    ('last_ticket_seq', '0', '1970-01-01T00:00:00.000Z'),
    ('last_inventory_note_seq', '0', '1970-01-01T00:00:00.000Z'),
    ('last_settlement_seq', '0', '1970-01-01T00:00:00.000Z'),
    ('demo_mode', 'false', '1970-01-01T00:00:00.000Z'),
    ('currency', 'MXN', '1970-01-01T00:00:00.000Z'),
    ('transfer_bank_name', '', '1970-01-01T00:00:00.000Z'),
    ('transfer_clabe', '', '1970-01-01T00:00:00.000Z'),
    ('transfer_beneficiary', '', '1970-01-01T00:00:00.000Z'),
    ('transfer_qr_local_path', '', '1970-01-01T00:00:00.000Z');

-- =============================================================================
-- Calculated Views (keep 3NF without redundant stored totals)
-- =============================================================================

-- Available stock per sellable variant accounting for concurrent active 'draft' tickets
CREATE VIEW IF NOT EXISTS v_variant_available_stock AS
SELECT
    pv.id AS variant_id,
    pv.product_id AS product_id,
    pv.stock AS physical_stock,
    COALESCE(SUM(CASE WHEN t.status = 'draft' THEN ti.quantity ELSE 0 END), 0) AS reserved_in_drafts,
    MAX(0, pv.stock - COALESCE(SUM(CASE WHEN t.status = 'draft' THEN ti.quantity ELSE 0 END), 0)) AS available_stock
FROM product_variants pv
LEFT JOIN ticket_items ti ON ti.variant_id = pv.id
LEFT JOIN tickets t ON t.id = ti.ticket_id
GROUP BY pv.id, pv.product_id, pv.stock;

-- Dynamic ticket financial summary (CTEs prevent Cartesian product between items, discounts & split payments)
CREATE VIEW IF NOT EXISTS v_ticket_totals AS
WITH item_totals AS (
    SELECT
        t.id AS ticket_id,
        COALESCE(SUM(
            (CASE WHEN t.status = 'draft' THEN COALESCE(pv.price_cents, ti.unit_price_cents_snapshot)
                  ELSE ti.unit_price_cents_snapshot END) * ti.quantity
        ), 0) AS subtotal_cents,
        COALESCE(SUM(
            (CASE WHEN t.status = 'draft' THEN COALESCE(pv.cost_cents, ti.unit_cost_cents_snapshot)
                  ELSE ti.unit_cost_cents_snapshot END) * ti.quantity
        ), 0) AS production_cost_cents
    FROM tickets t
    LEFT JOIN ticket_items ti ON ti.ticket_id = t.id
    LEFT JOIN product_variants pv ON pv.id = ti.variant_id
    GROUP BY t.id
),
discount_totals AS (
    SELECT
        td.ticket_id,
        COALESCE(SUM(td.applied_amount_cents), 0) AS discount_cents
    FROM ticket_discounts td
    GROUP BY td.ticket_id
),
payment_base AS (
    SELECT
        tp.ticket_id,
        tp.payment_method_code,
        tp.amount_cents,
        tp.applied_commission_tax_bps,
        CASE
            WHEN tp.amount_cents <= 0 THEN 0
            ELSE CAST(ROUND(tp.amount_cents * tp.applied_commission_bps / 10000.0) AS INTEGER)
                 + tp.applied_fixed_fee_cents
        END AS base_commission_cents
    FROM ticket_payments tp
),
payment_totals AS (
    SELECT
        pb.ticket_id,
        COUNT(*) AS payment_legs_count,
        CASE
            WHEN COUNT(*) = 0 THEN NULL
            WHEN COUNT(*) = 1 THEN MAX(pb.payment_method_code)
            ELSE 'mixed'
        END AS payment_summary_code,
        COALESCE(SUM(pb.amount_cents), 0) AS paid_cents,
        COALESCE(SUM(
            CASE
                WHEN pb.amount_cents <= 0 THEN 0
                ELSE pb.base_commission_cents
                     + CAST(ROUND(pb.base_commission_cents * pb.applied_commission_tax_bps / 10000.0) AS INTEGER)
            END
        ), 0) AS commission_cents
    FROM payment_base pb
    GROUP BY pb.ticket_id
)
SELECT
    t.id AS ticket_id,
    t.session_id,
    t.status,
    pt.payment_summary_code AS payment_method_code,
    COALESCE(pt.payment_legs_count, 0) AS payment_legs_count,
    COALESCE(it.subtotal_cents, 0) AS subtotal_cents,
    COALESCE(dt.discount_cents, 0) AS discount_cents,
    MAX(0, COALESCE(it.subtotal_cents, 0) - COALESCE(dt.discount_cents, 0)) AS gross_total_cents,
    COALESCE(pt.paid_cents, 0) AS paid_cents,
    COALESCE(pt.commission_cents, 0) AS commission_cents,
    COALESCE(it.production_cost_cents, 0) AS production_cost_cents
FROM tickets t
LEFT JOIN item_totals it ON it.ticket_id = t.id
LEFT JOIN discount_totals dt ON dt.ticket_id = t.id
LEFT JOIN payment_totals pt ON pt.ticket_id = t.id;

-- Live consignment stock per partner location and sellable variant
CREATE VIEW IF NOT EXISTS v_partner_consignment_stock AS
WITH dispatched AS (
    SELECT
        inotes.partner_id,
        ini.variant_id,
        SUM(CASE WHEN inotes.note_type = 'partner_consignment_out' THEN ini.quantity ELSE 0 END) AS total_dispatched,
        SUM(CASE WHEN inotes.note_type = 'partner_consignment_return' THEN ini.quantity ELSE 0 END) AS total_returned
    FROM inventory_notes inotes
    JOIN inventory_note_items ini ON ini.note_id = inotes.id
    WHERE inotes.partner_id IS NOT NULL
      AND inotes.note_type IN ('partner_consignment_out', 'partner_consignment_return')
    GROUP BY inotes.partner_id, ini.variant_id
),
settled AS (
    SELECT
        ps.partner_id,
        psi.variant_id,
        SUM(psi.quantity_sold) AS total_settled
    FROM partner_settlements ps
    JOIN partner_settlement_items psi ON psi.settlement_id = ps.id
    GROUP BY ps.partner_id, psi.variant_id
)
SELECT
    d.partner_id,
    d.variant_id,
    d.total_dispatched,
    d.total_returned,
    COALESCE(s.total_settled, 0) AS total_settled,
    MAX(0, d.total_dispatched - d.total_returned - COALESCE(s.total_settled, 0)) AS current_consignment_stock
FROM dispatched d
LEFT JOIN settled s ON s.partner_id = d.partner_id AND s.variant_id = d.variant_id;

-- Indexes for fast offline catalog & session queries
CREATE INDEX IF NOT EXISTS idx_subcategories_category ON subcategories(category_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id, is_active);
CREATE INDEX IF NOT EXISTS idx_products_scope ON products(product_scope, is_active);
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id, is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_variants_stock ON product_variants(stock);
CREATE INDEX IF NOT EXISTS idx_variants_sku ON product_variants(sku);
CREATE INDEX IF NOT EXISTS idx_variant_attrs_name_val ON variant_attributes(attr_name, attr_value);
CREATE INDEX IF NOT EXISTS idx_keywords_keyword ON product_keywords(keyword);
CREATE INDEX IF NOT EXISTS idx_tickets_session_status ON tickets(session_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_items_ticket ON ticket_items(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_items_variant ON ticket_items(variant_id);
CREATE INDEX IF NOT EXISTS idx_ticket_payments_ticket ON ticket_payments(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_payments_method ON ticket_payments(payment_method_code);
CREATE INDEX IF NOT EXISTS idx_movements_variant_created ON inventory_movements(variant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_status_closed ON work_sessions(status, closed_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_notes_type_created ON inventory_notes(note_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_notes_partner_created ON inventory_notes(partner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_note_items_note ON inventory_note_items(note_id);
CREATE INDEX IF NOT EXISTS idx_inventory_note_items_variant ON inventory_note_items(variant_id);
CREATE INDEX IF NOT EXISTS idx_partner_settlements_partner_settled ON partner_settlements(partner_id, settled_at DESC);
CREATE INDEX IF NOT EXISTS idx_partner_settlement_items_settlement ON partner_settlement_items(settlement_id);
CREATE INDEX IF NOT EXISTS idx_partner_settlement_items_variant ON partner_settlement_items(variant_id);
CREATE INDEX IF NOT EXISTS idx_promotions_active_priority ON promotions(is_active, is_auto_apply, priority);
CREATE INDEX IF NOT EXISTS idx_promotion_targets_promo ON promotion_targets(promotion_id, target_type);
CREATE INDEX IF NOT EXISTS idx_ticket_discounts_ticket ON ticket_discounts(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_discounts_item ON ticket_discounts(ticket_item_id);

PRAGMA user_version = 1;
