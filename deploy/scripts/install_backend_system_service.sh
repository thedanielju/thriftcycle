#!/usr/bin/env bash

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SYSTEMD_SOURCE="$REPO_ROOT/deploy/systemd/thriftcycle-backend.service"
ENV_EXAMPLE_SOURCE="$REPO_ROOT/deploy/systemd/thriftcycle-backend.env.example"

systemctl --user disable --now thriftcycle-backend >/dev/null 2>&1 || true

sudo mkdir -p /etc/thriftcycle

if [[ ! -f /etc/thriftcycle/thriftcycle-backend.env ]]; then
  sudo install -m 0600 -o root -g root \
    "$ENV_EXAMPLE_SOURCE" \
    /etc/thriftcycle/thriftcycle-backend.env
fi

sudo cp "$SYSTEMD_SOURCE" /etc/systemd/system/thriftcycle-backend.service
sudo systemctl daemon-reload
sudo systemctl enable --now thriftcycle-backend.service
sudo systemctl status thriftcycle-backend.service --no-pager | sed -n '1,40p'

echo "Installed system service from $SYSTEMD_SOURCE"
