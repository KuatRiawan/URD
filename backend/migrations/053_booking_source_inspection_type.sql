ALTER TABLE orders
  DROP CONSTRAINT IF EXISTS orders_booking_document_type_check;

ALTER TABLE orders
  ADD CONSTRAINT orders_booking_document_type_check
  CHECK (booking_document_type IN ('PO', 'SPK', 'PO_SP', 'NON_PO'));

ALTER TABLE orders
  DROP CONSTRAINT IF EXISTS orders_service_type_check;

ALTER TABLE orders
  ADD CONSTRAINT orders_service_type_check
  CHECK (
    service_type IN (
      'PEMERIKSAAN_PERTAMA',
      'PEMERIKSAAN_BERKALA',
      'PEMERIKSAAN_KHUSUS',
      'PERPANJANGAN',
      'PEMERIKSAAN_ULANG'
    )
  );
