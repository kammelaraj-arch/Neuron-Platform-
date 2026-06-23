#!/usr/bin/env bash
# Deploy Anvaya ALONGSIDE ShitalEco on the shared server — WITHOUT touching any
# Shital config or container. Topology (discovered by read-only inspection):
#   * ShitalEco runs in Docker; container `shitaleco-nginx-1` publishes :80/:443 and
#     loads vhosts from the HOST dir /opt/shitaleco/nginx/conf.d (bind-mounted;
#     nginx.conf does `include /etc/nginx/conf.d/*.conf`).
#   * That nginx container is attached ONLY to the user-defined network
#     `shitaleco_internal`. It CANNOT reach a host-run service across the bridge
#     (verified: both 172.17.0.1 and 172.18.0.1 host gateways are unreachable from
#     inside it) — so a host PM2 app does not work as a proxy target.
#   * Certs: /etc/letsencrypt/live/<domain>/ ; issued via the running certbot
#     container using the /var/www/certbot webroot.
#
# Strategy (pure ADD — never edits/removes any Shital file or container):
#   1. Run the prebuilt standalone app as OUR OWN container `anvaya-web` attached to
#      `shitaleco_internal` (the same network Shital's nginx uses to reach its own
#      services). Container-to-container on that bridge always works.
#   2. Add ONE file /opt/shitaleco/nginx/conf.d/anvaya.conf proxying anvaya.one ->
#      http://anvaya-web:3000 (Docker embedded DNS resolves the name on the network).
#   3. Reload the container's nginx — GATED by `nginx -t`, so a bad anvaya.conf is
#      rejected and Shital keeps serving on its current config (zero risk to Shital).
#   4. Mint a Let's Encrypt cert for anvaya.one via the certbot container, then swap
#      the vhost to HTTPS (80->443 redirect + TLS). If the cert can't be issued,
#      anvaya.one still serves over HTTP.
set -euo pipefail

APP_DIR=/var/www/anvaya
PORT=3000
DOMAIN=anvaya.one
CONFD=/opt/shitaleco/nginx/conf.d
NGINX_CTR=shitaleco-nginx-1
CERTBOT_CTR=shitaleco-certbot-1
APP_CTR=anvaya-web              # our app container (proxy target by name)
NODE_IMAGE=node:20-bookworm-slim
WEBROOT=/var/www/certbot
# Let's Encrypt registration email (used only for expiry notices). Prefer the
# CERTBOT_EMAIL secret; fall back to the domain owner's address so HTTPS issuance
# never silently no-ops for lack of a secret.
EMAIL="${CERTBOT_EMAIL:-rajk@shirdisai.org.uk}"
VHOST="$CONFD/anvaya.conf"

echo "==> Pre-flight: confirm Shital nginx + host-mounted conf.d are present"
docker ps --format '{{.Names}}' | grep -qx "$NGINX_CTR" \
  || { echo "ERROR: $NGINX_CTR not running — wrong host/topology; aborting (won't guess)"; exit 1; }
[ -d "$CONFD" ] || { echo "ERROR: $CONFD not found; aborting"; exit 1; }

# The network the nginx container is on — we attach our app container to the SAME
# one so nginx can proxy to it by name (container-to-container, always routable).
NET=$(docker inspect "$NGINX_CTR" --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' 2>/dev/null | awk '{print $1}')
[ -n "$NET" ] || { echo "ERROR: could not determine $NGINX_CTR network; aborting"; exit 1; }
echo "    Shital nginx network: $NET"

# Retire any prior host PM2 instance (earlier approach) so it can't hold :3000 or
# confuse diagnostics. Best-effort; pm2 may not be installed.
pm2 delete anvaya-web >/dev/null 2>&1 || true

echo "==> (Re)create app container $APP_CTR on $NET (binds :$PORT inside the network)"
# Run the prebuilt standalone server inside a stock Node image with the deployed
# tree bind-mounted. No build here — the runner already built it.
docker rm -f "$APP_CTR" >/dev/null 2>&1 || true
docker run -d --name "$APP_CTR" --restart unless-stopped \
  --network "$NET" \
  -v "$APP_DIR":/app -w /app \
  -e NODE_ENV=production -e PORT="$PORT" -e HOSTNAME=0.0.0.0 -e NEXT_TELEMETRY_DISABLED=1 \
  "$NODE_IMAGE" node apps/web/server.js

echo "==> Wait for $APP_CTR health (from inside Shital's nginx, by name)"
healthy=0
for i in $(seq 1 20); do
  if docker exec "$NGINX_CTR" sh -c "wget -qO- -T 5 http://${APP_CTR}:${PORT}/api/health" 2>/dev/null | grep -q '"status"'; then
    healthy=1; echo "    $APP_CTR reachable from $NGINX_CTR"; break
  fi
  sleep 3
done
if [ "$healthy" != "1" ]; then
  echo "ERROR: $APP_CTR not reachable from $NGINX_CTR — aborting before touching Shital nginx"
  docker logs --tail 40 "$APP_CTR" 2>&1 || true
  exit 1
fi

# Preserve the last-good vhost so a failed deploy can never take anvaya.one down.
# (A prior outage was caused by deleting anvaya.conf on failure: port 443 then fell
# through to Shital's default_server cert -> ERR_CERT_COMMON_NAME_INVALID.)
VHOST_BAK=""
if [ -f "$VHOST" ]; then
  VHOST_BAK="${VHOST}.lastgood"
  cp -f "$VHOST" "$VHOST_BAK"
  echo "==> Backed up existing vhost -> $VHOST_BAK (restored if this deploy fails nginx -t)"
fi

# Validate INSIDE the container, then reload ONLY if the whole config (Shital's +
# ours) is valid. On failure, RESTORE the last-good vhost (keep anvaya.one up) — or,
# if there was none, remove ours so Shital's next reload stays clean.
reload_or_rollback() {
  if docker exec "$NGINX_CTR" nginx -t; then
    docker exec "$NGINX_CTR" nginx -s reload
    echo "    reloaded $NGINX_CTR"
  else
    if [ -n "$VHOST_BAK" ] && [ -f "$VHOST_BAK" ]; then
      echo "ERROR: nginx -t failed in $NGINX_CTR — restoring last-good vhost so anvaya.one stays up (Shital untouched)"
      cp -f "$VHOST_BAK" "$VHOST"
      docker exec "$NGINX_CTR" nginx -t && docker exec "$NGINX_CTR" nginx -s reload || true
    else
      echo "ERROR: nginx -t failed in $NGINX_CTR — no prior vhost to restore; removing ours (Shital untouched)"
      rm -f "$VHOST"
    fi
    return 1
  fi
}

echo "==> Phase 1: install HTTP anvaya.conf (ACME webroot + proxy to $APP_CTR)"
cat > "$VHOST" <<NGINX
# Anvaya ops portal — ADDED alongside ShitalEco (never edits Shital vhosts).
# anvaya.one -> our container ${APP_CTR}:${PORT} on the ${NET} network.
server {
    listen 80;
    listen [::]:80;
    server_name anvaya.one www.anvaya.one;
    location /.well-known/acme-challenge/ { root ${WEBROOT}; }
    location / {
        proxy_pass http://${APP_CTR}:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
NGINX
reload_or_rollback || exit 1

echo "==> Phase 2: obtain Let's Encrypt cert for ${DOMAIN} via certbot container"
CERT_OK=0
if [ -f "/etc/letsencrypt/live/${DOMAIN}/fullchain.pem" ]; then
  echo "    cert already present"
  CERT_OK=1
elif [ -n "$EMAIL" ] && docker ps --format '{{.Names}}' | grep -qx "$CERTBOT_CTR"; then
  if docker exec "$CERTBOT_CTR" certbot certonly --webroot -w "$WEBROOT" \
       -d "$DOMAIN" -d "www.${DOMAIN}" \
       --non-interactive --agree-tos -m "$EMAIL" --no-eff-email --keep-until-expiring; then
    CERT_OK=1
  else
    echo "    WARN: certbot failed — anvaya.one will serve over HTTP until DNS points here"
  fi
else
  echo "    WARN: no CERTBOT_EMAIL or certbot container — serving HTTP only"
fi

if [ "$CERT_OK" = "1" ]; then
  echo "==> Phase 3: swap to HTTPS vhost (80->443 redirect + TLS)"
  cat > "$VHOST" <<NGINX
# Anvaya ops portal — ADDED alongside ShitalEco (never edits Shital vhosts).
server {
    listen 80;
    listen [::]:80;
    server_name anvaya.one www.anvaya.one;
    location /.well-known/acme-challenge/ { root ${WEBROOT}; }
    location / { return 301 https://\$host\$request_uri; }
}
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name anvaya.one www.anvaya.one;

    ssl_certificate     /etc/letsencrypt/live/${DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${DOMAIN}/privkey.pem;

    add_header Strict-Transport-Security "max-age=86400" always;
    add_header X-Frame-Options DENY always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Robots-Tag "noindex, nofollow" always;

    location / {
        proxy_pass http://${APP_CTR}:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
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

echo "==> Verify anvaya.one is loaded in the running Shital nginx and routes to $APP_CTR"
docker exec "$NGINX_CTR" nginx -T 2>/dev/null \
  | grep -A30 'server_name anvaya.one' | grep -q "${APP_CTR}:${PORT}" \
  || { echo "ERROR: anvaya.one not routed to ${APP_CTR}:${PORT} in running nginx"; exit 1; }
echo "    config route OK: anvaya.one -> ${APP_CTR}:${PORT}"

# End-to-end check with CORRECT TLS SNI (--resolve sets SNI=anvaya.one so nginx
# selects the anvaya 443 vhost; a Host header alone does not). Confirms the real
# page comes back over HTTPS, not Shital and not blank.
if [ -f "/etc/letsencrypt/live/${DOMAIN}/fullchain.pem" ]; then
  # First, validate the served certificate's CN/SAN actually covers anvaya.one — this
  # is the exact failure (ERR_CERT_COMMON_NAME_INVALID) we are guarding against. Pull
  # the leaf cert that 443 presents for SNI=anvaya.one and assert the subject/SAN.
  CERT_TXT=$(echo | openssl s_client -connect 127.0.0.1:443 -servername anvaya.one 2>/dev/null \
               | openssl x509 -noout -subject -ext subjectAltName 2>/dev/null)
  echo "    served cert: ${CERT_TXT//$'\n'/ | }"
  echo "$CERT_TXT" | grep -qi 'anvaya\.one' \
    && echo "VERIFIED: 443 presents a cert for anvaya.one (CN/SAN match)" \
    || { echo "ERROR: 443 cert does NOT cover anvaya.one (would be ERR_CERT_COMMON_NAME_INVALID)"; exit 1; }

  # Then a full TLS-validating fetch (NO -k): the LE chain must verify against the
  # system trust store, proving a real browser would accept it.
  TITLE=$(curl -s -m 10 --resolve "anvaya.one:443:127.0.0.1" "https://anvaya.one/" | grep -o '<title>[^<]*</title>' | head -1)
  echo "    HTTPS title: ${TITLE:-<none>}"
  echo "$TITLE" | grep -qi 'Anvaya' \
    && echo "VERIFIED: https://anvaya.one returns the Anvaya portal (cert-validated, SNI-correct)" \
    || { echo "ERROR: https://anvaya.one did not return the Anvaya page (or cert failed to validate)"; exit 1; }
fi

echo "==> Done. Shital config/containers never edited; only $APP_CTR (on $NET) and $VHOST were added."
