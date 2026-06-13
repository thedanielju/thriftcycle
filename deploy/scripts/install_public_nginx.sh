#!/usr/bin/env bash

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NGINX_SOURCE="$REPO_ROOT/deploy/nginx/thriftcycle.tech.conf"

sudo cp "$NGINX_SOURCE" /etc/nginx/sites-available/thriftcycle.tech
sudo ln -sfn /etc/nginx/sites-available/thriftcycle.tech /etc/nginx/sites-enabled/thriftcycle.tech
sudo nginx -t
sudo systemctl reload nginx

echo "Installed public Nginx config from $NGINX_SOURCE"
