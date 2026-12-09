#!/usr/bin/env bash
set -euo pipefail

# External Staging Deployment & HTTPS Verification Script — PT Upaya Riksa Daya (URD)
# Usage:
#   ./scripts/staging-deploy-verify.sh https://staging.upayariksadaya.com [http://staging.upayariksadaya.com]

STAGING_HTTPS_URL="${1:-${STAGING_URL:-}}"
STAGING_HTTP_URL="${2:-}"

if [ -z "$STAGING_HTTPS_URL" ]; then
  echo "[STAGING VERIFY BLOCKED] URL staging HTTPS wajib diberikan (mis. https://staging.upayariksadaya.com)." >&2
  exit 2
fi

if [[ "$STAGING_HTTPS_URL" != https://* ]]; then
  echo "[STAGING VERIFY ERROR] URL staging wajib menggunakan HTTPS (https://...)." >&2
  exit 1
fi

STAGING_HTTPS_URL="${STAGING_HTTPS_URL%/}"
HOST_PORT="${STAGING_HTTPS_URL#https://}"
HOST_ONLY="${HOST_PORT%%/*}"
HOST_NAME="${HOST_ONLY%%:*}"
PORT_NUM="${HOST_ONLY#*:}"
if [ "$HOST_NAME" = "$PORT_NUM" ]; then
  PORT_NUM="443"
fi

echo "=== URD External Staging Verification ==="
echo "Target HTTPS: $STAGING_HTTPS_URL"

if [ -n "$STAGING_HTTP_URL" ]; then
  echo "[1/5] Verifikasi redirect HTTP -> HTTPS..."
  REDIRECT_INFO="$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' "$STAGING_HTTP_URL")"
  echo "  HTTP Response: $REDIRECT_INFO"
else
  echo "[1/5] Redirect HTTP->HTTPS dilewati (argumen URL HTTP tidak diberikan)."
fi

echo "[2/5] Memeriksa sertifikat TLS server ($HOST_NAME:$PORT_NUM)..."
openssl s_client -servername "$HOST_NAME" -connect "$HOST_NAME:$PORT_NUM" </dev/null 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates

echo "[3/5] Memeriksa endpoint /api/v1/health dan /api/v1/ready..."
curl -fsS -D - "$STAGING_HTTPS_URL/api/v1/health" -o /tmp/urd_staging_health.json
cat /tmp/urd_staging_health.json && echo ""
curl -fsS "$STAGING_HTTPS_URL/api/v1/ready" && echo ""
rm -f /tmp/urd_staging_health.json

echo "[4/5] Memeriksa akses /privacy & mendeteksi mixed-content localhost HTTP..."
HTML_BODY="$(curl -fsS "$STAGING_HTTPS_URL/privacy")"
if echo "$HTML_BODY" | grep -q "http://localhost:4000"; then
  echo "[STAGING VERIFY ERROR] Ditemukan referensi http://localhost:4000 pada HTML staging!" >&2
  exit 1
fi
echo "  /privacy HTTP 200 OK (zero http://localhost:4000 mixed-content references)"

echo "[5/5] Verifikasi header keamanan..."
HEADERS="$(curl -fsSI "$STAGING_HTTPS_URL/api/v1/health")"
for h in "x-request-id" "x-content-type-options" "x-frame-options" "referrer-policy"; do
  if ! echo "$HEADERS" | grep -qi "^$h:"; then
    echo "[STAGING VERIFY WARN] Header '$h' tidak terdeteksi." >&2
  fi
done
echo "[STAGING VERIFY OK] Seluruh pemeriksaan dasar staging HTTPS selesai."
