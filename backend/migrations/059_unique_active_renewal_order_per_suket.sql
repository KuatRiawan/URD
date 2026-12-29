-- Prevent duplicate active renewal orders for the same Suket from concurrent requests.
CREATE UNIQUE INDEX IF NOT EXISTS orders_active_renewal_suket_uq
  ON orders (renewal_of_suket)
  WHERE renewal_of_suket IS NOT NULL AND status NOT IN ('DIBATALKAN', 'SELESAI');
