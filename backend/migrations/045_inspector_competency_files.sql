-- 045_inspector_competency_files.sql
-- Menambahkan dukungan unggah berkas SKP dan Sertifikat/Lisensi Ahli K3 pada tabel inspector_competencies.

ALTER TABLE file_attachments DROP CONSTRAINT IF EXISTS file_attachments_owner_type_check;
ALTER TABLE file_attachments ADD CONSTRAINT file_attachments_owner_type_check
  CHECK (owner_type IN (
    'OBJECT', 'INSPECTION_FINDING', 'INSPECTION_SIGNATURE', 'BAP_SIGNATURE', 'BAP_PDF',
    'LHPP_PDF', 'LHPP_DOCX', 'LHPP_PHOTO', 'LHPP_SOURCE', 'LHPP_TEMPLATE_DOCX',
    'SUKET', 'PO_ATTACHMENT', 'DISTRIBUTION_PROOF', 'OPERATIONAL_ISSUE',
    'USER_AVATAR', 'USER_SIGNATURE', 'INSPECTOR_SKP', 'INSPECTOR_AK3_LICENSE'
  ));

ALTER TABLE inspector_competencies
  ADD COLUMN IF NOT EXISTS skp_file_id uuid REFERENCES file_attachments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS license_file_id uuid REFERENCES file_attachments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_inspector_comp_skp_file ON inspector_competencies(skp_file_id);
CREATE INDEX IF NOT EXISTS idx_inspector_comp_license_file ON inspector_competencies(license_file_id);
