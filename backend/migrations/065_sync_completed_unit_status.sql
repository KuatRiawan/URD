-- Sinkronkan order_objects.unit_status menjadi SELESAI untuk unit yang dokumennya sudah final
-- dan Suket/LHPP sudah didistribusikan ke klien.
UPDATE order_objects oo
SET unit_status = 'SELESAI',
    updated_at = now()
WHERE oo.unit_status IN ('SIAP_DISTRIBUSI', 'SEBAGIAN_DOKUMEN_DIKIRIM', 'LHPP_TERBIT', 'BAP_FINAL')
  AND EXISTS (
    SELECT 1 FROM bap_documents b
    WHERE b.order_id = oo.order_id AND b.object_id = oo.object_id AND b.status = 'FINAL'
  )
  AND EXISTS (
    SELECT 1
    FROM inspections i
    JOIN lhpp_documents l ON l.inspection_id = i.id
    LEFT JOIN suket_documents s ON s.lhpp_id = l.id AND s.object_id = oo.object_id
    WHERE i.order_id = oo.order_id
      AND i.object_id = oo.object_id
      AND (
        l.status = 'SELESAI_DISTRIBUSI'
        OR (s.status = 'TERBIT' AND s.distribution_status IN ('DIKIRIM', 'DITERIMA_KLIEN'))
      )
  );
