-- Preserve the intended recipient as recorded at acknowledgement, even if the queue changes.
-- Historical entries without a snapshot intentionally remain NULL.
ALTER TABLE lhpp_distribution_history ADD COLUMN IF NOT EXISTS recipient_name text;
