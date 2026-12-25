#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${URD_APP_DIR:-/opt/urd}"
ENV_FILE="$APP_DIR/.env.production"
COMPOSE_FILE="$APP_DIR/deploy/docker-compose.prod.yml"

if [[ ! -r "$ENV_FILE" ]]; then
  echo "Environment file not found: $ENV_FILE" >&2
  exit 1
fi

docker run --rm \
  --volume urd_letsencrypt_certs:/etc/letsencrypt \
  --volume urd_certbot_www:/var/www/certbot \
  certbot/certbot renew --quiet --webroot --webroot-path /var/www/certbot

docker compose --env-file "$ENV_FILE" --project-name urd --file "$COMPOSE_FILE" \
  exec --no-TTY nginx nginx -s reload
