-- Reka Khas: a customer asks the Warkah team to design a theme for them. The team talks to them (WhatsApp), and an admin tracks where each request is.
-- When a request is accepted, the admin sets the linked card's tier to Reka Khas in the admin screen, as for any other package.
CREATE TABLE custom_requests (
  id             TEXT PRIMARY KEY,
  owner_user_id  TEXT NOT NULL REFERENCES users(id),
  card_id        TEXT REFERENCES cards(id) ON DELETE SET NULL,       -- the draft the design is for, if they started one
  name           TEXT NOT NULL,
  phone          TEXT NOT NULL,                                      -- digits, for WhatsApp
  brief          TEXT NOT NULL,                                      -- what they imagine
  links          TEXT,                                               -- pictures or pages they like
  wedding_date   TEXT,
  status         TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'talking', 'accepted', 'declined', 'done')),
  admin_note     TEXT,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);
CREATE INDEX custom_requests_owner ON custom_requests(owner_user_id, created_at);
CREATE INDEX custom_requests_status ON custom_requests(status, created_at);
