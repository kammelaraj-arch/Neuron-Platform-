#!/usr/bin/env bash
# Zero-downtime deploy for Anvaya web portal.
# Run from /var/www/anvaya on the server.
#
# Usage:
#   bash infra/scripts/deploy.sh
#
# Prerequisites: git, pnpm, pm2 already installed (see server-setup.sh)

set -euo pipefail

DEPLOY_DIR="/var/www/anvaya"
APP_NAME="anvaya-web"
LOG_PREFIX="[anvaya-deploy]"

echo "$LOG_PREFIX Starting deploy at $(date -u +"%Y-%m-%dT%H:%M:%SZ")"

cd "$DEPLOY_DIR"

# 1. Refresh code if this is a git checkout; CI copies files in via scp (no .git).
if [ -d .git ]; then
  echo "$LOG_PREFIX git pull origin main"
  git pull --ff-only origin main || echo "$LOG_PREFIX git pull skipped (no upstream)"
else
  echo "$LOG_PREFIX no .git — using files as provided (CI scp / bundle)"
fi

# 2. Capture a build SHA (git if present, else env override, else 'manual').
if [ -d .git ]; then
  GIT_SHA=$(git rev-parse --short HEAD)
else
  GIT_SHA="${NEXT_PUBLIC_GIT_SHA:-manual}"
fi
echo "$LOG_PREFIX Building at commit $GIT_SHA"

# 3. Install dependencies
echo "$LOG_PREFIX Installing dependencies"
pnpm install --frozen-lockfile

# 4. Build Next.js
echo "$LOG_PREFIX Building Next.js app"
NEXT_PUBLIC_GIT_SHA="$GIT_SHA" pnpm --filter @anvaya/web build

# 5. Copy public + static into the standalone output.
# Monorepo layout: the server lives at .next/standalone/apps/web/server.js, so
# public/ and .next/static must land under .next/standalone/apps/web/. Guarded so
# a missing dir never aborts the deploy.
echo "$LOG_PREFIX Copying static assets into standalone"
SA="apps/web/.next/standalone"
mkdir -p "$SA/apps/web/.next"
[ -d apps/web/public ] && cp -r apps/web/public "$SA/apps/web/public" || true
[ -d apps/web/.next/static ] && cp -r apps/web/.next/static "$SA/apps/web/.next/static" || true

# 6. Zero-downtime reload with PM2
echo "$LOG_PREFIX Reloading PM2 cluster"
pm2 reload "$APP_NAME" --update-env || pm2 start infra/pm2/ecosystem.config.cjs

echo "$LOG_PREFIX Deploy complete — commit $GIT_SHA is live"
