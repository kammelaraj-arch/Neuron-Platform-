// Magic-link / claim tokens — server-side, node:crypto. A high-entropy token is shown to the
// invitee ONCE (in the link); only its SHA-256 hash is ever stored, and verification is constant-
// time. Used to invite a relative to claim a managed Person or link an existing account. Pure.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** Hash a token for storage — never store the plaintext token. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Mint a one-time token: the plaintext (put in the link, shown once) + the hash to persist. */
export function generateMagicToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashToken(token) };
}

/** Constant-time check that a presented token matches the stored hash. */
export function verifyToken(token: string, tokenHash: string): boolean {
  const a = Buffer.from(hashToken(token), 'utf8');
  const b = Buffer.from(tokenHash, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Standard invite TTL (7 days). */
export const MAGIC_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function expiryFrom(issuedAt: number, ttlMs: number = MAGIC_LINK_TTL_MS): number {
  return issuedAt + ttlMs;
}

export function isLinkExpired(expiresAt: number | null | undefined, now: number): boolean {
  return expiresAt != null && now >= expiresAt;
}
