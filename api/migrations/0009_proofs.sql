-- A printed order and its included PDF share one proof and one amendment allowance.
ALTER TABLE payments ADD COLUMN proof_json TEXT;
ALTER TABLE payments ADD COLUMN proof_state TEXT NOT NULL DEFAULT 'preparing'
  CHECK (proof_state IN ('preparing','sent','approved'));
ALTER TABLE payments ADD COLUMN amendments INTEGER NOT NULL DEFAULT 0 CHECK (amendments BETWEEN 0 AND 3);
ALTER TABLE payments ADD COLUMN test_mode INTEGER NOT NULL DEFAULT 0;
UPDATE payments SET test_mode = 1 WHERE provider = 'fake';
UPDATE payments SET proof_state = 'approved' WHERE delivered_at IS NOT NULL AND kind IN ('pdf','print');
