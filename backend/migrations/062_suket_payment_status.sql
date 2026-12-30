-- 062: Status pembayaran Suket untuk gerbang pengiriman klien (Sudah Dibayar / Belum Bayar)
ALTER TABLE suket_documents
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'BELUM_BAYAR',
  ADD COLUMN IF NOT EXISTS payment_date date,
  ADD COLUMN IF NOT EXISTS payment_notes text;

ALTER TABLE suket_documents DROP CONSTRAINT IF EXISTS suket_documents_payment_status_check;
ALTER TABLE suket_documents
  ADD CONSTRAINT suket_documents_payment_status_check
  CHECK (payment_status = ANY (ARRAY['BELUM_BAYAR', 'SUDAH_DIBAYAR']::text[]));

UPDATE suket_documents
SET payment_status = 'SUDAH_DIBAYAR'
WHERE distribution_status IN ('DIKIRIM', 'DITERIMA_KLIEN')
  AND payment_status = 'BELUM_BAYAR';

CREATE INDEX IF NOT EXISTS idx_suket_payment_dist
  ON suket_documents(status, payment_status, distribution_status);
