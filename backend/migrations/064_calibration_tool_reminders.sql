-- 064: Tambah target_type KALIBRASI pada reminder_dispatches untuk pengingat kalibrasi alat uji
ALTER TABLE reminder_dispatches
  DROP CONSTRAINT IF EXISTS reminder_dispatches_target_type_check;

ALTER TABLE reminder_dispatches
  ADD CONSTRAINT reminder_dispatches_target_type_check
  CHECK (target_type IN ('SUKET', 'KOMPETENSI', 'KALIBRASI'));
