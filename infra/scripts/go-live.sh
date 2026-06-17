#!/usr/bin/env bash
# ONE-COMMAND go-live for anvaya.one on the shared ShitalEco server.
#
# Run AS root (or a sudo user) ON the server — or hand this whole repo (e.g. the
# git bundle) to an environment that can reach the server and run it there.
# It is idempotent and shared-host-safe: it never touches ShitalEco (additive
# nginx vhosts that match by server_name; no default-site removal, no apt upgrade).
#
# Usage:
#   bash infra/scripts/go-live.sh [certbot-email]
#   # or:  CERTBOT_EMAIL=you@example.com bash infra/scripts/go-live.sh
#
# Steps: sync code -> /var/www/anvaya, provision (Node/pnpm/PM2 + nginx vhosts),
# build + start the ops portal on :3000, then issue HTTPS (if an email is given).

set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$HERE/../.." && pwd)"
DEPLOY_DIR="/var/www/anvaya"
EMAIL="${1:-${CERTBOT_EMAIL:-}}"

echo "==> [go-live] 0/3 placing code at $DEPLOY_DIR"
if [ "$REPO_ROOT" != "$DEPLOY_DIR" ]; then
  mkdir -p "$DEPLOY_DIR"
  # tar is universally available (rsync may not be installed yet).
  ( cd "$REPO_ROOT" && tar --exclude=node_modules --exclude=.next --exclude=.git -cf - . ) \
    | ( cd "$DEPLOY_DIR" && tar -xf - )
fi

echo "==> [go-live] 1/3 provisioning (Node 20 / pnpm / PM2 / nginx vhosts)"
bash "$DEPLOY_DIR/infra/scripts/server-setup.sh"

echo "==> [go-live] 2/3 building + starting the ops portal on 127.0.0.1:3000"
bash "$DEPLOY_DIR/infra/scripts/deploy.sh"

echo "==> [go-live] 3/3 TLS"
if [ -n "$EMAIL" ]; then
  certbot --nginx --non-interactive --agree-tos -m "$EMAIL" --redirect --keep-until-expiring \
    -d anvaya.one -d www.anvaya.one \
    || echo "[go-live] certbot failed — confirm anvaya.one DNS resolves to THIS host, then re-run certbot."
else
  echo "[go-live] No email given — skipping SSL. Issue it later with:"
  echo "          certbot --nginx -d anvaya.one -d www.anvaya.one"
fi

echo ""
echo "==> [go-live] complete."
echo "    Verify:  curl -s https://anvaya.one/api/health   (expect {\"status\":\"ok\",...})"
echo "    ShitalEco is untouched and still serves its own domains."
