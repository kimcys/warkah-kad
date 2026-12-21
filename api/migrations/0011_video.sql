-- The motion video ("Video gerak"): a fourth product. A 30 s invitation film of the card's design with the couple's details,
-- paid through CHIP, prepared by staff and sent as a draft through WhatsApp (up to 3 rounds of amendments, like the PDF),
-- then uploaded as an MP4 the customer downloads.
--   cards.product    'video': the card is for the video only (same short form as the PDF: names and the event)
--   payments.kind    'video': the order; size is empty, file_key is the finished MP4

-- cards: the old column's CHECK cannot be widened in place, and rebuilding cards would cascade-delete its RSVPs, wishes and gifts.
-- So the old column is renamed and left unused (it keeps its default), and a new product column takes its values.
ALTER TABLE cards RENAME COLUMN product TO product_v1;
ALTER TABLE cards ADD COLUMN product TEXT NOT NULL DEFAULT 'digital' CHECK (product IN ('digital', 'pdf', 'print', 'video'));
UPDATE cards SET product = product_v1;

-- payments: nothing references it, so it is rebuilt with the wider CHECK.
CREATE TABLE payments_new (
  id            TEXT PRIMARY KEY,
  card_id       TEXT NOT NULL REFERENCES cards(id),
  user_id       TEXT NOT NULL REFERENCES users(id),
  kind          TEXT NOT NULL CHECK (kind IN ('card', 'pdf', 'print', 'video')),
  tier          TEXT CHECK (tier IN ('basic', 'full')),          -- kind 'card': the package bought
  size          TEXT CHECK (size IN ('A5', 'A6')),               -- kind 'pdf' and 'print': the paper size
  quantity      INTEGER,                                         -- kind 'print': how many cards
  delivery_json TEXT,                                            -- kind 'print': { name, phone, address, postcode, city, state }
  tracking      TEXT,                                            -- kind 'print': the courier's tracking number, once posted
  amount_sen    INTEGER NOT NULL CHECK (amount_sen > 0),
  currency      TEXT NOT NULL DEFAULT 'MYR',
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled')),
  provider      TEXT NOT NULL DEFAULT 'chip' CHECK (provider IN ('chip', 'fake')),
  provider_id   TEXT UNIQUE,                                     -- CHIP's purchase id
  checkout_url  TEXT,
  fake_result   TEXT,                                            -- local development only (PAYMENT_MODE=fake)
  created_at    INTEGER NOT NULL,
  paid_at       INTEGER,
  file_key      TEXT,                                            -- kind 'pdf' (and 'print', a copy): the finished PDF; kind 'video': the MP4
  delivered_at  INTEGER,
  proof_json    TEXT,
  proof_state   TEXT NOT NULL DEFAULT 'preparing' CHECK (proof_state IN ('preparing', 'sent', 'approved')),
  amendments    INTEGER NOT NULL DEFAULT 0 CHECK (amendments BETWEEN 0 AND 3),
  test_mode     INTEGER NOT NULL DEFAULT 0
);
INSERT INTO payments_new (id, card_id, user_id, kind, tier, size, quantity, delivery_json, tracking, amount_sen, currency, status, provider, provider_id,
  checkout_url, fake_result, created_at, paid_at, file_key, delivered_at, proof_json, proof_state, amendments, test_mode)
SELECT id, card_id, user_id, kind, tier, size, quantity, delivery_json, tracking, amount_sen, currency, status, provider, provider_id,
  checkout_url, fake_result, created_at, paid_at, file_key, delivered_at, proof_json, proof_state, amendments, test_mode FROM payments;
DROP TABLE payments;
ALTER TABLE payments_new RENAME TO payments;
CREATE INDEX payments_card ON payments(card_id, created_at);
CREATE INDEX payments_open_pdf ON payments(kind, status, delivered_at);
