-- 046_user_username_and_employee_id.sql
-- Menambahkan kolom username (untuk login & dapat diubah pengguna) dan employee_id (ID Karyawan manual oleh Admin Sistem)

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS username VARCHAR(80),
  ADD COLUMN IF NOT EXISTS employee_id VARCHAR(60);

-- Backfill username dari prefix email jika belum terisi, jaga keunikan case-insensitive
WITH base AS (
  SELECT
    id,
    regexp_replace(lower(split_part(email::text, '@', 1)), '[^a-z0-9._-]', '', 'g') AS raw_uname,
    row_number() OVER (
      PARTITION BY regexp_replace(lower(split_part(email::text, '@', 1)), '[^a-z0-9._-]', '', 'g')
      ORDER BY created_at ASC, id ASC
    ) AS rn
  FROM users
  WHERE username IS NULL OR trim(username) = ''
)
UPDATE users u
SET username = CASE
  WHEN b.raw_uname = '' THEN 'user_' || left(replace(u.id::text, '-', ''), 8)
  WHEN b.rn = 1 THEN b.raw_uname
  ELSE b.raw_uname || '_' || left(replace(u.id::text, '-', ''), 4)
END
FROM base b
WHERE u.id = b.id;

-- Backfill employee_id dari inspectors.employee_no bila tersedia
UPDATE users u
SET employee_id = trim(i.employee_no)
FROM inspectors i
WHERE i.user_id = u.id
  AND (u.employee_id IS NULL OR trim(u.employee_id) = '')
  AND i.employee_no IS NOT NULL
  AND trim(i.employee_no) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
  ON users (lower(username))
  WHERE username IS NOT NULL AND trim(username) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_employee_id_lower
  ON users (lower(employee_id))
  WHERE employee_id IS NOT NULL AND trim(employee_id) <> '';
