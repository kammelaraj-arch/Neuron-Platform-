# org.anvaya.one — Organisation Governance Platform

The **independent** governance platform for Anvaya. It owns the governed, country-specific
**guidance**, **rules** and **compliance** content, exposes the secure **dedapi** channel that the
family app (me.anvaya) consumes, and provides an admin console for organisation administrators.

It is fully standalone — no dependency on the family-app monorepo. The few shared primitives (types,
audit hash-chain, API-key crypto, governed reference seeds) are vendored under `api/src/shared/`.

> NOTE: This repository temporarily hosts the org.anvaya.one app for deployment; its permanent home
> is `kammelaraj-arch/anvaya-org`.

## Layout

```
api/   NestJS — governance API + dedapi provider (Postgres; Common DB + per-country cells)
web/   Next.js — governance admin console
infra/ deploy-org.sh (add-only deploy onto the shared box)
.github/workflows/deploy.yml
```

## Deploy
GitHub → Actions → "Provision & Deploy (org.anvaya.one)" → Run. Needs secrets `DEPLOY_USER` +
`DEPLOY_PASSWORD`/`DEPLOY_SSH_KEY`, `CERTBOT_EMAIL`. Provisions Postgres (Common + IN/UK/US cells),
runs `anvaya-org-api` (:4100) + `anvaya-org-web` (:3100), adds `org.anvaya.one` +
`dedapi.org.anvaya.one` vhosts with Let's Encrypt TLS.
