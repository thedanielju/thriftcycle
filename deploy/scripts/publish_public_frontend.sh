#!/usr/bin/env bash

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
FRONTEND_DIR="${FRONTEND_DIR:-$REPO_ROOT/frontend}"
PUBLIC_SITE_DIR="${PUBLIC_SITE_DIR:-/var/www/thriftcycle.tech/site}"
FRONTEND_ENV_FILE="${FRONTEND_PUBLIC_ENV_FILE:-$FRONTEND_DIR/.env.public-demo.local}"
FALLBACK_ENV_FILE="${FALLBACK_ENV_FILE:-$REPO_ROOT/.env}"

if [[ ! -x "$FRONTEND_DIR/node_modules/.bin/tsc" ]]; then
  npm --prefix "$FRONTEND_DIR" ci
fi

ENV_FILE=""
if [[ -r "$FRONTEND_ENV_FILE" ]]; then
  ENV_FILE="$FRONTEND_ENV_FILE"
elif [[ -r "$FALLBACK_ENV_FILE" ]]; then
  ENV_FILE="$FALLBACK_ENV_FILE"
else
  echo "No readable frontend public-demo env file found." >&2
  echo "Expected $FRONTEND_ENV_FILE or $FALLBACK_ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

PUBLIC_DEMO_KEY="${VITE_BACKEND_API_KEY:-${BACKEND_API_KEY:-}}"
PUBLIC_API_BASE_URL="${VITE_API_BASE_URL:-/api}"

if [[ -z "$PUBLIC_DEMO_KEY" ]]; then
  echo "Missing VITE_BACKEND_API_KEY/BACKEND_API_KEY in $ENV_FILE" >&2
  exit 1
fi

VITE_API_BASE_URL="$PUBLIC_API_BASE_URL" \
VITE_BACKEND_API_KEY="$PUBLIC_DEMO_KEY" \
  npm --prefix "$FRONTEND_DIR" run build

rsync -av --delete "$FRONTEND_DIR/dist/" "$PUBLIC_SITE_DIR/"

echo "Published public frontend to $PUBLIC_SITE_DIR using $ENV_FILE"
