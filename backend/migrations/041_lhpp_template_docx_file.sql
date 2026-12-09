-- 041_lhpp_template_docx_file.sql
-- Mendukung unggah file template Word (.docx) kustom per jenis alat pada versi template LHPP.

ALTER TABLE file_attachments DROP CONSTRAINT IF EXISTS file_attachments_owner_type_check;
ALTER TABLE file_attachments ADD CONSTRAINT file_attachments_owner_type_check
  CHECK (owner_type IN (
    'OBJECT', 'INSPECTION_FINDING', 'INSPECTION_SIGNATURE', 'BAP_SIGNATURE', 'BAP_PDF',
    'LHPP_PDF', 'LHPP_DOCX', 'LHPP_PHOTO', 'LHPP_SOURCE', 'LHPP_TEMPLATE_DOCX',
    'SUKET', 'PO_ATTACHMENT', 'DISTRIBUTION_PROOF', 'OPERATIONAL_ISSUE',
    'USER_AVATAR', 'USER_SIGNATURE'
  ));

ALTER TABLE lhpp_template_versions
  ADD COLUMN IF NOT EXISTS docx_template_file_id uuid REFERENCES file_attachments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS detected_placeholders jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_lhpp_tpl_ver_docx_file ON lhpp_template_versions(docx_template_file_id);
