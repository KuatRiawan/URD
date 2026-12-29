-- 061_allow_blank_serial_number_objects.sql
-- Izinkan beberapa unit milik klien yang sama memiliki nomor seri kosong / '-'
-- (belum ada nameplate saat Booking) tanpa placeholder SN-PO buatan,
-- sambil tetap menjaga keunikan untuk nomor seri asli per klien.

ALTER TABLE test_objects
  ALTER COLUMN serial_number DROP NOT NULL,
  ALTER COLUMN serial_number SET DEFAULT '-';

DROP INDEX IF EXISTS test_objects_client_serial_uq;
CREATE UNIQUE INDEX test_objects_client_serial_uq
  ON test_objects(client_id, lower(btrim(serial_number)))
  WHERE serial_number IS NOT NULL AND btrim(serial_number) NOT IN ('', '-');
