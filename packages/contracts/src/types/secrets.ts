// API-key & secret reference contracts for the OneFabric strongly-typed API.
//
// SECURITY (per docs/security-secrets-management.md):
//   * Server is the sole authority. Plaintext secrets are NEVER stored, transmitted,
//     logged, or modelled here — an ApiKey holds only a NON-reversible `hashedSecret`
//     plus a short, non-secret `prefix` for lookup/display.
//   * Secrets referenced by handle: catalog/config points at a `SecretRef` (id), and
//     the (M2) vault resolves the real value at call time inside its region cell.
//   * Every issue/rotate/revoke/use is auditable via the hash-chained AuditLogEntry.
//
// This file defines STRUCTURE only — no business data, no real keys. The crypto +
// lifecycle helpers that operate on these types live in `@anvaya/domain` (server-side).

import type { RegionCode } from './catalog';

// --- API key lifecycle ---
export const ApiKeyStatus = {
  active: 'active', // usable
  rotating: 'rotating', // a successor has been issued; this one still works until cutover
  revoked: 'revoked', // disabled immediately (compromise / manual)
  expired: 'expired', // past expiresAt
} as const;
export type ApiKeyStatus = (typeof ApiKeyStatus)[keyof typeof ApiKeyStatus];

// --- Scopes: least-privilege, narrow grants for the OneFabric API. ---
// A key carries an explicit allow-list; there is no implicit/"god" scope.
export const ApiKeyScope = {
  query_read: 'query:read', // FabricQuery (read)
  command_write: 'command:write', // FabricCommand (create/update/delete)
  catalog_read: 'catalog:read', // read catalog meta-model
  catalog_admin: 'catalog:admin', // manage catalog meta-model
  audit_read: 'audit:read', // read audit log
} as const;
export type ApiKeyScope = (typeof ApiKeyScope)[keyof typeof ApiKeyScope];

/**
 * A long-lived API credential for a machine principal. Holds NO plaintext: the
 * secret is shown exactly once at issuance (by the issuing service) and only its
 * salted hash is retained. `prefix` is a short, non-secret identifier (e.g.
 * `anv_live_a1b2c3`) used for lookup and safe display in UIs/logs.
 */
export interface ApiKey {
  id: string; // stable id (ULID)
  name: string; // human label, e.g. "ingest-connector (prod)"
  prefix: string; // non-secret lookup/display prefix
  hashedSecret: string; // non-reversible hash of the secret (never the secret)
  scopes: ApiKeyScope[]; // least-privilege allow-list
  status: ApiKeyStatus;
  /** Region cell this key is bound to — keys never leave their home region. */
  region: RegionCode;
  createdAt: number; // epoch ms
  createdBy: string; // actor id (not raw PII)
  lastUsedAt?: number; // epoch ms — for staleness/rotation policy
  expiresAt?: number; // epoch ms — short-lived keys preferred
  /** When this key supersedes a prior one (rotation chain), the predecessor id. */
  rotatedFromId?: string;
}

/**
 * An opaque reference to a secret held in the vault. Catalog/config stores the
 * REFERENCE, never the value; the vault resolves it at call time. This is how a
 * connector's OAuth refresh token, DB password, etc. are wired without inlining.
 */
export interface SecretRef {
  /** Stable handle, e.g. `secret://IN/circle_123/google_refresh`. */
  handle: string;
  /** Region cell that holds the material (resolution is region-local). */
  region: RegionCode;
  /** Optional version/generation for rotation (vault keeps prior versions briefly). */
  version?: number;
}
