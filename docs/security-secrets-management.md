# Secrets & API-Key Management (high-security)

**Requirement:** robust, high-security management of all secrets — connector API
keys, OAuth tokens, signing keys, service credentials. This is a **platform /
backend (OneFabric) concern**; there is no backend yet, so this captures the design
that the M2 backend must implement. It builds on the envelope-encryption and
region-cell model already in the plan.

## Non-negotiable rules

1. **No secret ever in source, repo, client bundle, logs, or traces.** Enforced by:
   the no-hardcoded-data rule, `.gitignore` (`.env*`), secret-scanning in CI, and
   redaction in the observability layer. The client only ever holds short-lived,
   server-issued tokens — never long-lived keys.
2. **The server is the sole authority.** Secrets are resolved server-side and never
   shipped to the browser/mobile. Controls receive *decisions/values*, not keys
   (mirrors `PermissionDecision`).
3. **Encrypted at rest with envelope encryption**, region-local:
   `Platform key → Tenant key → Circle key → Secret data-key`. Keys live in a
   per-region **KMS** (IN / UK / US cells); a secret's key never leaves its region.
4. **Least privilege & scoped.** Each connector/tenant gets its own narrowly-scoped
   credential. No shared "god" keys.
5. **Rotation & expiry.** Automatic rotation schedules; short-lived access tokens
   (minutes) derived from long-lived refresh tokens held only in the vault.
   Revocation = drop the envelope grant (same mechanism as record sharing).
6. **Every access audited.** Read/issue/rotate/revoke of any secret emits a
   hash-chained `AuditLogEntry` (already modelled) — actor, purpose, outcome; never
   the secret value.

## Architecture

- **Vault service (M2):** a dedicated module in the NestJS backend backed by a
  managed secrets store (e.g. cloud KMS + secret manager, or HashiCorp Vault),
  one logical vault per region cell. It stores connector credentials, OAuth
  refresh tokens, signing keys.
- **Prefer OAuth over static keys.** For Google/Microsoft connectors, use OAuth
  (authorization-code + refresh) — store the refresh token encrypted; mint
  short-lived access tokens on demand, in memory only.
- **`SecretRef`, never the secret, in the catalog.** The OneFabric catalog
  references a secret by id/handle (a `SecretRef`), resolved at call time by the
  vault. The `sys_function`-style registry (our `SystemFunction`, incl.
  `external_api_call`, `is_sensitive`) obtains credentials through the vault — never
  inline. (A `SecretRef` contract type will be added when the connector/backend
  milestone starts; modelling it now without a backend would be premature.)
- **Step-up for high-value secrets.** Revealing/rotating sensitive credentials
  requires the same break-glass step-up (PIN/WebAuthn) and audit as the
  `restricted` field tier.

## What exists today vs later

- **Today (M1, frontend):** no secrets handled in the control library; the reveal
  flow already proves the "server authorises, client only renders, every access
  audited" pattern that secret access will reuse.
- **M2 (backend/connectors):** implement the vault, `SecretRef`, KMS envelope keys
  per region, rotation, and OAuth token storage as above.
