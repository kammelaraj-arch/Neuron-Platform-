// API-key crypto & lifecycle — server-side primitives over the `ApiKey` contract.
//
// SECURITY (docs/security-secrets-management.md):
//   * The plaintext secret is generated with a CSPRNG, returned EXACTLY ONCE, and
//     never stored — only its salted hash is retained on the `ApiKey`.
//   * Verification is constant-time (`crypto.timingSafeEqual`) to avoid timing oracles.
//   * Scope checks are explicit allow-lists (no implicit/"god" scope).
//   * Storage, KMS/envelope wrapping, and persistence are the M2 backend's job; these
//     functions are the pure, framework-agnostic building blocks it will call.
//
// No business data, no real keys.

import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import type { ApiKey, ApiKeyScope, ApiKeyStatus, RegionCode } from '@anvaya/contracts';

/** Bytes of entropy in a generated secret (256-bit). */
const SECRET_BYTES = 32;
/** Bytes of the non-secret lookup prefix suffix (so prefixes are unique-ish, non-sensitive). */
const PREFIX_RANDOM_BYTES = 4;

/** base64url without padding — URL/header-safe key material. */
function b64url(buf: Buffer): string {
  return buf.toString('base64url');
}

/**
 * Non-reversible hash of a secret, salted with the key's own prefix (which is stored
 * in the clear). SHA-256 is appropriate for HIGH-ENTROPY random tokens (unlike low-
 * entropy passwords, which would need argon2/bcrypt). Returns `sha256:<hex>`.
 */
export function hashSecret(plaintext: string, prefix: string): string {
  const digest = createHash('sha256').update(`${prefix}:${plaintext}`).digest('hex');
  return `sha256:${digest}`;
}

/** Constant-time comparison of two strings (avoids early-exit timing leaks). */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/** Verify a presented plaintext against a stored hash, constant-time. */
export function verifySecret(plaintext: string, prefix: string, hashedSecret: string): boolean {
  return safeEqual(hashSecret(plaintext, prefix), hashedSecret);
}

export interface GeneratedApiKey {
  /** The full secret to hand to the caller — shown ONCE, never persisted. */
  plaintext: string;
  /** Non-secret lookup/display prefix, e.g. `anv_live_a1b2c3d4`. */
  prefix: string;
  /** Salted hash to persist on the `ApiKey`. */
  hashedSecret: string;
}

/**
 * Generate a new API key. `env` tags the prefix (e.g. `live`/`test`) for safe display.
 * The returned `plaintext` is `"<prefix>.<secret>"` so a presented key self-identifies
 * its prefix for O(1) lookup, while the secret half stays high-entropy.
 */
export function generateApiKey(env: 'live' | 'test' = 'live'): GeneratedApiKey {
  const prefix = `anv_${env}_${b64url(randomBytes(PREFIX_RANDOM_BYTES))}`;
  const secret = b64url(randomBytes(SECRET_BYTES));
  const plaintext = `${prefix}.${secret}`;
  return { plaintext, prefix, hashedSecret: hashSecret(plaintext, prefix) };
}

/** Split a presented key back into its prefix + full plaintext for lookup/verify. */
export function parseApiKey(presented: string): { prefix: string } | undefined {
  const dot = presented.indexOf('.');
  if (dot <= 0) return undefined;
  return { prefix: presented.slice(0, dot) };
}

// --- Scope checks (explicit allow-list) ---
export function keyHasScope(key: Pick<ApiKey, 'scopes'>, scope: ApiKeyScope): boolean {
  return key.scopes.includes(scope);
}
export function keyHasAllScopes(key: Pick<ApiKey, 'scopes'>, scopes: readonly ApiKeyScope[]): boolean {
  return scopes.every((s) => keyHasScope(key, s));
}

// --- Lifecycle / usability ---
/**
 * Is the key usable for an authenticated call at instant `at`?
 * Usable = status active|rotating AND not past expiry. `revoked`/`expired` are never
 * usable; a `rotating` predecessor still works until cutover.
 */
export function isKeyUsable(
  key: Pick<ApiKey, 'status' | 'expiresAt'>,
  at: number = Date.now(),
): boolean {
  if (key.status === 'revoked' || key.status === 'expired') return false;
  if (key.expiresAt !== undefined && at >= key.expiresAt) return false;
  return key.status === 'active' || key.status === 'rotating';
}

/** Allowed status transitions — the lifecycle state machine. */
const ALLOWED_TRANSITIONS: Readonly<Record<ApiKeyStatus, readonly ApiKeyStatus[]>> = {
  active: ['rotating', 'revoked', 'expired'],
  rotating: ['revoked', 'expired'], // after cutover the old key is revoked/expired
  revoked: [], // terminal
  expired: [], // terminal
};

export function canTransition(from: ApiKeyStatus, to: ApiKeyStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Begin rotation: mark the current key `rotating` and mint a successor that links
 * back via `rotatedFromId`, inheriting scopes/region/name. Returns the (updated
 * predecessor, new successor `ApiKey` minus crypto) plus the freshly generated secret
 * for the successor. The caller persists both and hands the secret to the owner once.
 */
export function rotateApiKey(
  current: ApiKey,
  opts: { newId: string; at?: number; env?: 'live' | 'test'; expiresAt?: number },
): { previous: ApiKey; next: ApiKey; generated: GeneratedApiKey } {
  if (!canTransition(current.status, 'rotating')) {
    throw new Error(`cannot rotate a key in status '${current.status}'`);
  }
  const at = opts.at ?? Date.now();
  const generated = generateApiKey(opts.env ?? 'live');
  const previous: ApiKey = { ...current, status: 'rotating' };
  const next: ApiKey = {
    id: opts.newId,
    name: current.name,
    prefix: generated.prefix,
    hashedSecret: generated.hashedSecret,
    scopes: [...current.scopes],
    status: 'active',
    region: current.region,
    createdAt: at,
    createdBy: current.createdBy,
    rotatedFromId: current.id,
    ...(opts.expiresAt !== undefined ? { expiresAt: opts.expiresAt } : {}),
  };
  return { previous, next, generated };
}

/** Revoke immediately (e.g. on suspected compromise). Terminal. */
export function revokeApiKey(key: ApiKey): ApiKey {
  if (!canTransition(key.status, 'revoked')) {
    throw new Error(`cannot revoke a key in status '${key.status}'`);
  }
  return { ...key, status: 'revoked' };
}

/** Helper to build a region-bound scope set check used by the API gateway. */
export function keyServesRegion(key: Pick<ApiKey, 'region'>, region: RegionCode): boolean {
  return key.region === region;
}
