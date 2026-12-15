ALTER TABLE sessions ADD COLUMN public_id TEXT;
UPDATE sessions SET public_id = lower(hex(randomblob(16)));
CREATE UNIQUE INDEX sessions_public_id ON sessions(public_id);
ALTER TABLE sessions ADD COLUMN mfa_at INTEGER;
ALTER TABLE sessions ADD COLUMN last_seen INTEGER;
ALTER TABLE users ADD COLUMN last_totp_step INTEGER;
CREATE TABLE security_events (
  id INTEGER PRIMARY KEY, occurred_at INTEGER NOT NULL, actor_id TEXT,
  action TEXT NOT NULL, resource_id TEXT, status INTEGER NOT NULL
);
CREATE INDEX security_time ON security_events(occurred_at);
CREATE INDEX security_actor ON security_events(actor_id, occurred_at);
ALTER TABLE rsvps ADD COLUMN key_id TEXT;
ALTER TABLE gift_claims ADD COLUMN key_id TEXT;
ALTER TABLE rsvps ADD COLUMN notice_version TEXT;
ALTER TABLE gift_claims ADD COLUMN notice_version TEXT;
ALTER TABLE wishes ADD COLUMN notice_version TEXT;
