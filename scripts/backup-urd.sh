#!/usr/bin/env bash
set -euo pipefail

# Automated PostgreSQL & Storage Backup Script — PT Upaya Riksa Daya (URD)
# Usage: DATABASE_URL=postgres://... [STORAGE_DIR=...] [BACKUP_DIR=...] [BACKUP_ENCRYPTION_KEY=...] ./scripts/backup-urd.sh

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STORAGE_DIR="${STORAGE_DIR:-$ROOT_DIR/backend/storage/uploads}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/.local/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="$BACKUP_DIR/urd-backup-$STAMP"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "[BACKUP ERROR] DATABASE_URL wajib disetel." >&2
  exit 1
fi

notify_failure() {
  local exit_code=$?
  if [ "$exit_code" -ne 0 ] && [ -n "${ALERT_WEBHOOK_URL:-}" ]; then
    curl -fsS -m 5 -X POST "$ALERT_WEBHOOK_URL" \
      -H "Content-Type: application/json" \
      -d "{\"service\":\"urd-backup\",\"severity\":\"CRITICAL\",\"title\":\"Backup PostgreSQL/Storage URD gagal\",\"timestamp\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"exitCode\":$exit_code}" \
      >/dev/null 2>&1 || true
  fi
}
trap notify_failure EXIT

mkdir -p "$OUT_DIR"
umask 077

echo "[1/5] Menjalankan pg_dump format custom..."
pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" -f "$OUT_DIR/db.dump"

echo "[2/5] Mengarsipkan storage dokumen ($STORAGE_DIR)..."
if [ -d "$STORAGE_DIR" ]; then
  tar -czf "$OUT_DIR/uploads.tar.gz" -C "$STORAGE_DIR" .
else
  mkdir -p "$OUT_DIR/.empty_storage"
  tar -czf "$OUT_DIR/uploads.tar.gz" -C "$OUT_DIR/.empty_storage" .
  rmdir "$OUT_DIR/.empty_storage"
fi

ENCRYPTED="false"
if [ -n "${BACKUP_ENCRYPTION_KEY:-}" ]; then
  echo "[3/5] Mengenkripsi artefak backup (AES-256-CBC PBKDF2)..."
  openssl enc -aes-256-cbc -pbkdf2 -salt -in "$OUT_DIR/db.dump" -out "$OUT_DIR/db.dump.enc" -pass env:BACKUP_ENCRYPTION_KEY
  openssl enc -aes-256-cbc -pbkdf2 -salt -in "$OUT_DIR/uploads.tar.gz" -out "$OUT_DIR/uploads.tar.gz.enc" -pass env:BACKUP_ENCRYPTION_KEY
  rm -f "$OUT_DIR/db.dump" "$OUT_DIR/uploads.tar.gz"
  ENCRYPTED="true"
else
  echo "[3/5] BACKUP_ENCRYPTION_KEY tidak disetel — melewati enkripsi tambahan (direkomendasikan aktif di production)."
fi

echo "[4/5] Membuat manifest SHA-256 & metadata..."
(
  cd "$OUT_DIR"
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 * > manifest.sha256
  else
    sha256sum * > manifest.sha256
  fi
)

TABLE_COUNT="$(psql "$DATABASE_URL" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';" 2>/dev/null || echo "0")"
MIGRATION_COUNT="$(psql "$DATABASE_URL" -Atc "SELECT count(*) FROM schema_migrations;" 2>/dev/null || echo "0")"
SOURCE_DB_NAME="$(psql "$DATABASE_URL" -Atc "SELECT current_database();" 2>/dev/null || echo "unknown")"
cat > "$OUT_DIR/metadata.json" <<EOF
{
  "timestampUtc": "$STAMP",
  "sourceDatabase": "$SOURCE_DB_NAME",
  "encrypted": $ENCRYPTED,
  "tableCount": $TABLE_COUNT,
  "migrationCount": $MIGRATION_COUNT,
  "retentionDays": $RETENTION_DAYS,
  "pgDumpVersion": "$(pg_dump --version | head -n1)"
}
EOF

echo "[5/5] Membersihkan backup lebih lama dari $RETENTION_DAYS hari..."
find "$BACKUP_DIR" -maxdepth 1 -type d -name "urd-backup-*" -mtime +"$RETENTION_DAYS" -exec rm -rf {} + 2>/dev/null || true

echo "[BACKUP OK] Direktori backup: $OUT_DIR (encrypted=$ENCRYPTED, tables=$TABLE_COUNT, migrations=$MIGRATION_COUNT)"
