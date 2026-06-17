#!/usr/bin/env bash
# One-time server setup for Anvaya on the SHARED ShitalEco server (Ubuntu 22.04).
# SAFE on a shared host: additive only. It does NOT upgrade other packages, does
# NOT remove the nginx default site, and does NOT force-enable the firewall — so
# ShitalEco is never touched. Installs Node 20, pnpm 9, PM2, and the Anvaya nginx
# vhosts (ShitalEco's own vhost/site is left exactly as-is).
#
# Usage (as root or with sudo):
#   bash infra/scripts/server-setup.sh

set -euo pipefail

echo "==> Updating apt package lists (no upgrade — shared host)"
apt-get update -y

echo "==> Installing Anvaya dependencies (additive; existing packages untouched)"
apt-get install -y curl git unzip build-essential nginx certbot python3-certbot-nginx

# ---- Node.js 20 via NodeSource ----
echo "==> Installing Node.js 20"
if ! node -v 2>/dev/null | grep -q '^v20'; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  # Some hosts carry Ubuntu's libnode-dev (Node 12), which ships
  # /usr/include/node/common.gypi and collides with NodeSource's nodejs package.
  # Force-overwrite the colliding header (harmless) so the install completes.
  apt-get install -y nodejs -o Dpkg::Options::="--force-overwrite"
fi

# ---- pnpm ----
echo "==> Installing pnpm 9"
corepack enable
corepack prepare pnpm@9.15.0 --activate

# ---- PM2 ----
echo "==> Installing PM2"
npm install -g pm2
# boot-persistence is best-effort; never fail provisioning on it (we run pm2 as root)
pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true
systemctl enable pm2-root >/dev/null 2>&1 || true

# ---- App directory ----
echo "==> Creating /var/www/anvaya"
mkdir -p /var/www/anvaya /var/log/pm2
chown -R www-data:www-data /var/www/anvaya /var/log/pm2

# ---- nginx ----
# Installs shared snippets + one vhost per anvaya.one subdomain. ShitalEco's own
# vhost is never touched. Reserved subdomains return 503 until their app is deployed.
echo "==> Configuring nginx"
NGINX_SRC="$(dirname "$0")/../nginx"
mkdir -p /etc/nginx/snippets /var/www/certbot
cp "$NGINX_SRC"/snippets/*.conf /etc/nginx/snippets/

# Bootstrap self-signed cert so `nginx -t` passes before Let's Encrypt issuance.
# certbot --nginx replaces these paths with real certs in place.
mkdir -p /etc/ssl/anvaya
if [ ! -f /etc/ssl/anvaya/bootstrap.crt ]; then
  echo "==> Minting bootstrap self-signed certificate"
  openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
    -keyout /etc/ssl/anvaya/bootstrap.key \
    -out /etc/ssl/anvaya/bootstrap.crt \
    -subj "/CN=anvaya.one" \
    -addext "subjectAltName=DNS:anvaya.one,DNS:www.anvaya.one,DNS:dev.anvaya.one,DNS:app.anvaya.one,DNS:admin.anvaya.one,DNS:admin.dev.anvaya.one,DNS:api.anvaya.one,DNS:api.dev.anvaya.one,DNS:fabric.anvaya.one"
fi
# Install vhosts where the RUNNING nginx actually includes them. Ubuntu's stock
# nginx.conf includes BOTH conf.d/*.conf and sites-enabled/*; custom setups (e.g.
# ShitalEco's) commonly include ONLY conf.d. Installing into conf.d is the portable
# choice. Remove any stale sites-enabled/available copies from earlier runs so the
# same server blocks aren't defined twice (which would fail `nginx -t`).
mkdir -p /etc/nginx/conf.d
for vhost in "$NGINX_SRC"/*.conf; do
  base="$(basename "$vhost")"          # e.g. anvaya.one.conf
  name="${base%.conf}"
  cp "$vhost" "/etc/nginx/conf.d/anvaya-$base"
  rm -f "/etc/nginx/sites-enabled/$name" "/etc/nginx/sites-available/$name"
  echo "    installed /etc/nginx/conf.d/anvaya-$base"
done
# NOTE: ShitalEco's own config/site is never touched. Our server blocks match by
# server_name (anvaya.one etc.), taking precedence for those hostnames only.
nginx -t && { systemctl reload nginx || systemctl restart nginx; }

# ---- Firewall (shared host: only add rules if ufw is already active; never enable it) ----
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  echo "==> ufw is active — ensuring SSH + HTTP/HTTPS are allowed"
  ufw allow OpenSSH || true
  ufw allow 'Nginx Full' || true
else
  echo "==> ufw not active — leaving firewall as-is (not enabling on a shared host)"
fi

echo "==> Server setup complete."
echo ""
echo "Next steps:"
echo "  1. Clone repo: git clone https://github.com/kammelaraj-arch/Anvaya /var/www/anvaya"
echo "  2. Deploy:     bash /var/www/anvaya/infra/scripts/deploy.sh"
echo "  3. SSL (only -d hosts whose DNS already resolves):"
echo "       certbot --nginx -d anvaya.one -d www.anvaya.one \\"
echo "         -d dev.anvaya.one -d app.anvaya.one \\"
echo "         -d admin.anvaya.one -d admin.dev.anvaya.one \\"
echo "         -d api.anvaya.one -d api.dev.anvaya.one -d fabric.anvaya.one"
echo "  See docs/environments-and-domains.md for the full subdomain/port/DNS map."
