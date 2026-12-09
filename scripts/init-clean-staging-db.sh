#!/usr/bin/env bash
set -euo pipefail

# Clean Staging/Production Database Initializer & Integrity Auditor — PT Upaya Riksa Daya (URD)
# Enforces clean migration baseline (blocks urd_dev cloning / DATA-INT-01).
#
# Usage:
#   DATABASE_ADMIN_URL="postgres://urd:...@localhost:5433/postgres" \
#   ./scripts/init-clean-staging-db.sh <target_db_name> [--with-seed] [--with-backup-restore] [--cleanup]

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET_DB="${1:-urd_staging_clean}"
shift || true

WITH_SEED="false"
WITH_BACKUP_RESTORE="false"
CLEANUP_AFTER="false"
for arg in "$@"; do
  case "$arg" in
    --with-seed) WITH_SEED="true" ;;
    --with-backup-restore) WITH_BACKUP_RESTORE="true" ;;
    --cleanup) CLEANUP_AFTER="true" ;;
    *)
      echo "[INIT DB ERROR] Argumen tidak dikenal: $arg" >&2
      exit 1
      ;;
  esac
done

if [ -z "${DATABASE_ADMIN_URL:-}" ]; then
  echo "[INIT DB ERROR] DATABASE_ADMIN_URL wajib disetel." >&2
  exit 1
fi

case "$TARGET_DB" in
  urd_dev|postgres|template0|template1|"")
    echo "[INIT DB BLOCKED] Nama database target '$TARGET_DB' tidak diizinkan." >&2
    exit 2
    ;;
esac

if ! [[ "$TARGET_DB" =~ ^[a-z][a-z0-9_]{2,48}$ ]]; then
  echo "[INIT DB ERROR] Nama database hanya boleh huruf kecil, angka, dan underscore: $TARGET_DB" >&2
  exit 1
fi

BASE_NO_DB="${DATABASE_ADMIN_URL%/*}"
TARGET_DB_URL="$BASE_NO_DB/$TARGET_DB"
TEMP_BKP_DIR=""
TEMP_STORE_DIR=""
TEMP_ROLE=""

cleanup() {
  if [ "$CLEANUP_AFTER" = "true" ]; then
    psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=0 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$TARGET_DB' AND pid <> pg_backend_pid();" >/dev/null 2>&1 || true
    dropdb --if-exists --maintenance-db="$DATABASE_ADMIN_URL" "$TARGET_DB" >/dev/null 2>&1 || true
    if [ -n "$TEMP_ROLE" ]; then
      psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=0 -c "DROP OWNED BY $TEMP_ROLE;" >/dev/null 2>&1 || true
      psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=0 -c "DROP ROLE IF EXISTS $TEMP_ROLE;" >/dev/null 2>&1 || true
    fi
  fi
  [ -n "$TEMP_BKP_DIR" ] && rm -rf "$TEMP_BKP_DIR" || true
  [ -n "$TEMP_STORE_DIR" ] && rm -rf "$TEMP_STORE_DIR" || true
}
trap cleanup EXIT

echo "[1/7] Membuat database bersih '$TARGET_DB'..."
EXISTS="$(psql "$DATABASE_ADMIN_URL" -Atc "SELECT 1 FROM pg_database WHERE datname = '$TARGET_DB';")"
if [ "$EXISTS" = "1" ]; then
  echo "[INIT DB ERROR] Database '$TARGET_DB' sudah ada. Gunakan database kosong baru atau bersihkan manual lebih dulu." >&2
  exit 1
fi
psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE $TARGET_DB;" >/dev/null

echo "[2/7] Menjalankan seluruh migrasi SQL bersih (backend/migrations)..."
DATABASE_URL="$TARGET_DB_URL" npm --prefix "$ROOT_DIR/backend" run migrate

if [ "$WITH_SEED" = "true" ]; then
  echo "[3/7] Mengisi data master & akun sintetik bersih (seed.js)..."
  SEED_SYNTHETIC_PW="CleanStaging-Seed-$(date +%s)!"
  DATABASE_URL="$TARGET_DB_URL" SEED_DEFAULT_PASSWORD="$SEED_SYNTHETIC_PW" npm --prefix "$ROOT_DIR/backend" run seed >/dev/null
else
  echo "[3/7] Melewati seed (--with-seed tidak diberikan)."
fi

echo "[4/7] Audit skema, indeks, unique constraints, timezone, & audit_logs trigger..."
SCHEMA_STATS="$(psql "$TARGET_DB_URL" -Atc "
SELECT 'tables=' || (SELECT count(*) FROM information_schema.tables WHERE table_schema='public')
  || ',migrations=' || (SELECT count(*) FROM schema_migrations)
  || ',foreign_keys=' || (SELECT count(*) FROM information_schema.table_constraints WHERE constraint_schema='public' AND constraint_type='FOREIGN KEY')
  || ',unique_constraints=' || (SELECT count(*) FROM information_schema.table_constraints WHERE constraint_schema='public' AND constraint_type='UNIQUE')
  || ',indexes=' || (SELECT count(*) FROM pg_indexes WHERE schemaname='public')
  || ',timezone=' || current_setting('TimeZone');
")"
echo "  Schema Stats: $SCHEMA_STATS"

ORPHAN_COUNT="$(psql "$TARGET_DB_URL" -q -Atc "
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
echo "  Orphan FK Count: $ORPHAN_COUNT"
if [ "$ORPHAN_COUNT" != "0" ]; then
  echo "[INIT DB ERROR] Ditemukan $ORPHAN_COUNT orphan FK pada database baru!" >&2
  exit 1
fi

echo "[5/7] Verifikasi imutabilitas audit_logs & rollback transaksi..."
AUDIT_CHECK="$(psql "$TARGET_DB_URL" -q -Atc "
DO \$\$
DECLARE blocked_update boolean := false; blocked_delete boolean := false; sample_id bigint;
BEGIN
  INSERT INTO audit_logs (action, entity, summary) VALUES ('INIT_DB_VERIFY', 'system', '{}'::jsonb) RETURNING id INTO sample_id;
  BEGIN
    UPDATE audit_logs SET action = 'TAMPERED' WHERE id = sample_id;
  EXCEPTION WHEN OTHERS THEN
    blocked_update := true;
  END;
  BEGIN
    DELETE FROM audit_logs WHERE id = sample_id;
  EXCEPTION WHEN OTHERS THEN
    blocked_delete := true;
  END;
  PERFORM set_config('urd.audit_guard', (blocked_update AND blocked_delete)::text, false);
END \$\$;
SELECT current_setting('urd.audit_guard');
" | tail -n1 | tr -d '[:space:]')"
echo "  Audit Trigger Append-Only Enforced: $AUDIT_CHECK"
if [ "$AUDIT_CHECK" != "true" ] && [ "$AUDIT_CHECK" != "t" ]; then
  echo "[INIT DB ERROR] Trigger audit_logs_no_update tidak memblokir UPDATE/DELETE!" >&2
  exit 1
fi

BEFORE_USERS="$(psql "$TARGET_DB_URL" -Atc "SELECT count(*) FROM users;")"
psql "$TARGET_DB_URL" -q -v ON_ERROR_STOP=1 -c "BEGIN; DELETE FROM client_portal_tokens; INSERT INTO clients (name) VALUES ('__ROLLBACK_TEST__'); ROLLBACK;" >/dev/null
AFTER_ROLLBACK_CLIENTS="$(psql "$TARGET_DB_URL" -Atc "SELECT count(*) FROM clients WHERE name = '__ROLLBACK_TEST__';")"
echo "  Users Count=$BEFORE_USERS | Transaction Rollback Check (uncommitted client rows): $AFTER_ROLLBACK_CLIENTS"
if [ "$AFTER_ROLLBACK_CLIENTS" != "0" ]; then
  echo "[INIT DB ERROR] Transaction rollback check gagal!" >&2
  exit 1
fi

echo "[6/7] Verifikasi uji role least-privilege..."
HAS_CREATEROLE="$(psql "$DATABASE_ADMIN_URL" -Atc "SELECT rolcreaterole OR rolsuper FROM pg_roles WHERE rolname = current_user;")"
if [ "$HAS_CREATEROLE" = "t" ]; then
  TEMP_ROLE="urd_app_ro_probe_$$"
  psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE ROLE $TEMP_ROLE NOINHERIT LOGIN PASSWORD 'TempProbeRole2026';" >/dev/null
  psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 -c "GRANT CONNECT ON DATABASE $TARGET_DB TO $TEMP_ROLE; GRANT USAGE ON SCHEMA public TO $TEMP_ROLE; GRANT SELECT ON users TO $TEMP_ROLE;" >/dev/null
  ROLE_URI="$(printf '%s/%s' "$BASE_NO_DB" "$TARGET_DB" | sed -E "s|^(postgres(ql)?://)[^@]+@|\\1${TEMP_ROLE}:TempProbeRole2026@|")"
  ROLE_CHECK="$(psql "$ROLE_URI" -Atc "SELECT count(*) FROM users;")"
  ROLE_WRITE_DENIED="$(psql "$ROLE_URI" -Atc "DELETE FROM users;" 2>&1 | grep -ci "permission denied" || true)"
  echo "  Least-Privilege Role Test ($TEMP_ROLE SELECT users): count=$ROLE_CHECK | Write Denied Check: $ROLE_WRITE_DENIED"
  if [ "$ROLE_WRITE_DENIED" -lt 1 ]; then
    echo "[INIT DB ERROR] Least-privilege role gagal memblokir DELETE pada users!" >&2
    exit 1
  fi
else
  echo "  Least-Privilege Role Test: SKIPPED (current DB user lacks CREATEROLE privilege)"
fi

if [ "$WITH_BACKUP_RESTORE" = "true" ]; then
  echo "[7/7] Menjalankan uji backup terenkripsi & restore terisolasi..."
  TEMP_BKP_DIR="$(mktemp -d)"
  TEMP_STORE_DIR="$(mktemp -d)"
  echo "clean-staging-synthetic-doc" > "$TEMP_STORE_DIR/staging-probe.txt"
  BACKUP_KEY_TMP="CleanStaging-BkpKey-$(date +%s)!"
  DATABASE_URL="$TARGET_DB_URL" STORAGE_DIR="$TEMP_STORE_DIR" BACKUP_DIR="$TEMP_BKP_DIR" BACKUP_ENCRYPTION_KEY="$BACKUP_KEY_TMP" \
    "$ROOT_DIR/scripts/backup-urd.sh"
  LATEST_BKP="$(ls -dt "$TEMP_BKP_DIR"/urd-backup-* | head -n1)"
  DATABASE_ADMIN_URL="$DATABASE_ADMIN_URL" SOURCE_DATABASE_URL="$TARGET_DB_URL" BACKUP_ENCRYPTION_KEY="$BACKUP_KEY_TMP" \
    "$ROOT_DIR/scripts/restore-verify.sh" "$LATEST_BKP"
else
  echo "[7/7] Uji backup-restore dilewati (--with-backup-restore tidak diberikan)."
fi

echo "[INIT CLEAN STAGING DB OK] Database '$TARGET_DB' terverifikasi bersih dan konsisten."
