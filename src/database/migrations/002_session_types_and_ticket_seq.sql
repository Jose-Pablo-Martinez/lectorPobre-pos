-- =============================================================================
-- Migration 002: Extended work_sessions types (Tsunami, FILEY) and per-session
-- ticket numbering (`tickets.session_number` + `current_session_ticket_seq`).
-- Foreign keys are disabled/checked by migrationRunner during table rebuild.
-- =============================================================================

-- 1. Rebuild work_sessions with updated session_type CHECK constraint
CREATE TABLE work_sessions_new (
    id                        TEXT PRIMARY KEY,
    name                      TEXT NOT NULL CHECK (length(trim(name)) >= 2),
    session_type              TEXT NOT NULL DEFAULT 'bazar' CHECK (session_type IN ('bazar', 'lucha_libre', 'tsunami', 'filey', 'workshop', 'other')),
    location                  TEXT,
    opening_cash_float_cents  INTEGER NOT NULL DEFAULT 0 CHECK (opening_cash_float_cents >= 0),
    status                    TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')), -- NOSONAR: SQLite DDL no soporta constantes declarativas (plsql:S1192)
    started_at                TEXT NOT NULL,
    closed_at                 TEXT,
    retention_expires_at      TEXT,
    notes                     TEXT
);

INSERT INTO work_sessions_new (
    id, name, session_type, location, opening_cash_float_cents,
    status, started_at, closed_at, retention_expires_at, notes
)
SELECT
    id, name, session_type, location, opening_cash_float_cents,
    status, started_at, closed_at, retention_expires_at, notes
FROM work_sessions;

DROP TABLE work_sessions;

ALTER TABLE work_sessions_new RENAME TO work_sessions;

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_work_session
ON work_sessions(status) WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_sessions_status_closed
ON work_sessions(status, closed_at DESC);

-- 2. Add per-session consecutive ticket number (display-only; global folio stays UNIQUE)
ALTER TABLE tickets
ADD COLUMN session_number INTEGER NOT NULL DEFAULT 0 CHECK (session_number >= 0);

-- 3. Seed and synchronize active session ticket sequence counter
INSERT OR IGNORE INTO app_settings (key, value, updated_at)
VALUES ('current_session_ticket_seq', '0', '1970-01-01T00:00:00.000Z');

UPDATE app_settings
SET value = CAST(
    COALESCE(
        (
            SELECT COUNT(*)
            FROM tickets t
            JOIN work_sessions ws ON ws.id = t.session_id
            WHERE ws.status = 'active'
        ),
        0
    ) AS TEXT
)
WHERE key = 'current_session_ticket_seq';
