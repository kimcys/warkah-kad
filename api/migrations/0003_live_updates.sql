-- Live card updates: a published card records which engine built it, so cards built by an older engine can be rebuilt (see /api/admin/live).
-- `settings` holds the engine version the build server last reported ('engine'): the version a rebuilt card should end up on.
CREATE TABLE settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  INTEGER NOT NULL
);
ALTER TABLE cards ADD COLUMN live_engine TEXT;                         -- the engine version the live files were built with
ALTER TABLE card_jobs ADD COLUMN refresh INTEGER NOT NULL DEFAULT 0;   -- 1: a rebuild of a live card as it already is (nothing the customer sees or waits for)
