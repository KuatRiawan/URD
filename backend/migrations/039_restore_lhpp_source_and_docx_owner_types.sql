-- 039_restore_lhpp_source_and_docx_owner_types.sql
-- Migrasi 034 sempat menghapus LHPP_DOCX dan LHPP_SOURCE saat menambahkan USER_SIGNATURE.
-- Pulihkan keduanya agar unggah dokumen LHPP hasil penyuntingan Word (LHPP_SOURCE)
-- dan penyimpanan LHPP DOCX final (LHPP_DOCX) berjalan normal.

ALTER TABLE file_attachments DROP CONSTRAINT IF EXISTS file_attachments_owner_type_check;
ALTER TABLE file_attachments ADD CONSTRAINT file_attachments_owner_type_check
  CHECK (owner_type IN (
    'OBJECT', 'INSPECTION_FINDING', 'INSPECTION_SIGNATURE', 'BAP_SIGNATURE', 'BAP_PDF',
    'LHPP_PDF', 'LHPP_DOCX', 'LHPP_PHOTO', 'LHPP_SOURCE', 'SUKET', 'PO_ATTACHMENT',
    'DISTRIBUTION_PROOF', 'OPERATIONAL_ISSUE', 'USER_AVATAR', 'USER_SIGNATURE'
  ));
