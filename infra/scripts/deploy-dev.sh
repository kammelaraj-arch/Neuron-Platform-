#!/usr/bin/env bash
# DEV / STAGING deploy — add-only, ALONGSIDE prod + ShitalEco. Runs `main` as a SEPARATE,
# lightweight stack so you can test before promoting to prod:
#   * anvaya-web-dev   — the Next app (built against https://api.dev.anvaya.one)
#   * anvaya-fabric-dev — the API in MONO mode (ONE process serving all regions — light on the box)
#   * DEV databases (anvaya_dev_common/in/uk/us) in the existing Postgres — prod data untouched
#   * vhosts dev.anvaya.one + api.dev.anvaya.one added to Shital's nginx conf.d (gated by `nginx -t`)
# NEVER touches prod containers (anvaya-web / anvaya-fabric*), prod databases, or any Shital config.
# Reuses the persisted secrets in /opt/anvaya/api.env (same SESSION_SECRET/KEKs as prod is fine for
# a same-box dev; data is isolated by separate databases).
set -euo pipefail

WEB_DIR=/var/www/anvaya-dev          # dev web bundle (built with the dev API URL)
API_DIR=/var/www/anvaya-api-dev      # SEPARATE dev API bundle — never the prod-mounted dir
CONFD=/opt/shitaleco/nginx/conf.d
NGINX_CTR=shitaleco-nginx-1
CERTBOT_CTR=shitaleco-certbot-1
NODE_IMAGE=node:20-bookworm-slim
WEBROOT=/var/www/certbot
ENVFILE=/opt/anvaya/api.env
EMAIL="${CERTBOT_EMAIL:-rajk@shirdisai.org.uk}"

PG_CTR=anvaya-postgres
NEO_CTR=anvaya-neo4j
WEB_CTR=anvaya-web-dev
API_CTR=anvaya-fabric-dev
WEB_PORT=3000
API_PORT=4000
WEB_DOMAIN=dev.anvaya.one
API_DOMAIN=api.dev.anvaya.one

echo "==> Pre-flight"
docker ps --format '{{.Names}}' | grep -qx "$NGINX_CTR" || { echo "ERROR: $NGINX_CTR not running"; exit 1; }
docker ps --format '{{.Names}}' | grep -qx "$PG_CTR" || { echo "ERROR: $PG_CTR (prod Postgres) not running — run the prod API deploy first"; exit 1; }
[ -f "$API_DIR/dist/main.js" ] || { echo "ERROR: API bundle missing at $API_DIR"; exit 1; }
[ -f "$WEB_DIR/apps/web/server.js" ] || { echo "ERROR: dev web bundle missing at $WEB_DIR"; exit 1; }
[ -f "$ENVFILE" ] || { echo "ERROR: $ENVFILE missing — run the prod API deploy first"; exit 1; }
# shellcheck disable=SC1090
source "$ENVFILE"
NET=$(docker inspect "$NGINX_CTR" --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' | awk '{print $1}')
[ -n "$NET" ] || { echo "ERROR: could not determine nginx network"; exit 1; }

PG_BASE="postgres://anvaya:${ANVAYA_PG_PASSWORD}@${PG_CTR}:5432"
COMMON_URL="${PG_BASE}/anvaya_dev_common"; DB_IN="${PG_BASE}/anvaya_dev_in"; DB_UK="${PG_BASE}/anvaya_dev_uk"; DB_US="${PG_BASE}/anvaya_dev_us"

echo "==> Ensure dev databases exist (isolated from prod)"
for db in anvaya_dev_common anvaya_dev_in anvaya_dev_uk anvaya_dev_us; do
  if ! docker exec "$PG_CTR" psql -U anvaya -tAc "SELECT 1 FROM pg_database WHERE datname='${db}'" 2>/dev/null | grep -q 1; then
    docker exec "$PG_CTR" psql -U anvaya -c "CREATE DATABASE ${db}" >/dev/null && echo "    created ${db}"
  fi
done

echo "==> Migrate dev databases"
docker run --rm --network "$NET" -v "$API_DIR":/app -w /app \
  -e COMMON_DATABASE_URL="$COMMON_URL" -e DATABASE_URL_IN="$DB_IN" -e DATABASE_URL_UK="$DB_UK" -e DATABASE_URL_US="$DB_US" -e DATABASE_URL="$DB_IN" \
  "$NODE_IMAGE" node dist/db/migrate.js || echo "    (migrate best-effort)"

echo "==> API (mono) $API_CTR"
docker rm -f "$API_CTR" >/dev/null 2>&1 || true
docker run -d --name "$API_CTR" --restart unless-stopped --network "$NET" -v "$API_DIR":/app -w /app \
  -e NODE_ENV=production -e PORT="$API_PORT" -e DEFAULT_REGION=IN \
  -e COMMON_DATABASE_URL="$COMMON_URL" -e DATABASE_URL_IN="$DB_IN" -e DATABASE_URL_UK="$DB_UK" -e DATABASE_URL_US="$DB_US" -e DATABASE_URL="$DB_IN" \
  -e NEO4J_URI="bolt://${NEO_CTR}:7687" -e NEO4J_USER=neo4j -e NEO4J_PASSWORD="${ANVAYA_NEO4J_PASSWORD}" \
  -e SESSION_SECRET="${ANVAYA_SESSION_SECRET}" \
  -e DATA_KEK="${ANVAYA_DATA_KEK}" -e DATA_KEK_IN="${ANVAYA_DATA_KEK_IN}" -e DATA_KEK_UK="${ANVAYA_DATA_KEK_UK}" -e DATA_KEK_US="${ANVAYA_DATA_KEK_US}" \
  -e APP_BASE="https://${WEB_DOMAIN}" -e OAUTH_REDIRECT_BASE="https://${API_DOMAIN}" \
  -e PLATFORM_ADMIN_EMAILS="${PLATFORM_ADMIN_EMAILS:-raj@msn.com,rajk@shirdisai.org.uk}" \
  "$NODE_IMAGE" node dist/main.js

echo "==> Web $WEB_CTR"
docker rm -f "$WEB_CTR" >/dev/null 2>&1 || true
docker run -d --name "$WEB_CTR" --restart unless-stopped --network "$NET" -v "$WEB_DIR":/app -w /app/apps/web \
  -e NODE_ENV=production -e PORT="$WEB_PORT" -e HOSTNAME=0.0.0.0 -e NEXT_TELEMETRY_DISABLED=1 \
  "$NODE_IMAGE" node server.js

echo "==> Wait for dev containers to be reachable from nginx"
for ctr in "$API_CTR:$API_PORT/health" "$WEB_CTR:$WEB_PORT/api/health"; do
  ok=0
  for _ in $(seq 1 30); do
    if docker exec "$NGINX_CTR" sh -c "wget -qO- -T 5 http://${ctr}" 2>/dev/null | grep -q '"status"\|ok'; then ok=1; break; fi
    sleep 2
  done
  [ "$ok" = 1 ] && echo "    ${ctr} reachable" || { echo "ERROR: ${ctr} not reachable — aborting before nginx"; docker logs --tail 30 "${ctr%%:*}" 2>&1 || true; exit 1; }
done

echo "==> Add dev vhosts (add-only, gated by nginx -t)"
# Cert-aware vhost: TLS block ONLY when the cert already exists (so a not-yet-issued cert never
# breaks nginx -t); otherwise serve over HTTP so dev is reachable while the cert is pending.
cert_exists() { docker exec "$NGINX_CTR" test -f "/etc/letsencrypt/live/$1/fullchain.pem" 2>/dev/null; }
write_vhost() {
  local domain="$1" target="$2"
  # Preserve the last-good vhost so a failed deploy can be rolled back to it (keeping
  # dev up) rather than deleted (which would drop dev to the default_server cert).
  [ -f "$CONFD/anvaya-${domain}.conf" ] && cp -f "$CONFD/anvaya-${domain}.conf" "$CONFD/anvaya-${domain}.conf.lastgood"
  local proxy="location / { proxy_pass http://${target}; proxy_set_header Host \$host; proxy_set_header X-Real-IP \$remote_addr; proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto \$scheme; }"
  if cert_exists "$domain"; then
    cat > "$CONFD/anvaya-${domain}.conf" <<NGINX
server { listen 80; listen [::]:80; server_name ${domain};
  location /.well-known/acme-challenge/ { root ${WEBROOT}; }
  location / { return 301 https://\$host\$request_uri; } }
server { listen 443 ssl; listen [::]:443 ssl; server_name ${domain};
  ssl_certificate /etc/letsencrypt/live/${domain}/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/${domain}/privkey.pem;
  add_header X-Robots-Tag "noindex, nofollow" always; client_max_body_size 12m;
  ${proxy} }
NGINX
  else
    cat > "$CONFD/anvaya-${domain}.conf" <<NGINX
server { listen 80; listen [::]:80; server_name ${domain};
  location /.well-known/acme-challenge/ { root ${WEBROOT}; }
  add_header X-Robots-Tag "noindex, nofollow" always; client_max_body_size 12m;
  ${proxy} }
NGINX
  fi
}
reload_gated() {
  if docker exec "$NGINX_CTR" nginx -t >/dev/null 2>&1; then docker exec "$NGINX_CTR" nginx -s reload; return 0; fi
  echo "ERROR: nginx -t failed — restoring last-good dev vhosts (or removing if none) so Shital/prod keep serving"
  docker exec "$NGINX_CTR" nginx -t 2>&1 | tail -5 || true
  for d in "$WEB_DOMAIN" "$API_DOMAIN"; do
    if [ -f "$CONFD/anvaya-${d}.conf.lastgood" ]; then
      cp -f "$CONFD/anvaya-${d}.conf.lastgood" "$CONFD/anvaya-${d}.conf"
    else
      rm -f "$CONFD/anvaya-${d}.conf"
    fi
  done
  docker exec "$NGINX_CTR" nginx -s reload || true
  exit 1
}

# 1) HTTP vhosts first (enables the ACME webroot challenge + immediate reachability).
write_vhost "$WEB_DOMAIN" "${WEB_CTR}:${WEB_PORT}"
write_vhost "$API_DOMAIN" "${API_CTR}:${API_PORT}"
reload_gated
# 2) Issue/renew certs via the certbot container (best-effort; needs DNS pointing here).
for d in "$WEB_DOMAIN" "$API_DOMAIN"; do
  cert_exists "$d" || docker exec "$CERTBOT_CTR" certbot certonly --webroot -w "$WEBROOT" -d "$d" --non-interactive --agree-tos -m "$EMAIL" || echo "    cert pending for $d"
done
# 3) Re-write vhosts (now TLS where the cert exists) + reload.
write_vhost "$WEB_DOMAIN" "${WEB_CTR}:${WEB_PORT}"
write_vhost "$API_DOMAIN" "${API_CTR}:${API_PORT}"
reload_gated
cert_exists "$WEB_DOMAIN" && echo "==> dev live: https://${WEB_DOMAIN}" || echo "==> dev live over HTTP (cert pending): http://${WEB_DOMAIN}"
echo "==> Dev deploy complete."
