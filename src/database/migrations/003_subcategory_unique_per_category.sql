-- =============================================================================
-- Migration 003: Scope `subcategories.slug` uniqueness per parent category
-- (`UNIQUE (category_id, slug)`) instead of global UNIQUE, matching Sanity CMS
-- where distinct categories can share subcategory names/slugs (e.g. "Locales"
-- in both "Llaveros" and "Stickers").
-- SQLite validates existing triggers during table rename, so the 3 triggers
-- referencing `subcategories` are dropped before the rebuild and recreated after.
-- Foreign keys are disabled/checked by migrationRunner during table rebuild.
-- =============================================================================

DROP TRIGGER IF EXISTS trg_validate_product_subcategory_parent;
DROP TRIGGER IF EXISTS trg_validate_product_subcategory_parent_upd;
DROP TRIGGER IF EXISTS trg_cleanup_subcategories_on_category_change;

CREATE TABLE subcategories_new (
    id           TEXT PRIMARY KEY,
    sanity_id    TEXT UNIQUE,
    category_id  TEXT NOT NULL,
    name         TEXT NOT NULL CHECK (length(trim(name)) >= 1),
    slug         TEXT NOT NULL,
    sort_order   INTEGER NOT NULL DEFAULT 0,
    updated_at   TEXT NOT NULL,
    UNIQUE (category_id, slug),
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
);

INSERT INTO subcategories_new (
    id, sanity_id, category_id, name, slug, sort_order, updated_at
)
SELECT
    id, sanity_id, category_id, name, slug, sort_order, updated_at
FROM subcategories;

DROP TABLE subcategories;

ALTER TABLE subcategories_new RENAME TO subcategories;

CREATE INDEX IF NOT EXISTS idx_subcategories_category
ON subcategories(category_id, sort_order);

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
