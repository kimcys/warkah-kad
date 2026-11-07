-- What guests send from a published card (store mode "cloudflare"): RSVPs, wishes (Ucapan Tetamu) and gift claims. They belong to the card, are written by anyone
-- who opens the card (/api/g/<slug>/..., no account, rate limited) and are read only by the card's owner in their account.
CREATE TABLE rsvps (
  id          TEXT PRIMARY KEY,
  card_id     TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  attendance  TEXT NOT NULL CHECK (attendance IN ('Hadir', 'Tidak Hadir')),
  guests      INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX rsvps_card ON rsvps(card_id, created_at);

CREATE TABLE wishes (
  id          TEXT PRIMARY KEY,
  card_id     TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  message     TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX wishes_card ON wishes(card_id, created_at);

CREATE TABLE gift_claims (
  id          TEXT PRIMARY KEY,
  card_id     TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  gift_id     TEXT NOT NULL,                                     -- g1, g2 ... as in the card's gift list
  name        TEXT NOT NULL,
  shared      INTEGER NOT NULL DEFAULT 0,                        -- 1: a group gift (price above the limit), several guests may claim it
  created_at  INTEGER NOT NULL
);
CREATE INDEX gift_claims_card ON gift_claims(card_id, gift_id);
CREATE UNIQUE INDEX gift_claims_single ON gift_claims(card_id, gift_id) WHERE shared = 0;   -- a single gift can be claimed once, even by two guests at the same moment
