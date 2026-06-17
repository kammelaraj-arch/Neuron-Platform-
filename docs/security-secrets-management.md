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
  inline.
- **Step-up for high-value secrets.** Revealing/rotating sensitive credentials
  requires the same break-glass step-up (PIN/WebAuthn) and audit as the
  `restricted` field tier.

## API keys for the OneFabric API (typed contract + primitives)

Machine principals authenticate to the strongly-typed OneFabric API with API keys.
The contract (`@anvaya/contracts` → `ApiKey`, `SecretRef`, `ApiKeyScope`,
`ApiKeyStatus`) and the server-side primitives (`@anvaya/domain` →
`src/secrets/api-key.ts`) are implemented now; storage/KMS lands in M2.

- **Shape (`ApiKey`):** holds `prefix` (non-secret, for lookup/display) +
  `hashedSecret` (non-reversible) — **never a plaintext field** — plus least-privilege
  `scopes[]`, `status`, region binding, and a `rotatedFromId` rotation link.
- **Generation:** `generateApiKey()` mints a 256-bit CSPRNG secret as
  `"<prefix>.<secret>"`, returned **exactly once**; only the salted SHA-256 hash is
  persisted (SHA-256 is correct for high-entropy tokens; low-entropy passwords would
  use argon2/bcrypt). Verification is constant-time (`crypto.timingSafeEqual`).
- **Scopes:** explicit allow-list (`query:read`, `command:write`, `catalog:read`,
  `catalog:admin`, `audit:read`) — no implicit/"god" scope. `keyHasScope` /
  `keyHasAllScopes` gate API calls; `keyServesRegion` enforces region binding.
- **Lifecycle:** `active → rotating → revoked|expired` (terminal states enforced by
  `canTransition`). `rotateApiKey` marks the predecessor `rotating` and mints a linked
  successor (scopes/region inherited) so callers cut over with zero downtime;
  `revokeApiKey` disables immediately. `isKeyUsable` rejects revoked/expired/past-TTL.
- **Audit:** issue/rotate/revoke/use are recorded via the hash-chained
  `AuditLogEntry` — never logging the secret or its hash inputs.

## Encryption at rest — envelope encryption (typed contract + primitives)

Data at rest uses **envelope encryption** with a region-pinned key hierarchy
(Platform → Tenant → Circle → Person → Record → Field). The contract
(`@anvaya/contracts` → `KeyRef`, `KeyScope`, `EncryptedPayload`, `WrappedKey`,
`EnvelopeEnvelope`, `EnvelopeGrant`) and the crypto primitives (`@anvaya/domain` →
`src/secrets/envelope.ts`) are implemented now; the KMS that holds/rotates the KEKs is M2.

- **Algorithm:** **AES-256-GCM** — authenticated encryption (confidentiality + integrity).
  Decryption throws if ciphertext, IV, tag, or `aad` is tampered. A fresh 96-bit IV per
  encryption (no deterministic ciphertext).
- **Envelope:** a per-value **DEK** encrypts the value; the DEK is **wrapped** by a
  higher-level **KEK** (`wrapKey`/`unwrapKey`). `seal()` → `{ data, key }` is the stored
  unit; `open()` unwraps then decrypts. The KEK is used inside the region KMS and never
  leaves it.
- **Context binding:** optional `aad` ties a ciphertext to its context (e.g.
  `record:r1|region:IN`) so it can't be replayed/moved elsewhere.
- **Sharing without copying:** `rewrapForGrantee()` re-wraps the DEK under the
  recipient's KEK (an envelope **grant**) — the canonical ciphertext is never moved or
  duplicated. Revocation = drop the grant.
- **Region residency:** every `KeyRef` carries a `region`; keys + personal data never
  leave their home cell (IN / UK / US).

## What exists today vs later

- **Today:** the security-aware control library reveal flow proves the
  "server authorises, client only renders, every access audited" pattern; the **API-key**
  contracts + crypto/lifecycle primitives AND the **envelope-encryption** contracts +
  AES-256-GCM primitives are implemented and unit-tested (`@anvaya/domain`, 38 tests).
- **M2 (backend/connectors):** wire these into the vault/KMS — KEK storage + rotation
  per region cell, persistence of `{ ciphertext, wrappedKey }`, `SecretRef` resolution,
  and OAuth refresh-token storage / short-lived access-token minting. **Hard gate: no
  personal/family data is persisted until envelope encryption + per-region KMS are live.**
