# Anvaya / OneFabric — environments & domain topology

All subdomains currently run on the shared **ShitalEco Server01**
(`192.248.147.205`, Vultr London) behind Nginx, each as its own vhost
(`infra/nginx/*.conf`). **ShitalEco's own site/config is never touched.** Each
service binds to `127.0.0.1:<port>` (loopback only) and is reachable solely
through its Nginx vhost over HTTPS.

When Anvaya moves to its dedicated India-region production server, the **prod**
subdomains repoint there (DNS A record) with no app changes.

## Subdomain → service → port map

| Subdomain | Purpose | Env | Internal port | Status |
|---|---|---|---|---|
| `anvaya.one` (+ `www`) | Internal team **ops portal** (this repo's `apps/web`) | shared | `127.0.0.1:3000` | **Live (built)** |
| `dev.anvaya.one` | Anvaya customer app — **dev/staging** | dev | `127.0.0.1:3001` | Reserved |
| `app.anvaya.one` | Anvaya customer app — **production** | prod | `127.0.0.1:3002` | Reserved |
| `admin.anvaya.one` | **Anvaya admin** / back-office (tenants, users, support, billing) | prod | `127.0.0.1:3003` | Reserved |
| `admin.dev.anvaya.one` | Anvaya admin — dev | dev | `127.0.0.1:3004` | Reserved |
| `api.anvaya.one` | **OneFabric API** (FabricApi) — production | prod | `127.0.0.1:4000` | Reserved |
| `api.dev.anvaya.one` | OneFabric API — dev | dev | `127.0.0.1:4001` | Reserved |
| `fabric.anvaya.one` | **OneFabric** admin/console (catalog, connectors, policy) | prod | `127.0.0.1:4100` | Reserved |

"Reserved" vhosts return a clean `503` ("service not yet deployed") with the
`proxy_pass` block ready to uncomment the moment the upstream exists — so there
are never 502s against dead ports.

## DNS records (GoDaddy)

Point everything at the shared server for now (one A record per host, TTL 600):

| Type | Name | Value | TTL |
|---|---|---|---|
| A | `@` | `192.248.147.205` | 600 |
| A | `www` | `192.248.147.205` | 600 |
| A | `dev` | `192.248.147.205` | 600 |
| A | `app` | `192.248.147.205` | 600 |
| A | `admin` | `192.248.147.205` | 600 |
| A | `admin.dev` | `192.248.147.205` | 600 |
| A | `api` | `192.248.147.205` | 600 |
| A | `api.dev` | `192.248.147.205` | 600 |
| A | `fabric` | `192.248.147.205` | 600 |

(A single wildcard `*  A  192.248.147.205` also works and covers future
subdomains; explicit records are clearer while the set is small.)

## TLS (Let's Encrypt, one cert covering all hosts)

```bash
sudo certbot --nginx \
  -d anvaya.one -d www.anvaya.one \
  -d dev.anvaya.one -d app.anvaya.one \
  -d admin.anvaya.one -d admin.dev.anvaya.one \
  -d api.anvaya.one -d api.dev.anvaya.one \
  -d fabric.anvaya.one
```

> **Two distinct admin surfaces — don't confuse them:**
> `admin.anvaya.one` = **Anvaya product** back-office (tenants/families, users,
> support, billing). `fabric.anvaya.one` = **OneFabric platform** admin (catalog,
> connectors, policies). Different audiences, different apps.

Add `-d <host>` only after that host's DNS A record resolves, or certbot's
HTTP-01 challenge for it will fail.

## Promotion / deploy flow

- **Ops portal** (`anvaya.one`): `apps/web`, already built — deploy via
  `infra/scripts/deploy.sh` (PM2 on :3000).
- **Customer app** (`dev`/`app`): future Anvaya PWA — dev on :3001, prod on :3002.
- **OneFabric API** (`api`/`api.dev`): future NestJS backend — prod :4000, dev :4001.
- **OneFabric console** (`fabric`): future admin UI — :4100.

Each environment is a separate PM2 process; prod and dev never share a port.
