-- 057_competencies_reference_users.sql
-- Allow any eligible user account (INSPECTOR/AHLI_K3 or MANAGER/PIMPINAN)
-- to hold AK3 competencies directly via users(id) without requiring a row in inspectors.
-- Backward-compatible & non-destructive: uses NOT VALID first so legacy orphan rows
-- cannot abort deployment, then automatically runs VALIDATE CONSTRAINT when zero orphans exist.

ALTER TABLE inspector_competencies
  DROP CONSTRAINT IF EXISTS inspector_competencies_inspector_id_fkey;

ALTER TABLE inspector_competencies
  ADD CONSTRAINT inspector_competencies_inspector_id_fkey
  FOREIGN KEY (inspector_id) REFERENCES users(id) ON DELETE CASCADE NOT VALID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM inspector_competencies ic
    LEFT JOIN users u ON u.id = ic.inspector_id
    WHERE u.id IS NULL
  ) THEN
    ALTER TABLE inspector_competencies
      VALIDATE CONSTRAINT inspector_competencies_inspector_id_fkey;
  END IF;
END $$;
