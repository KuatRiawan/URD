-- Pertahankan histori kirim, sembunyikan antrean yang belum siap atau sudah tidak wajib.
CREATE VIEW tracked_distributions AS
SELECT d.* FROM document_distributions d
WHERE d.status IN ('DIKIRIM','DITERIMA')
   OR (d.document_type='BAP' AND EXISTS (
     SELECT 1 FROM bap_documents b WHERE b.id=d.document_id AND b.status='FINAL'))
   OR (d.document_type='LHPP' AND EXISTS (
     SELECT 1 FROM lhpp_documents l WHERE l.id=d.document_id
       AND l.status IN ('FINAL','TERBIT','MENUNGGU_DISTRIBUSI_ADMIN','DISTRIBUSI_PROSES','SELESAI_DISTRIBUSI')
       AND CASE d.target_destination WHEN 'KLIEN' THEN l.requires_client_distribution
         WHEN 'DISNAKER' THEN l.requires_dinas_distribution ELSE true END));
