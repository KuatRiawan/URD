ALTER TABLE users ADD COLUMN archived_at timestamptz;

ALTER TABLE users ADD CONSTRAINT users_archived_inactive
  CHECK (archived_at IS NULL OR NOT is_active);
