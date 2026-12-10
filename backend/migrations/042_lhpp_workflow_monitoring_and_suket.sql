-- Migration 042: LHPP 5-Stage Approval & Distribution Workflow, SLA Tracking, & Certificate Monitoring
-- Backward-compatible: preserves all legacy LHPP statuses/columns and enhances suket_documents cleanly.

-- 1. Expand lhpp_documents.status check constraint
ALTER TABLE lhpp_documents DROP CONSTRAINT IF EXISTS lhpp_documents_status_check;
ALTER TABLE lhpp_documents
  ADD CONSTRAINT lhpp_documents_status_check
  CHECK (
    status = ANY (
      ARRAY[
        'DRAF',
        'MENUNGGU_REVIEW_ADMIN',
        'REVISI_INSPECTOR',
        'MENUNGGU_PENGESAHAN_AK3',
        'MENUNGGU_DISTRIBUSI_ADMIN',
        'DISTRIBUSI_PROSES',
        'SELESAI_DISTRIBUSI',
        -- Legacy compatibility statuses
        'SIAP_PREVIEW',
        'DIKEMBALIKAN',
        'PERLU_REVISI',
        'FINAL',
        'TERBIT',
        'DIBATALKAN'
      ]::text[]
    )
  );

-- 2. Add workflow stage timestamps, Admin Review, AK3 Approval, & Client/Dinas Distribution fields
ALTER TABLE lhpp_documents
  ADD COLUMN IF NOT EXISTS first_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS submitted_to_admin_at timestamptz,
  ADD COLUMN IF NOT EXISTS submitted_by uuid REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS admin_received_at timestamptz,
  ADD COLUMN IF NOT EXISTS admin_review_status text,
  ADD COLUMN IF NOT EXISTS admin_reviewed_by uuid REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS admin_reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS admin_review_notes text,
  ADD COLUMN IF NOT EXISTS specialist_ak3_id uuid REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS forwarded_to_ak3_at timestamptz,
  ADD COLUMN IF NOT EXISTS ak3_approval_status text,
  ADD COLUMN IF NOT EXISTS ak3_approved_by uuid REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS ak3_approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS ak3_notes text,
  ADD COLUMN IF NOT EXISTS admin_final_received_at timestamptz,
  ADD COLUMN IF NOT EXISTS requires_client_distribution boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS requires_dinas_distribution boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS client_sent_at date,
  ADD COLUMN IF NOT EXISTS client_sent_by uuid REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS client_reference_no text,
  ADD COLUMN IF NOT EXISTS client_distribution_status text NOT NULL DEFAULT 'BELUM_DIKIRIM',
  ADD COLUMN IF NOT EXISTS client_distribution_notes text,
  ADD COLUMN IF NOT EXISTS client_proof_file_id uuid REFERENCES file_attachments(id),
  ADD COLUMN IF NOT EXISTS dinas_sent_at date,
  ADD COLUMN IF NOT EXISTS dinas_sent_by uuid REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS dinas_reference_no text,
  ADD COLUMN IF NOT EXISTS dinas_distribution_status text NOT NULL DEFAULT 'BELUM_DIKIRIM',
  ADD COLUMN IF NOT EXISTS dinas_distribution_notes text,
  ADD COLUMN IF NOT EXISTS dinas_proof_file_id uuid REFERENCES file_attachments(id),
  ADD COLUMN IF NOT EXISTS distribution_completed_at timestamptz;

ALTER TABLE lhpp_documents DROP CONSTRAINT IF EXISTS lhpp_documents_admin_review_status_check;
ALTER TABLE lhpp_documents
  ADD CONSTRAINT lhpp_documents_admin_review_status_check
  CHECK (
    admin_review_status IS NULL OR admin_review_status = ANY (ARRAY['BELUM_DIREVIEW', 'DALAM_REVIEW', 'DISETUJUI', 'REVISI']::text[])
  );

ALTER TABLE lhpp_documents DROP CONSTRAINT IF EXISTS lhpp_documents_ak3_approval_status_check;
ALTER TABLE lhpp_documents
  ADD CONSTRAINT lhpp_documents_ak3_approval_status_check
  CHECK (
    ak3_approval_status IS NULL OR ak3_approval_status = ANY (ARRAY['BELUM_DISAHKAN', 'DISETUJUI', 'DIKEMBALIKAN']::text[])
  );

ALTER TABLE lhpp_documents DROP CONSTRAINT IF EXISTS lhpp_documents_client_dist_status_check;
ALTER TABLE lhpp_documents
  ADD CONSTRAINT lhpp_documents_client_dist_status_check
  CHECK (
    client_distribution_status = ANY (ARRAY['BELUM_DIKIRIM', 'DALAM_PROSES', 'DIKIRIM', 'DITERIMA']::text[])
  );

ALTER TABLE lhpp_documents DROP CONSTRAINT IF EXISTS lhpp_documents_dinas_dist_status_check;
ALTER TABLE lhpp_documents
  ADD CONSTRAINT lhpp_documents_dinas_dist_status_check
  CHECK (
    dinas_distribution_status = ANY (ARRAY['BELUM_DIKIRIM', 'DALAM_PROSES', 'DIKIRIM', 'DITERIMA']::text[])
  );

-- Backfill safe audit timestamps for historical finalized records without altering status
UPDATE lhpp_documents
SET admin_review_status = COALESCE(admin_review_status, 'DISETUJUI'),
    ak3_approval_status = COALESCE(ak3_approval_status, 'DISETUJUI'),
    admin_final_received_at = COALESCE(admin_final_received_at, finalized_at, published_at),
    ak3_approved_at = COALESCE(ak3_approved_at, approved_at, finalized_at)
WHERE status IN ('FINAL', 'TERBIT');

-- 3. Immutable history of LHPP distribution date/status changes
CREATE TABLE IF NOT EXISTS lhpp_distribution_history (
  id              bigserial PRIMARY KEY,
  lhpp_id         uuid NOT NULL REFERENCES lhpp_documents(id) ON DELETE CASCADE,
  destination     text NOT NULL CHECK (destination IN ('KLIEN', 'DINAS')),
  action          text NOT NULL,
  previous_sent_at date,
  new_sent_at     date,
  previous_status text,
  new_status      text NOT NULL,
  reference_no    text,
  reason          text,
  notes           text,
  proof_file_id   uuid REFERENCES file_attachments(id),
  actor_id        uuid REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- 4. Enhance existing suket_documents (Certificate Submission Monitoring) without duplicating tables
ALTER TABLE suket_documents
  ADD COLUMN IF NOT EXISTS application_no text,
  ADD COLUMN IF NOT EXISTS received_date date,
  ADD COLUMN IF NOT EXISTS distributed_date date,
  ADD COLUMN IF NOT EXISTS distribution_status text NOT NULL DEFAULT 'BELUM_DIKIRIM',
  ADD COLUMN IF NOT EXISTS requirement_notes text;

ALTER TABLE suket_documents DROP CONSTRAINT IF EXISTS suket_documents_distribution_status_check;
ALTER TABLE suket_documents
  ADD CONSTRAINT suket_documents_distribution_status_check
  CHECK (
    distribution_status = ANY (ARRAY['BELUM_DIKIRIM', 'DIKIRIM', 'DITERIMA_KLIEN']::text[])
  );

CREATE TABLE IF NOT EXISTS suket_status_history (
  id              bigserial PRIMARY KEY,
  suket_id        uuid NOT NULL REFERENCES suket_documents(id) ON DELETE CASCADE,
  previous_status text,
  new_status      text NOT NULL,
  note            text,
  actor_id        uuid REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- 5. Indexes for SLA monitoring & filtering
CREATE INDEX IF NOT EXISTS idx_lhpp_docs_status ON lhpp_documents(status);
CREATE INDEX IF NOT EXISTS idx_lhpp_docs_specialist_ak3 ON lhpp_documents(specialist_ak3_id);
CREATE INDEX IF NOT EXISTS idx_lhpp_docs_submitted_admin ON lhpp_documents(submitted_to_admin_at);
CREATE INDEX IF NOT EXISTS idx_lhpp_docs_client_sent ON lhpp_documents(client_sent_at);
CREATE INDEX IF NOT EXISTS idx_lhpp_docs_dinas_sent ON lhpp_documents(dinas_sent_at);
CREATE INDEX IF NOT EXISTS idx_lhpp_dist_history_lhpp ON lhpp_distribution_history(lhpp_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_suket_status_submitted ON suket_documents(status, submitted_date);
CREATE INDEX IF NOT EXISTS idx_suket_status_history_suket ON suket_status_history(suket_id, created_at DESC);
