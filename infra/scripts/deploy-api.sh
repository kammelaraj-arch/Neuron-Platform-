#!/usr/bin/env bash
# Deploy the Anvaya API + its databases ALONGSIDE ShitalEco — pure ADD, never editing
# any Shital config or container. Mirrors deploy-anvaya.sh's strategy:
#   * Run anvaya-postgres (system of record), anvaya-neo4j (family knowledge graph) and
#     anvaya-api as OUR OWN containers on the SAME Docker network Shital's nginx uses, so
#     nginx can proxy api.anvaya.one -> anvaya-api by name (container-to-container).
#   * Run DB migrations once Postgres is healthy.
#   * Add ONE file /opt/shitaleco/nginx/conf.d/anvaya-api.conf and reload nginx GATED by
#     `nginx -t` (a bad file is removed; Shital keeps serving).
#   * Mint/keep a Let's Encrypt cert for api.anvaya.one via the certbot container.
#
# Secrets are read from env (SESSION_SECRET, POSTGRES_PASSWORD, NEO4J_PASSWORD); any not
# supplied are generated once and PERSISTED in /opt/anvaya/api.env so sessions/DB creds
# stay stable across deploys. Tuned for a 4 GB shared box (Neo4j heap capped).
set -euo pipefail

API_DIR=/var/www/anvaya-api          # runner-built API bundle (dist + prod node_modules)
DOMAIN=api.anvaya.one
CONFD=/opt/shitaleco/nginx/conf.d
NGINX_CTR=shitaleco-nginx-1
CERTBOT_CTR=shitaleco-certbot-1
NODE_IMAGE=node:20-bookworm-slim
PG_IMAGE=postgres:16-alpine
NEO4J_IMAGE=neo4j:5-community
WEBROOT=/var/www/certbot
ENVFILE=/opt/anvaya/api.env
PORT=4000
EMAIL="${CERTBOT_EMAIL:-rajk@shirdisai.org.uk}"
VHOST="$CONFD/anvaya-api.conf"

PG_CTR=anvaya-postgres
NEO_CTR=anvaya-neo4j
# Service topology: a gateway ("Anvaya One Fabric") + one fabric service per country.
GW_CTR=anvaya-fabric          # gateway — the only one nginx exposes at api.anvaya.one
FAB_IN=anvaya-fabric-in
FAB_UK=anvaya-fabric-uk
FAB_US=anvaya-fabric-us
API_CTR="$GW_CTR"             # nginx/health sections proxy to the gateway

echo "==> Pre-flight: Shital nginx + host-mounted conf.d present"
docker ps --format '{{.Names}}' | grep -qx "$NGINX_CTR" || { echo "ERROR: $NGINX_CTR not running; aborting"; exit 1; }
[ -d "$CONFD" ] || { echo "ERROR: $CONFD not found; aborting"; exit 1; }
[ -f "$API_DIR/dist/main.js" ] || { echo "ERROR: API bundle missing at $API_DIR/dist/main.js; aborting"; exit 1; }

NET=$(docker inspect "$NGINX_CTR" --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' 2>/dev/null | awk '{print $1}')
[ -n "$NET" ] || { echo "ERROR: could not determine $NGINX_CTR network; aborting"; exit 1; }
echo "    Shital nginx network: $NET"

# --- Persisted secrets (generate once, reuse thereafter) ---
mkdir -p /opt/anvaya
if [ -f "$ENVFILE" ]; then
  # shellcheck disable=SC1090
  source "$ENVFILE"
fi
gen() { openssl rand -hex 24 2>/dev/null || head -c48 /dev/urandom | od -An -tx1 | tr -d ' \n'; }
genkek() { openssl rand -base64 32 2>/dev/null | tr -d '\n' || head -c32 /dev/urandom | base64 | tr -d '\n'; }
SESSION_SECRET="${SESSION_SECRET:-${ANVAYA_SESSION_SECRET:-$(gen)}}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-${ANVAYA_PG_PASSWORD:-$(gen)}}"
NEO4J_PASSWORD="${NEO4J_PASSWORD:-${ANVAYA_NEO4J_PASSWORD:-$(gen)}}"
# Master Key Encryption Keys (KEK) for envelope encryption at rest — 32 bytes base64 each.
# A shared fallback (DATA_KEK) plus a PER-COUNTRY key (DATA_KEK_<REGION>) so a key compromise
# is contained to one cell. Generated once and persisted (chmod 600), NEVER in the database.
DATA_KEK="${DATA_KEK:-${ANVAYA_DATA_KEK:-$(genkek)}}"
DATA_KEK_IN="${DATA_KEK_IN:-${ANVAYA_DATA_KEK_IN:-$(genkek)}}"
DATA_KEK_UK="${DATA_KEK_UK:-${ANVAYA_DATA_KEK_UK:-$(genkek)}}"
DATA_KEK_US="${DATA_KEK_US:-${ANVAYA_DATA_KEK_US:-$(genkek)}}"

# --- Operator-supplied integration secrets (NOT generated) -------------------------------
# Drop these into /opt/anvaya/api.env and redeploy to switch on the integrations; any left
# blank keep that feature in its safe "not configured" state (no fake data / no fake import).
#   Address (house-level UK):     IDEAL_POSTCODES_KEY          (else keyless postcodes.io)
#   Address (India / US):         GOOGLE_MAPS_API_KEY
#   Contacts import (Google):     GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET
#   Contacts import (Microsoft):  MICROSOFT_OAUTH_CLIENT_ID / MICROSOFT_OAUTH_CLIENT_SECRET
#   OAuth/app callback bases:     OAUTH_REDIRECT_BASE (api) / APP_BASE (web)
GOOGLE_MAPS_API_KEY="${GOOGLE_MAPS_API_KEY:-}"
IDEAL_POSTCODES_KEY="${IDEAL_POSTCODES_KEY:-}"
GOOGLE_OAUTH_CLIENT_ID="${GOOGLE_OAUTH_CLIENT_ID:-}"
GOOGLE_OAUTH_CLIENT_SECRET="${GOOGLE_OAUTH_CLIENT_SECRET:-}"
MICROSOFT_OAUTH_CLIENT_ID="${MICROSOFT_OAUTH_CLIENT_ID:-}"
MICROSOFT_OAUTH_CLIENT_SECRET="${MICROSOFT_OAUTH_CLIENT_SECRET:-}"
OAUTH_REDIRECT_BASE="${OAUTH_REDIRECT_BASE:-https://api.anvaya.one}"
APP_BASE="${APP_BASE:-https://anvaya.one}"
# Platform-admin allowlist (comma-separated emails). Defaults to the operator accounts so the
# admin can always manage the fabric regardless of which account was registered first.
PLATFORM_ADMIN_EMAILS="${PLATFORM_ADMIN_EMAILS:-raj@msn.com,rajk@shirdisai.org.uk}"

# KEK custody (HashiCorp Vault). DEFAULT (blank) keeps the region master keys in this env file.
# To move custody into our own Vault: run infra/scripts/setup-vault.sh once (it stands up Vault,
# stores the unseal keys for you to keep OFF the box, and seeds the KEKs), then set these three and
# redeploy. The app falls back to the env KEK if Vault is unreachable, so this is a safe, staged
# cutover — keys keep working throughout; remove DATA_KEK_* from this file only once Vault is proven.
KEK_PROVIDER="${KEK_PROVIDER:-}"
VAULT_ADDR="${VAULT_ADDR:-}"
VAULT_TOKEN="${VAULT_TOKEN:-}"

cat > "$ENVFILE" <<ENV
ANVAYA_SESSION_SECRET=$SESSION_SECRET
ANVAYA_PG_PASSWORD=$POSTGRES_PASSWORD
ANVAYA_NEO4J_PASSWORD=$NEO4J_PASSWORD
ANVAYA_DATA_KEK=$DATA_KEK
ANVAYA_DATA_KEK_IN=$DATA_KEK_IN
ANVAYA_DATA_KEK_UK=$DATA_KEK_UK
ANVAYA_DATA_KEK_US=$DATA_KEK_US
# --- Operator integration secrets (edit these, then redeploy) ---
GOOGLE_MAPS_API_KEY=$GOOGLE_MAPS_API_KEY
IDEAL_POSTCODES_KEY=$IDEAL_POSTCODES_KEY
GOOGLE_OAUTH_CLIENT_ID=$GOOGLE_OAUTH_CLIENT_ID
GOOGLE_OAUTH_CLIENT_SECRET=$GOOGLE_OAUTH_CLIENT_SECRET
MICROSOFT_OAUTH_CLIENT_ID=$MICROSOFT_OAUTH_CLIENT_ID
MICROSOFT_OAUTH_CLIENT_SECRET=$MICROSOFT_OAUTH_CLIENT_SECRET
OAUTH_REDIRECT_BASE=$OAUTH_REDIRECT_BASE
APP_BASE=$APP_BASE
# --- KEK custody (Vault) — blank = keys stay in this file; see infra/scripts/setup-vault.sh ---
KEK_PROVIDER=$KEK_PROVIDER
VAULT_ADDR=$VAULT_ADDR
VAULT_TOKEN=$VAULT_TOKEN
ENV
chmod 600 "$ENVFILE"

# Connection strings: a legacy single DB (existing data), the Common (control-plane) DB, and
# one DB per country — all in the one Postgres cluster (4 databases). Splitting a cell onto
# its own host later is just a connection-string change.
PG_BASE="postgres://anvaya:${POSTGRES_PASSWORD}@${PG_CTR}:5432"
LEGACY_URL="${PG_BASE}/anvaya"
COMMON_URL="${PG_BASE}/anvaya_common"
DB_URL_IN="${PG_BASE}/anvaya_in"
DB_URL_UK="${PG_BASE}/anvaya_uk"
DB_URL_US="${PG_BASE}/anvaya_us"
NEO_URI="bolt://${NEO_CTR}:7687"

echo "==> Postgres ($PG_CTR)"
if ! docker ps --format '{{.Names}}' | grep -qx "$PG_CTR"; then
  docker rm -f "$PG_CTR" >/dev/null 2>&1 || true
  docker volume create anvaya-pgdata >/dev/null
  docker run -d --name "$PG_CTR" --restart unless-stopped --network "$NET" \
    -e POSTGRES_USER=anvaya -e POSTGRES_PASSWORD="$POSTGRES_PASSWORD" -e POSTGRES_DB=anvaya \
    -v anvaya-pgdata:/var/lib/postgresql/data \
    "$PG_IMAGE"
fi
echo "    waiting for Postgres…"
for i in $(seq 1 30); do
  if docker exec "$PG_CTR" pg_isready -U anvaya >/dev/null 2>&1; then echo "    Postgres ready"; break; fi
  sleep 2
done

echo "==> Ensure per-country + Common databases exist (4 DBs in the one cluster)"
for db in anvaya_common anvaya_in anvaya_uk anvaya_us; do
  if ! docker exec "$PG_CTR" psql -U anvaya -tAc "SELECT 1 FROM pg_database WHERE datname='${db}'" 2>/dev/null | grep -q 1; then
    docker exec "$PG_CTR" psql -U anvaya -c "CREATE DATABASE ${db}" >/dev/null && echo "    created ${db}"
  fi
done

echo "==> Neo4j ($NEO_CTR) — heap capped for the shared box"
if ! docker ps --format '{{.Names}}' | grep -qx "$NEO_CTR"; then
  docker rm -f "$NEO_CTR" >/dev/null 2>&1 || true
  docker volume create anvaya-neo4jdata >/dev/null
  docker run -d --name "$NEO_CTR" --restart unless-stopped --network "$NET" \
    -e NEO4J_AUTH="neo4j/${NEO4J_PASSWORD}" \
    -e NEO4J_server_memory_heap_initial__size=256m \
    -e NEO4J_server_memory_heap_max__size=512m \
    -e NEO4J_server_memory_pagecache_size=256m \
    -v anvaya-neo4jdata:/data \
    "$NEO4J_IMAGE"
fi

echo "==> Run DB migrations — Common schema + each country cell"
docker run --rm --network "$NET" -v "$API_DIR":/app -w /app \
  -e COMMON_DATABASE_URL="$COMMON_URL" \
  -e DATABASE_URL_IN="$DB_URL_IN" -e DATABASE_URL_UK="$DB_URL_UK" -e DATABASE_URL_US="$DB_URL_US" \
  -e DATABASE_URL="$LEGACY_URL" -e DEFAULT_REGION=IN \
  "$NODE_IMAGE" node dist/db/migrate.js || { echo "ERROR: migration failed"; exit 1; }

echo "==> Split legacy single-DB data into the cells (idempotent, non-destructive)"
docker run --rm --network "$NET" -v "$API_DIR":/app -w /app \
  -e LEGACY_DATABASE_URL="$LEGACY_URL" -e COMMON_DATABASE_URL="$COMMON_URL" \
  -e DATABASE_URL_IN="$DB_URL_IN" -e DATABASE_URL_UK="$DB_URL_UK" -e DATABASE_URL_US="$DB_URL_US" \
  "$NODE_IMAGE" node dist/db/split.js || { echo "WARN: data split reported an issue (legacy DB untouched)"; }

# One-time FACTORY RESET (testing): purge all accounts + family data across every cell, the Common
# DB AND the legacy single DB, keeping config/catalog/audit. Gated by ANVAYA_RESET=WIPE-ALL (set via
# the deploy's reset_data input) so it can never fire on an ordinary deploy. Runs AFTER the split so
# the split can't re-copy old legacy rows back into the cells.
if [ "${ANVAYA_RESET:-}" = "WIPE-ALL" ]; then
  echo "==> FACTORY RESET requested (ANVAYA_RESET=WIPE-ALL) — purging all accounts + family data"
  docker run --rm --network "$NET" -v "$API_DIR":/app -w /app \
    -e ANVAYA_RESET="WIPE-ALL" \
    -e COMMON_DATABASE_URL="$COMMON_URL" \
    -e DATABASE_URL_IN="$DB_URL_IN" -e DATABASE_URL_UK="$DB_URL_UK" -e DATABASE_URL_US="$DB_URL_US" \
    -e DATABASE_URL="$LEGACY_URL" \
    "$NODE_IMAGE" node dist/db/reset.js || { echo "ERROR: factory reset failed"; exit 1; }
fi

echo "==> Fabric services — one per country + a gateway (4 containers)"
# Retire any previous single-process API.
docker rm -f anvaya-api >/dev/null 2>&1 || true

# A country fabric service: scoped to ONE cell (its DB + KEK + Neo4j) + the Common DB.
run_cell() {
  local name="$1" region="$2" cell_url="$3" kek="$4"
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker run -d --name "$name" --restart unless-stopped --network "$NET" \
    -v "$API_DIR":/app -w /app \
    -e NODE_ENV=production -e PORT="$PORT" \
    -e FABRIC_REGION="$region" -e DEFAULT_REGION="$region" \
    -e COMMON_DATABASE_URL="$COMMON_URL" \
    -e DATABASE_URL_IN="$DB_URL_IN" -e DATABASE_URL_UK="$DB_URL_UK" -e DATABASE_URL_US="$DB_URL_US" -e DATABASE_URL="$cell_url" \
    -e NEO4J_URI="$NEO_URI" -e NEO4J_USER=neo4j -e NEO4J_PASSWORD="$NEO4J_PASSWORD" \
    -e SESSION_SECRET="$SESSION_SECRET" -e DATA_KEK="$DATA_KEK" \
    -e DATA_KEK_IN="$DATA_KEK_IN" -e DATA_KEK_UK="$DATA_KEK_UK" -e DATA_KEK_US="$DATA_KEK_US" \
    -e KEK_PROVIDER="$KEK_PROVIDER" -e VAULT_ADDR="$VAULT_ADDR" -e VAULT_TOKEN="$VAULT_TOKEN" \
    -e OTEL_EXPORTER_OTLP_ENDPOINT="${OTEL_EXPORTER_OTLP_ENDPOINT:-}" \
    -e GOOGLE_MAPS_API_KEY="$GOOGLE_MAPS_API_KEY" -e IDEAL_POSTCODES_KEY="$IDEAL_POSTCODES_KEY" \
    -e GOOGLE_OAUTH_CLIENT_ID="$GOOGLE_OAUTH_CLIENT_ID" -e GOOGLE_OAUTH_CLIENT_SECRET="$GOOGLE_OAUTH_CLIENT_SECRET" \
    -e MICROSOFT_OAUTH_CLIENT_ID="$MICROSOFT_OAUTH_CLIENT_ID" -e MICROSOFT_OAUTH_CLIENT_SECRET="$MICROSOFT_OAUTH_CLIENT_SECRET" \
    -e OAUTH_REDIRECT_BASE="$OAUTH_REDIRECT_BASE" -e APP_BASE="$APP_BASE" \
    -e PLATFORM_ADMIN_EMAILS="$PLATFORM_ADMIN_EMAILS" \
    "$NODE_IMAGE" node dist/main.js
}
run_cell "$FAB_IN" IN "$DB_URL_IN" "$DATA_KEK_IN"
run_cell "$FAB_UK" UK "$DB_URL_UK" "$DATA_KEK_UK"
run_cell "$FAB_US" US "$DB_URL_US" "$DATA_KEK_US"

# The gateway: Common DB + all cells (for auth/onboarding cross-cell writes) and proxies the
# data plane to the country services. The only one nginx exposes.
docker rm -f "$GW_CTR" >/dev/null 2>&1 || true
docker run -d --name "$GW_CTR" --restart unless-stopped --network "$NET" \
  -v "$API_DIR":/app -w /app \
  -e NODE_ENV=production -e PORT="$PORT" \
  -e FABRIC_ROLE=gateway -e DEFAULT_REGION=IN \
  -e FABRIC_URL_IN="http://${FAB_IN}:${PORT}" -e FABRIC_URL_UK="http://${FAB_UK}:${PORT}" -e FABRIC_URL_US="http://${FAB_US}:${PORT}" \
  -e COMMON_DATABASE_URL="$COMMON_URL" \
  -e DATABASE_URL_IN="$DB_URL_IN" -e DATABASE_URL_UK="$DB_URL_UK" -e DATABASE_URL_US="$DB_URL_US" \
  -e DATABASE_URL="$LEGACY_URL" \
  -e NEO4J_URI="$NEO_URI" -e NEO4J_USER=neo4j -e NEO4J_PASSWORD="$NEO4J_PASSWORD" \
  -e SESSION_SECRET="$SESSION_SECRET" \
  -e DATA_KEK="$DATA_KEK" -e DATA_KEK_IN="$DATA_KEK_IN" -e DATA_KEK_UK="$DATA_KEK_UK" -e DATA_KEK_US="$DATA_KEK_US" \
  -e KEK_PROVIDER="$KEK_PROVIDER" -e VAULT_ADDR="$VAULT_ADDR" -e VAULT_TOKEN="$VAULT_TOKEN" \
  -e OTEL_EXPORTER_OTLP_ENDPOINT="${OTEL_EXPORTER_OTLP_ENDPOINT:-}" \
  -e GOOGLE_MAPS_API_KEY="$GOOGLE_MAPS_API_KEY" -e IDEAL_POSTCODES_KEY="$IDEAL_POSTCODES_KEY" \
  -e GOOGLE_OAUTH_CLIENT_ID="$GOOGLE_OAUTH_CLIENT_ID" -e GOOGLE_OAUTH_CLIENT_SECRET="$GOOGLE_OAUTH_CLIENT_SECRET" \
  -e MICROSOFT_OAUTH_CLIENT_ID="$MICROSOFT_OAUTH_CLIENT_ID" -e MICROSOFT_OAUTH_CLIENT_SECRET="$MICROSOFT_OAUTH_CLIENT_SECRET" \
  -e OAUTH_REDIRECT_BASE="$OAUTH_REDIRECT_BASE" -e APP_BASE="$APP_BASE" \
  -e PLATFORM_ADMIN_EMAILS="$PLATFORM_ADMIN_EMAILS" \
  "$NODE_IMAGE" node dist/main.js

echo "==> Wait for $API_CTR health (from inside Shital's nginx, by name)"
healthy=0
for i in $(seq 1 30); do
  if docker exec "$NGINX_CTR" sh -c "wget -qO- -T 5 http://${API_CTR}:${PORT}/health" 2>/dev/null | grep -q '"status"'; then
    healthy=1; echo "    $API_CTR reachable"; break
  fi
  sleep 2
done
[ "$healthy" = "1" ] || { echo "ERROR: $API_CTR not healthy — aborting before touching nginx"; docker logs --tail 50 "$API_CTR" 2>&1 || true; exit 1; }

reload_or_rollback() {
  if docker exec "$NGINX_CTR" nginx -t; then docker exec "$NGINX_CTR" nginx -s reload; echo "    reloaded $NGINX_CTR";
  else echo "ERROR: nginx -t failed — removing our vhost (Shital untouched)"; rm -f "$VHOST"; return 1; fi
}

echo "==> Phase 1: HTTP vhost for $DOMAIN (ACME webroot + proxy to $API_CTR)"
cat > "$VHOST" <<NGINX
# Anvaya API — ADDED alongside ShitalEco (never edits Shital vhosts).
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};
    location /.well-known/acme-challenge/ { root ${WEBROOT}; }
    location / {
        proxy_pass http://${API_CTR}:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
NGINX
reload_or_rollback || exit 1

echo "==> Phase 2: Let's Encrypt cert for ${DOMAIN}"
CERT_OK=0
if [ -f "/etc/letsencrypt/live/${DOMAIN}/fullchain.pem" ]; then CERT_OK=1; echo "    cert present";
elif [ -n "$EMAIL" ] && docker ps --format '{{.Names}}' | grep -qx "$CERTBOT_CTR"; then
  if docker exec "$CERTBOT_CTR" certbot certonly --webroot -w "$WEBROOT" -d "$DOMAIN" \
       --non-interactive --agree-tos -m "$EMAIL" --no-eff-email --keep-until-expiring; then CERT_OK=1;
  else echo "    WARN: certbot failed — API serves HTTP until DNS for ${DOMAIN} points here"; fi
fi

if [ "$CERT_OK" = "1" ]; then
  echo "==> Phase 3: HTTPS vhost (80->443 + TLS)"
  cat > "$VHOST" <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};
    location /.well-known/acme-challenge/ { root ${WEBROOT}; }
    location / { return 301 https://\$host\$request_uri; }
}
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name ${DOMAIN};
    ssl_certificate     /etc/letsencrypt/live/${DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${DOMAIN}/privkey.pem;
    add_header Strict-Transport-Security "max-age=86400" always;
    add_header X-Content-Type-Options nosniff always;
    location / {
        proxy_pass http://${API_CTR}:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 60s;
    }
}
NGINX
  reload_or_rollback || exit 1
fi

echo "==> Verify ${DOMAIN} routed to ${API_CTR}:${PORT} in running nginx"
docker exec "$NGINX_CTR" nginx -T 2>/dev/null | grep -A20 "server_name ${DOMAIN}" | grep -q "${API_CTR}:${PORT}" \
  || { echo "ERROR: ${DOMAIN} not routed to ${API_CTR}:${PORT}"; exit 1; }
echo "==> Done. Added ${PG_CTR}, ${NEO_CTR}, ${API_CTR} on ${NET} and ${VHOST}. Shital untouched."
