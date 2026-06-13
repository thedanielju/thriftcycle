#!/usr/bin/env bash

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
FRONTEND_ENV_FILE="${FRONTEND_PUBLIC_ENV_FILE:-$REPO_ROOT/frontend/.env.public-demo.local}"
PUBLIC_DEMO_KEY="${1:-${BACKEND_API_KEY:-}}"

if [[ -z "$PUBLIC_DEMO_KEY" ]]; then
  echo "Usage: $0 <public-demo-api-key>" >&2
  echo "Or export BACKEND_API_KEY before running it." >&2
  exit 1
fi

cat >"$FRONTEND_ENV_FILE" <<EOF
# Public demo frontend env for thriftcycle.tech.
# Vite bakes these values into the browser bundle, so this file should contain
# only the intentionally public demo key used by the hosted site.
VITE_API_BASE_URL=/api
VITE_BACKEND_API_KEY=$PUBLIC_DEMO_KEY
EOF

echo "Wrote $FRONTEND_ENV_FILE"
