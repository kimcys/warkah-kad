-- Every card is removed automatically 60 days after its event (lib/cleanup.ts): the live card, its files, its guests' replies and its details.
-- The owner is told by email about 7 days before; this is when that email went, so it goes once (NULL: not sent yet).
ALTER TABLE cards ADD COLUMN removal_notice_at INTEGER;
