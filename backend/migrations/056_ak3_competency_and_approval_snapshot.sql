-- 056_ak3_competency_and_approval_snapshot.sql
-- Additive, backward-compatible schema support for:
-- 1) AK3 competency active status & scope on inspector_competencies
-- 2) Immutable AK3 approval metadata snapshot on lhpp_documents

ALTER TABLE inspector_competencies
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS scope text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_inspector_comp_active_cat
  ON inspector_competencies(inspector_id, category_id, is_active, valid_until);

ALTER TABLE lhpp_documents
  ADD COLUMN IF NOT EXISTS ak3_approver_name text,
  ADD COLUMN IF NOT EXISTS ak3_approver_role text,
  ADD COLUMN IF NOT EXISTS ak3_competency_id uuid REFERENCES inspector_competencies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ak3_competency_category_id smallint REFERENCES object_categories(id),
  ADD COLUMN IF NOT EXISTS ak3_competency_category_code text,
  ADD COLUMN IF NOT EXISTS ak3_certificate_no text,
  ADD COLUMN IF NOT EXISTS ak3_approved_version integer;
