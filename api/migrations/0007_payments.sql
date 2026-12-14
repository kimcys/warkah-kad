-- Online payment through CHIP (chip-in.asia). One row per checkout a customer starts:
--   kind 'card'  the website card's package (Asas / Premium, or the difference when moving up from Asas); paid -> the card's tier is set and it may be published
--   kind 'pdf'   the print-ready PDF of the card (A5 or A6); paid -> staff prepare the file and upload it (file_key), the customer downloads it
--   kind 'print' printed cards (A5 or A6, a quantity from the price list) posted to the customer; paid -> staff print and post (tracking, delivered_at)
-- A row turns 'paid' only after the Worker has read the purchase back from CHIP's API (never on the word of a redirect or a callback body).
CREATE TABLE payments (
  id            TEXT PRIMARY KEY,
  card_id       TEXT NOT NULL REFERENCES cards(id),
  user_id       TEXT NOT NULL REFERENCES users(id),
  kind          TEXT NOT NULL CHECK (kind IN ('card', 'pdf', 'print')),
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
  fake_result   TEXT,                                            -- local development only (PAYMENT_MODE=fake): what the pretend payment page chose
  created_at    INTEGER NOT NULL,
  paid_at       INTEGER,
  file_key      TEXT,                                            -- kind 'pdf' (and 'print', a copy): the R2 key of the finished PDF
  delivered_at  INTEGER
);
CREATE INDEX payments_card ON payments(card_id, created_at);
CREATE INDEX payments_open_pdf ON payments(kind, status, delivered_at);
