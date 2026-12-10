ALTER TABLE assignments ALTER COLUMN status SET DEFAULT 'DITERIMA';

UPDATE assignments
SET status = 'DITERIMA',
    responded_at = COALESCE(responded_at, created_at, now())
WHERE status = 'MENUNGGU';
