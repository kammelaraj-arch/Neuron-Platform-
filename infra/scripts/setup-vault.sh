#!/usr/bin/env bash
# One-time (operator-run) setup of our OWN HashiCorp Vault for KEK custody, ALONGSIDE ShitalEco —
# pure ADD, never touching any Shital config or container. Stands up an `anvaya-vault` container on
# the same Docker network the API uses, initialises it (Shamir split), seeds the region master keys
# (KEKs) currently in /opt/anvaya/api.env into Vault, and tells you exactly what to do next.
#
# WHY a separate Vault (even on the same box): the API no longer holds the master keys on its disk
# or in its env — it reads them from Vault, which is encrypted by an UNSEAL key you keep OFF the box.
# So a leak of the app box yields no keys. (A root user on the box can still read Vault's memory —
# that's why the real end state is moving Vault to its own server; this is the staged first step.)
#
# HIGH-PROTECTION UNSEAL (recommended, and what this script does):
#   * Vault is initialised with Shamir secret sharing: 5 unseal-key shares, any 3 required to unseal.
#   * The shares + root token are printed ONCE and written to /opt/anvaya/vault-init.json (root-only).
#     >>> MOVE them OFF the box immediately (split across separate password managers / people) and
#     >>> DELETE that file. Never commit them. Without a threshold of shares, Vault cannot be unsealed
#     >>> — and without unsealing, the keys are unreadable. That is the protection.
#   * After any Vault restart you must unseal again (run this script's `unseal` action with 3 shares),
#     or wire a cloud-KMS auto-unseal later. The API caches keys in memory after startup, so Vault is
#     only needed when the API (re)starts.
#
# Usage (on the server, as root):
#   bash setup-vault.sh init      # first time: start + initialise + seed (DEFAULT)
#   bash setup-vault.sh unseal     # after a Vault restart: prompts for 3 unseal-key shares
#   bash setup-vault.sh seed       # re-seed the KEKs from api.env (Vault must be unsealed)
set -euo pipefail

ACTION="${1:-init}"
VAULT_CTR=anvaya-vault
VAULT_IMAGE="hashicorp/vault:1.17"
NGINX_CTR=shitaleco-nginx-1
ENVFILE=/opt/anvaya/api.env
INIT_OUT=/opt/anvaya/vault-init.json
VADDR_INTERNAL="http://${VAULT_CTR}:8200"

[ -f "$ENVFILE" ] || { echo "ERROR: $ENVFILE not found — run the API deploy first."; exit 1; }
# shellcheck disable=SC1090
source "$ENVFILE"

NET=$(docker inspect "$NGINX_CTR" --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' 2>/dev/null | awk '{print $1}')
[ -n "$NET" ] || { echo "ERROR: could not determine $NGINX_CTR network"; exit 1; }

# Run Vault (production mode, file storage on a persistent volume, in-cluster only — no public port).
start_vault() {
  if docker ps --format '{{.Names}}' | grep -qx "$VAULT_CTR"; then return; fi
  docker rm -f "$VAULT_CTR" >/dev/null 2>&1 || true
  docker volume create anvaya-vault-data >/dev/null
  docker volume create anvaya-vault-config >/dev/null
  # Minimal HCL config: file storage, single TCP listener (TLS terminates in-cluster; never exposed
  # by nginx), mlock disabled (container) and a UI for convenience.
  docker run --rm -v anvaya-vault-config:/vault/config "$VAULT_IMAGE" sh -c 'cat > /vault/config/vault.hcl <<HCL
storage "file" { path = "/vault/file" }
listener "tcp" { address = "0.0.0.0:8200" tls_disable = 1 }
disable_mlock = true
ui = true
HCL'
  docker run -d --name "$VAULT_CTR" --restart unless-stopped --network "$NET" \
    --cap-add IPC_LOCK \
    -v anvaya-vault-data:/vault/file -v anvaya-vault-config:/vault/config \
    -e VAULT_ADDR="http://127.0.0.1:8200" \
    "$VAULT_IMAGE" server -config=/vault/config/vault.hcl
  echo "    waiting for Vault to come up…"
  for _ in $(seq 1 30); do
    docker exec -e VAULT_ADDR=http://127.0.0.1:8200 "$VAULT_CTR" vault status >/dev/null 2>&1 && break || true
    sleep 1
  done
}

vx() { docker exec -e VAULT_ADDR=http://127.0.0.1:8200 ${VAULT_TOKEN_ENV:-} "$VAULT_CTR" vault "$@"; }

seed_keks() {
  : "${VAULT_TOKEN:?Set VAULT_TOKEN (root token) in $ENVFILE before seeding}"
  VAULT_TOKEN_ENV="-e VAULT_TOKEN=$VAULT_TOKEN"
  vx secrets list 2>/dev/null | grep -q '^secret/' || vx secrets enable -version=2 -path=secret kv
  # Seed each region KEK + the platform key from api.env (the EXACT current values, so existing
  # data keeps opening) at anvaya/kek/<region>.
  seed_one() { local region="$1" b64="$2"; [ -n "$b64" ] && vx kv put "secret/anvaya/kek/${region}" "kek=${b64}" >/dev/null && echo "    seeded ${region}"; }
  seed_one IN "${ANVAYA_DATA_KEK_IN:-}"
  seed_one UK "${ANVAYA_DATA_KEK_UK:-}"
  seed_one US "${ANVAYA_DATA_KEK_US:-}"
  seed_one __platform__ "${ANVAYA_DATA_KEK:-}"
  echo "==> KEKs seeded into Vault."
}

case "$ACTION" in
  init)
    start_vault
    if vx status 2>/dev/null | grep -q 'Initialized.*true'; then
      echo "Vault already initialised. If sealed, run: bash setup-vault.sh unseal"
    else
      echo "==> Initialising Vault (Shamir: 5 shares, threshold 3)…"
      vx operator init -key-shares=5 -key-threshold=3 -format=json > "$INIT_OUT"
      chmod 600 "$INIT_OUT"
      echo
      echo "######################################################################"
      echo "#  Vault initialised. The unseal-key shares + root token are in:     #"
      echo "#    $INIT_OUT (root-only)"
      echo "#  >>> MOVE them OFF this box NOW (split across separate secure stores)"
      echo "#  >>> then DELETE $INIT_OUT. Anyone with 3 shares can unseal Vault.  #"
      echo "######################################################################"
      echo "==> Unsealing with the generated shares (this run only)…"
      python3 - "$INIT_OUT" <<'PY' | while read -r k; do vx operator unseal "$k" >/dev/null; done
import json,sys
d=json.load(open(sys.argv[1]))
print("\n".join(d["unseal_keys_b64"][:3]))
PY
      root=$(python3 -c "import json;print(json.load(open('$INIT_OUT'))['root_token'])")
      echo
      echo "==> Root token (also in $INIT_OUT): $root"
      echo "    Set VAULT_TOKEN in $ENVFILE to this (or a scoped token), then seed."
      VAULT_TOKEN="$root"
    fi
    seed_keks || echo "  (set VAULT_TOKEN in $ENVFILE then run: bash setup-vault.sh seed)"
    echo
    echo "==> NEXT — turn custody ON (staged, safe):"
    echo "    1) In $ENVFILE set:  KEK_PROVIDER=vault   VAULT_ADDR=$VADDR_INTERNAL   VAULT_TOKEN=<token>"
    echo "    2) Redeploy the API. It now sources KEKs from Vault (env stays as fallback)."
    echo "    3) Verify the app works, then DELETE the DATA_KEK_* lines from $ENVFILE and redeploy"
    echo "       so the keys live ONLY in Vault. Keep ANVAYA_SESSION_SECRET."
    ;;
  unseal)
    start_vault
    echo "Enter 3 unseal-key shares (input hidden):"
    for n in 1 2 3; do read -rs -p "  share $n: " k; echo; vx operator unseal "$k" >/dev/null; done
    vx status | grep -E 'Sealed|Initialized' || true
    ;;
  seed)
    seed_keks
    ;;
  *)
    echo "Usage: bash setup-vault.sh [init|unseal|seed]"; exit 1;;
esac
