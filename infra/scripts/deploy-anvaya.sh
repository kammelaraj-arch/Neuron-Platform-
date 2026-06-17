#!/usr/bin/env bash
# Deploy Anvaya ALONGSIDE ShitalEco on the shared server — WITHOUT touching any
# Shital config. Discovered topology (read-only inspection):
#   * ShitalEco runs in Docker; container `shitaleco-nginx-1` publishes :80/:443.
#   * That container loads vhosts from the HOST dir /opt/shitaleco/nginx/conf.d
#     (bind-mounted; nginx.conf does `include /etc/nginx/conf.d/*.conf`).
#   * Host services are reached from the container via the docker0 gateway 172.17.0.1
#     (precedent: the old neuron.shital.org.uk vhost proxied to 172.17.0.1:<port>).
#   * Certs: /etc/letsencrypt/live/<domain>/ ; issued via the running certbot
#     container using the /var/www/certbot webroot.
#
# Strategy (pure ADD — never edits/removes any Shital file):
#   1. Run the prebuilt standalone app on the host via PM2, bound to 172.17.0.1:3000.
#   2. Add ONE file /opt/shitaleco/nginx/conf.d/anvaya.conf proxying anvaya.one -> app.
#   3. Reload the container's nginx — GATED by `nginx -t`, so a bad anvaya.conf is
#      rejected and Shital keeps serving on its current config (zero risk to Shital).
#   4. Mint a Let's Encrypt cert for anvaya.one via the certbot container, then swap
#      the vhost to HTTPS (80->443 redirect + TLS). If the cert can't be issued
#      (e.g. DNS not yet pointing here), anvaya.one still serves over HTTP.
set -euo pipefail

APP_DIR=/var/www/anvaya
PORT=3000
# GW is determined AFTER we confirm the nginx container exists (see below): it must
# be the gateway THAT container uses to reach the host, not docker0.
DOMAIN=anvaya.one
CONFD=/opt/shitaleco/nginx/conf.d
NGINX_CTR=shitaleco-nginx-1
CERTBOT_CTR=shitaleco-certbot-1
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

# The nginx container reaches host services via ITS network's gateway (a container
# on a user-defined bridge cannot reach docker0's 172.17.0.1). Ask the container
# for its default-route gateway; that IS the host's address on that bridge.
GW=$(docker exec "$NGINX_CTR" sh -c "ip -4 route show default 2>/dev/null | awk '{print \$3; exit}'" 2>/dev/null)
[ -z "$GW" ] && GW=$(docker inspect "$NGINX_CTR" --format '{{range .NetworkSettings.Networks}}{{.Gateway}} {{end}}' 2>/dev/null | awk '{print $1}')
[ -z "$GW" ] && GW=172.17.0.1
echo "    nginx container reaches host via gateway: $GW"

echo "==> Node.js 20 (only to RUN the prebuilt standalone app)"
if ! node -v 2>/dev/null | grep -q '^v20'; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs -o Dpkg::Options::="--force-overwrite"
fi
command -v pm2 >/dev/null 2>&1 || npm install -g pm2

echo "==> Start the app via PM2 (bound to ${GW}:${PORT})"
mkdir -p /var/log/pm2
cd "$APP_DIR"
# Recreate from the ecosystem file so env changes (e.g. HOSTNAME bind) always apply
# — `reload --update-env` would keep a previously-started process's old env.
pm2 delete anvaya-web 2>/dev/null || true
pm2 start infra/pm2/ecosystem.config.cjs
pm2 save || true

echo "==> Wait for app health (host loopback)"
healthy=0
for i in $(seq 1 12); do
  code=$(curl -s -o /dev/null -w '%{http_code}' -m 5 "http://127.0.0.1:${PORT}/api/health" || echo 000)
  [ "$code" = "200" ] && { healthy=1; echo "app healthy on 127.0.0.1:${PORT}"; break; }
  sleep 3
done
[ "$healthy" = "1" ] || { echo "ERROR: app not healthy"; pm2 logs anvaya-web --lines 40 --nostream || true; exit 1; }

echo "==> Confirm the nginx CONTAINER can reach the app at ${GW}:${PORT}"
# busybox wget ships in nginx:alpine. This proves the proxy_pass target is reachable
# from inside the container BEFORE we wire it up (the docker0-vs-bridge gap that
# produced the blank screen would fail here).
if ! docker exec "$NGINX_CTR" sh -c "wget -qO- -T 5 http://${GW}:${PORT}/api/health" | grep -q '"status"'; then
  echo "ERROR: nginx container cannot reach app at ${GW}:${PORT} — aborting before touching Shital nginx"
  exit 1
fi
echo "    container -> app reachable"

# Validate INSIDE the container, then reload ONLY if the whole config (Shital's +
# ours) is valid. On failure, pull our file so Shital's next reload stays clean.
reload_or_rollback() {
  if docker exec "$NGINX_CTR" nginx -t; then
    docker exec "$NGINX_CTR" nginx -s reload
    echo "    reloaded $NGINX_CTR"
  else
    echo "ERROR: nginx -t failed in $NGINX_CTR — NOT reloading; removing our vhost (Shital untouched)"
    rm -f "$VHOST"
    return 1
  fi
}

echo "==> Phase 1: install HTTP anvaya.conf (ACME webroot + proxy to app)"
cat > "$VHOST" <<NGINX
# Anvaya ops portal — ADDED alongside ShitalEco (never edits Shital vhosts).
# anvaya.one -> host app on ${GW}:${PORT} (via docker0 gateway).
server {
    listen 80;
    listen [::]:80;
    server_name anvaya.one www.anvaya.one;
    location /.well-known/acme-challenge/ { root ${WEBROOT}; }
    location / {
        proxy_pass http://${GW}:${PORT};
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
    echo "    (check: A @ -> this server, and remove GoDaddy apex parking)"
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
        proxy_pass http://${GW}:${PORT};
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

echo "==> Verify anvaya.one is loaded in the running Shital nginx and routes to the app"
docker exec "$NGINX_CTR" nginx -T 2>/dev/null \
  | grep -A30 'server_name anvaya.one' | grep -q "${GW}:${PORT}" \
  && echo "VERIFIED: anvaya.one -> ${GW}:${PORT} in running $NGINX_CTR"

echo "==> Done. Shital config was never edited; only $VHOST was added."
