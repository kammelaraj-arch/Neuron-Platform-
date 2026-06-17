#!/usr/bin/env bash
# One-time server setup for Ubuntu 22.04 (Vultr London).
# Installs: Node.js 20, pnpm 9, PM2, nginx, ufw.
#
# Usage (as root or with sudo):
#   bash infra/scripts/server-setup.sh

set -euo pipefail

echo "==> Updating apt"
apt-get update -y && apt-get upgrade -y

echo "==> Installing system dependencies"
apt-get install -y curl git unzip build-essential nginx certbot python3-certbot-nginx ufw

# ---- Node.js 20 via NodeSource ----
echo "==> Installing Node.js 20"
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs

# ---- pnpm ----
echo "==> Installing pnpm 9"
corepack enable
corepack prepare pnpm@9.15.0 --activate

# ---- PM2 ----
echo "==> Installing PM2"
npm install -g pm2
pm2 startup systemd -u www-data --hp /var/www
systemctl enable pm2-www-data

# ---- App directory ----
echo "==> Creating /var/www/anvaya"
mkdir -p /var/www/anvaya /var/log/pm2
chown -R www-data:www-data /var/www/anvaya /var/log/pm2

# ---- nginx ----
echo "==> Configuring nginx"
cp "$(dirname "$0")/../nginx/anvaya.conf" /etc/nginx/sites-available/anvaya.one
ln -sf /etc/nginx/sites-available/anvaya.one /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# ---- UFW firewall ----
echo "==> Configuring ufw"
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

echo "==> Server setup complete."
echo ""
echo "Next steps:"
echo "  1. Clone repo: git clone https://github.com/kammelaraj-arch/Neuron-Platform- /var/www/anvaya"
echo "  2. Deploy:     bash /var/www/anvaya/infra/scripts/deploy.sh"
echo "  3. SSL:        certbot --nginx -d anvaya.one -d www.anvaya.one"
