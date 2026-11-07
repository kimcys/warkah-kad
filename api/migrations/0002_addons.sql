-- Add-ons a card has bought on top of its tier (Gifts list, DuitNow QR): a JSON array of keys, set by an admin until payment is online.
ALTER TABLE cards ADD COLUMN addons TEXT NOT NULL DEFAULT '[]';
