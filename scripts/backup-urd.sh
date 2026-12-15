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
USE_DOCKER_PG="false"
if [ -n "${DOCKER_POSTGRES_CONTAINER:-}" ]; then
  USE_DOCKER_PG="true"
elif ! command -v pg_dump >/dev/null 2>&1 && command -v docker >/dev/null 2>&1; then
  DOCKER_POSTGRES_CONTAINER="urd-postgres-1"
  USE_DOCKER_PG="true"
fi

if [ "$USE_DOCKER_PG" = "true" ]; then
  PG_USER="${POSTGRES_USER:-urd_app}"
  PG_DB="${POSTGRES_DB:-urd_prod}"
  docker exec -i "$DOCKER_POSTGRES_CONTAINER" pg_dump --format=custom --no-owner --no-privileges -U "$PG_USER" -d "$PG_DB" > "$OUT_DIR/db.dump"
else
  pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" -f "$OUT_DIR/db.dump"
fi

echo "[2/5] Mengarsipkan storage dokumen ($STORAGE_DIR)..."
if [ -n "${DOCKER_BACKEND_CONTAINER:-}" ]; then
  docker exec "$DOCKER_BACKEND_CONTAINER" sh -c 'mkdir -p /app/storage/uploads && tar -czf - -C /app/storage/uploads .' > "$OUT_DIR/uploads.tar.gz"
elif [ -d "$STORAGE_DIR" ]; then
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

if [ "$USE_DOCKER_PG" = "true" ]; then
  TABLE_COUNT="$(docker exec "$DOCKER_POSTGRES_CONTAINER" psql -U "$PG_USER" -d "$PG_DB" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';" 2>/dev/null || echo "0")"
  MIGRATION_COUNT="$(docker exec "$DOCKER_POSTGRES_CONTAINER" psql -U "$PG_USER" -d "$PG_DB" -Atc "SELECT count(*) FROM schema_migrations;" 2>/dev/null || echo "0")"
  SOURCE_DB_NAME="$(docker exec "$DOCKER_POSTGRES_CONTAINER" psql -U "$PG_USER" -d "$PG_DB" -Atc "SELECT current_database();" 2>/dev/null || echo "$PG_DB")"
  PG_DUMP_VERSION="$(docker exec "$DOCKER_POSTGRES_CONTAINER" pg_dump --version 2>/dev/null | head -n1 || echo "docker-pg_dump")"
else
  TABLE_COUNT="$(psql "$DATABASE_URL" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';" 2>/dev/null || echo "0")"
  MIGRATION_COUNT="$(psql "$DATABASE_URL" -Atc "SELECT count(*) FROM schema_migrations;" 2>/dev/null || echo "0")"
  SOURCE_DB_NAME="$(psql "$DATABASE_URL" -Atc "SELECT current_database();" 2>/dev/null || echo "unknown")"
  PG_DUMP_VERSION="$(pg_dump --version | head -n1)"
fi
cat > "$OUT_DIR/metadata.json" <<EOF
{
  "timestampUtc": "$STAMP",
  "sourceDatabase": "$SOURCE_DB_NAME",
  "encrypted": $ENCRYPTED,
  "tableCount": $TABLE_COUNT,
  "migrationCount": $MIGRATION_COUNT,
  "retentionDays": $RETENTION_DAYS,
  "pgDumpVersion": "$PG_DUMP_VERSION"
}
EOF

echo "[5/5] Membersihkan backup lebih lama dari $RETENTION_DAYS hari..."
find "$BACKUP_DIR" -maxdepth 1 -type d -name "urd-backup-*" -mtime +"$RETENTION_DAYS" -exec rm -rf {} + 2>/dev/null || true

echo "[BACKUP OK] Direktori backup: $OUT_DIR (encrypted=$ENCRYPTED, tables=$TABLE_COUNT, migrations=$MIGRATION_COUNT)"
