-- The delivery clock pauses while a draft waits for the customer's answer (Mon–Fri working days, as lib/admin-work.ts counts them).
-- proof_sent_at: when the current draft went to the customer (NULL when nobody is waiting on them).
-- proof_wait_days: working days already spent waiting on the customer in earlier rounds.
ALTER TABLE payments ADD COLUMN proof_sent_at INTEGER;
ALTER TABLE payments ADD COLUMN proof_wait_days INTEGER NOT NULL DEFAULT 0;
