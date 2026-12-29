-- 060_batch_scheduling_and_activity_teams.sql
-- Mendukung penjadwalan massal per kunjungan/PO: rentang tanggal multi-hari,
-- status konfirmasi (TENTATIF / CONFIRMED), dan penugasan tim multi-Inspector
-- per aktivitas pemeriksaan ("claim on start").

ALTER TABLE inspection_activities
  ADD COLUMN IF NOT EXISTS planned_end_date date,
  ADD COLUMN IF NOT EXISTS confirmation_status text NOT NULL DEFAULT 'CONFIRMED';

ALTER TABLE inspection_activities
  DROP CONSTRAINT IF EXISTS inspection_activities_planned_end_date_chk;
ALTER TABLE inspection_activities
  ADD CONSTRAINT inspection_activities_planned_end_date_chk
  CHECK (planned_end_date IS NULL OR planned_date IS NULL OR planned_end_date >= planned_date);

ALTER TABLE inspection_activities
  DROP CONSTRAINT IF EXISTS inspection_activities_confirmation_status_chk;
ALTER TABLE inspection_activities
  ADD CONSTRAINT inspection_activities_confirmation_status_chk
  CHECK (confirmation_status IN ('TENTATIF', 'CONFIRMED'));

CREATE TABLE IF NOT EXISTS inspection_activity_inspectors (
  activity_id  uuid NOT NULL REFERENCES inspection_activities(id) ON DELETE CASCADE,
  inspector_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (activity_id, inspector_id)
);

CREATE INDEX IF NOT EXISTS inspection_activity_inspectors_inspector_idx
  ON inspection_activity_inspectors(inspector_id, activity_id);

INSERT INTO inspection_activity_inspectors (activity_id, inspector_id, assigned_by, created_at)
SELECT id, inspector_id, created_by, COALESCE(updated_at, created_at)
FROM inspection_activities
WHERE inspector_id IS NOT NULL
ON CONFLICT (activity_id, inspector_id) DO NOTHING;
