-- 038_inspection_general_data_and_field_workflow.sql
-- Menyimpan penyesuaian Data Umum (BAB I LHPP) pada level inspeksi agar
-- perubahan di form Inspector tidak menimpa data master alat / PO asli,
-- serta mencatat urutan foto dokumentasi BAB VIII dan waktu penyelesaian lapangan.

ALTER TABLE inspections
  ADD COLUMN IF NOT EXISTS general_data jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE inspections
  ADD COLUMN IF NOT EXISTS field_completed_at timestamptz;

ALTER TABLE file_attachments
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS file_attachments_owner_order_idx
  ON file_attachments(owner_type, owner_id, display_order, created_at);
