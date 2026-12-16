#!/usr/bin/env bash
set -euo pipefail

# Isolated Backup Verification & Restore Test Script — PT Upaya Riksa Daya (URD)
# Usage: DATABASE_ADMIN_URL=postgres://urd:...@localhost:5433/postgres SOURCE_DATABASE_URL=postgres://... [BACKUP_ENCRYPTION_KEY=...] ./scripts/restore-verify.sh <backup_dir>

BACKUP_PATH="${1:-}"
ALLOW_DEV_SOURCE="${2:-}"
DATABASE_ADMIN_URL="${DATABASE_ADMIN_URL:-}"
SOURCE_DATABASE_URL="${SOURCE_DATABASE_URL:-}"

if [ -z "$BACKUP_PATH" ] || [ ! -d "$BACKUP_PATH" ]; then
  echo "[RESTORE VERIFY ERROR] Path direktori backup tidak valid: $BACKUP_PATH" >&2
  exit 1
fi
if [ -z "$DATABASE_ADMIN_URL" ]; then
  echo "[RESTORE VERIFY ERROR] DATABASE_ADMIN_URL wajib disetel (mis. .../postgres)." >&2
  exit 1
fi

if [ -f "$BACKUP_PATH/metadata.json" ] && grep -q '"sourceDatabase"[[:space:]]*:[[:space:]]*"urd_dev"' "$BACKUP_PATH/metadata.json"; then
  if [ "$ALLOW_DEV_SOURCE" != "--allow-dev-source" ]; then
    echo "[RESTORE VERIFY BLOCKED] Backup berasal dari urd_dev (terkena temuan DATA-INT-01 / 19 kelompok FK yatim historis) dan DILARANG dipromosikan ke staging/production." >&2
    exit 2
  fi
fi

TEMP_DB="urd_restore_verify_$(date +%s)_$$"
WORK_DIR="$(mktemp -d)"

cleanup() {
  dropdb --if-exists --maintenance-db="$DATABASE_ADMIN_URL" "$TEMP_DB" >/dev/null 2>&1 || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

echo "[1/6] Memverifikasi integritas checksum SHA-256..."
(
  cd "$BACKUP_PATH"
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 -c manifest.sha256
  else
    sha256sum -c manifest.sha256
  fi
)

echo "[2/6] Menyiapkan berkas restore..."
if [ -f "$BACKUP_PATH/db.dump.enc" ]; then
  if [ -z "${BACKUP_ENCRYPTION_KEY:-}" ]; then
    echo "[RESTORE VERIFY ERROR] Backup terenkripsi tetapi BACKUP_ENCRYPTION_KEY tidak disetel." >&2
    exit 1
  fi
  openssl enc -d -aes-256-cbc -pbkdf2 -in "$BACKUP_PATH/db.dump.enc" -out "$WORK_DIR/db.dump" -pass env:BACKUP_ENCRYPTION_KEY
  openssl enc -d -aes-256-cbc -pbkdf2 -in "$BACKUP_PATH/uploads.tar.gz.enc" -out "$WORK_DIR/uploads.tar.gz" -pass env:BACKUP_ENCRYPTION_KEY
else
  cp "$BACKUP_PATH/db.dump" "$WORK_DIR/db.dump"
  cp "$BACKUP_PATH/uploads.tar.gz" "$WORK_DIR/uploads.tar.gz"
fi

echo "[3/6] Membuat database uji terisolasi ($TEMP_DB)..."
ADMIN_BASE="${DATABASE_ADMIN_URL%%\?*}"
TARGET_DB_URL="${ADMIN_BASE%/*}/$TEMP_DB${DATABASE_ADMIN_URL#"$ADMIN_BASE"}"
psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE $TEMP_DB;" >/dev/null

echo "[4/6] Menjalankan pg_restore ke database terisolasi..."
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$TARGET_DB_URL" "$WORK_DIR/db.dump"

echo "[5/6] Memvalidasi struktur skema, FK, indeks, dan jumlah baris..."
MIGRATIONS_RESTORED="$(psql "$TARGET_DB_URL" -Atc "SELECT count(*) FROM schema_migrations;")"
FK_RESTORED="$(psql "$TARGET_DB_URL" -Atc "SELECT count(*) FROM information_schema.table_constraints WHERE constraint_schema='public' AND constraint_type='FOREIGN KEY';")"
IDX_RESTORED="$(psql "$TARGET_DB_URL" -Atc "SELECT count(*) FROM pg_indexes WHERE schemaname='public';")"

CORE_COUNTS_RESTORED="$(psql "$TARGET_DB_URL" -Atc "
SELECT 'users=' || (SELECT count(*) FROM users)
  || ',clients=' || (SELECT count(*) FROM clients)
  || ',orders=' || (SELECT count(*) FROM orders)
  || ',test_objects=' || (SELECT count(*) FROM test_objects)
  || ',inspections=' || (SELECT count(*) FROM inspections)
  || ',bap=' || (SELECT count(*) FROM bap_documents)
  || ',lhpp=' || (SELECT count(*) FROM lhpp_documents)
  || ',audit_logs=' || (SELECT count(*) FROM audit_logs);
")"

echo "  Restored Schema: migrations=$MIGRATIONS_RESTORED, foreign_keys=$FK_RESTORED, indexes=$IDX_RESTORED"
echo "  Restored Counts: $CORE_COUNTS_RESTORED"

ORPHAN_FK_COUNT="$(psql "$TARGET_DB_URL" -q -Atc "
DO \$\$
DECLARE r RECORD; cnt BIGINT; total BIGINT := 0;
BEGIN
  FOR r IN
    SELECT tc.table_name, kcu.column_name, ccu.table_name AS f_table, ccu.column_name AS f_col
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
  LOOP
    EXECUTE format('SELECT count(*) FROM %I t LEFT JOIN %I f ON f.%I = t.%I WHERE t.%I IS NOT NULL AND f.%I IS NULL',
      r.table_name, r.f_table, r.f_col, r.column_name, r.column_name, r.f_col) INTO cnt;
    total := total + cnt;
  END LOOP;
  PERFORM set_config('urd.orphan_total', total::text, false);
END \$\$;
SELECT current_setting('urd.orphan_total');
" | tail -n1 | tr -d '[:space:]')"
echo "  Orphan FK Refs:  $ORPHAN_FK_COUNT"
if [ "$ORPHAN_FK_COUNT" != "0" ]; then
  echo "[RESTORE VERIFY ERROR] Ditemukan $ORPHAN_FK_COUNT referensi FK yatim pada database hasil restore!" >&2
  exit 1
fi

if [ -n "$SOURCE_DATABASE_URL" ]; then
  CORE_COUNTS_SOURCE="$(psql "$SOURCE_DATABASE_URL" -Atc "
  SELECT 'users=' || (SELECT count(*) FROM users)
    || ',clients=' || (SELECT count(*) FROM clients)
    || ',orders=' || (SELECT count(*) FROM orders)
    || ',test_objects=' || (SELECT count(*) FROM test_objects)
    || ',inspections=' || (SELECT count(*) FROM inspections)
    || ',bap=' || (SELECT count(*) FROM bap_documents)
    || ',lhpp=' || (SELECT count(*) FROM lhpp_documents)
    || ',audit_logs=' || (SELECT count(*) FROM audit_logs);
  ")"
  echo "  Source Counts:   $CORE_COUNTS_SOURCE"
  if [ "$CORE_COUNTS_RESTORED" != "$CORE_COUNTS_SOURCE" ]; then
    echo "[RESTORE VERIFY ERROR] Ketidakcocokan jumlah baris antara source DB dan restored DB!" >&2
    exit 1
  fi
  echo "  Parity Check:    MATCH (100%)"
fi

echo "[6/6] Memverifikasi ekstraksi arsip dokumen uploads..."
mkdir -p "$WORK_DIR/uploads_out"
tar -xzf "$WORK_DIR/uploads.tar.gz" -C "$WORK_DIR/uploads_out"
FILE_COUNT="$(find "$WORK_DIR/uploads_out" -type f | wc -l | tr -d ' ')"
echo "  Extracted Storage Files: $FILE_COUNT"

# Verifikasi berkas aktif terhadap snapshot DB, termasuk hash LHPP yang sudah disahkan.
psql "$TARGET_DB_URL" -X -v ON_ERROR_STOP=1 -At -F '|' -c "
  SELECT f.storage_key, f.size_bytes, COALESCE(l.document_hash,'')
  FROM file_attachments f
  LEFT JOIN lhpp_documents l ON l.source_file_id=f.id AND l.ak3_approved_at IS NOT NULL
  WHERE f.deleted_at IS NULL" > "$WORK_DIR/attachments"
verified=0
while IFS='|' read -r key bytes expected; do
  file="$WORK_DIR/uploads_out/$key"
  if [[ ! "$key" =~ ^[a-zA-Z0-9._-]+$ ]] || [ ! -f "$file" ] || [ -L "$file" ] ||
     [ "$(wc -c < "$file" | tr -d ' ')" != "$bytes" ]; then
    echo "[RESTORE VERIFY ERROR] Lampiran aktif hilang atau ukuran tidak sesuai." >&2
    exit 1
  fi
  if [ -n "$expected" ]; then
    if command -v shasum >/dev/null 2>&1; then
      digest="$(shasum -a 256 "$file")"
    else
      digest="$(sha256sum "$file")"
    fi
    if [ "${digest%% *}" != "$expected" ]; then
      echo "[RESTORE VERIFY ERROR] Hash LHPP tidak cocok." >&2
      exit 1
    fi
  fi
  verified=$((verified + 1))
done < "$WORK_DIR/attachments"
echo "  Verified Active Attachments: $verified"

echo "[RESTORE VERIFY OK] Uji restore terisolasi berhasil sepenuhnya (database $TEMP_DB akan dibersihkan otomatis)."
