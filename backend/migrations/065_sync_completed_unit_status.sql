-- Setiap aktivitas aktif harus memiliki LHPP terbit yang sudah didistribusikan.
WITH published AS (
  SELECT i.order_id, i.object_id, i.activity_id,
         (l.status = 'SELESAI_DISTRIBUSI' OR EXISTS (
           SELECT 1 FROM suket_documents s
           WHERE s.lhpp_id=l.id AND s.object_id=i.object_id AND s.status='TERBIT'
             AND s.distribution_status IN ('DIKIRIM','DITERIMA_KLIEN')
         )) AS delivered
  FROM inspections i JOIN lhpp_documents l ON l.inspection_id=i.id
  LEFT JOIN inspection_activities a ON a.id=i.activity_id
  WHERE (i.activity_id IS NULL OR a.status <> 'DIBATALKAN')
    AND l.status IN ('FINAL','TERBIT','MENUNGGU_DISTRIBUSI_ADMIN','DISTRIBUSI_PROSES','SELESAI_DISTRIBUSI')
)
UPDATE order_objects oo SET unit_status='SELESAI', updated_at=now()
FROM orders o
WHERE o.id=oo.order_id AND o.status <> 'DIBATALKAN'
  AND oo.unit_status IN ('SIAP_DISTRIBUSI','SEBAGIAN_DOKUMEN_DIKIRIM','LHPP_TERBIT','BAP_FINAL')
  AND EXISTS (SELECT 1 FROM bap_documents b
              WHERE b.order_id=oo.order_id AND b.object_id=oo.object_id AND b.status='FINAL')
  AND (SELECT bool_and(p.delivered) FROM published p
       WHERE p.order_id=oo.order_id AND p.object_id=oo.object_id)
  AND NOT EXISTS (
    SELECT 1 FROM inspection_activities a
    WHERE a.order_object_id=oo.id AND a.status <> 'DIBATALKAN'
      AND NOT EXISTS (SELECT 1 FROM published p
                      WHERE p.activity_id=a.id AND p.order_id=oo.order_id AND p.object_id=oo.object_id)
  );
