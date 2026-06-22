// Encrypted identity for the Common-DB `users` table. Email + display name are PII, so they are
// sealed at rest (envelope-encrypted) and the plaintext columns are scrubbed. Login still works
// because `username` stores a BLIND INDEX (a keyed HMAC of the normalized email) that supports
// equality lookup without revealing the email. Everything here is backward-compatible: a legacy
// row with plaintext email/displayName and no *Enc still reads (revealIdentity falls back) and
// logs in (login tries the blind index, then the plaintext), and is migrated on its next login.

import type { EnvelopeEnvelope } from '@anvaya/contracts';
import type { EncryptionService } from '../crypto/encryption.service';

export interface IdentityRow {
  id: string;
  email: string;
  displayName: string | null;
  emailEnc?: unknown;
  displayNameEnc?: unknown;
}

/** Canonical email form used for both the blind index and storage (case/space-insensitive). */
export function normalizeEmail(email: string): string {
  return (email ?? '').trim().toLowerCase();
}

/** The opaque login lookup key for an email (HMAC under the platform master key). */
export function usernameKey(crypto: EncryptionService, email: string): string {
  return crypto.blindIndexPlatform(normalizeEmail(email));
}

const emailAad = (userId: string) => `user-email:${userId}`;
const nameAad = (userId: string) => `user-name:${userId}`;

/** Column values for an INSERT/UPDATE that stores identity SEALED (plaintext scrubbed). */
export function sealedIdentityColumns(crypto: EncryptionService, userId: string, email: string, displayName: string | null) {
  return {
    username: usernameKey(crypto, email),
    email: '', // scrubbed — the real value lives in email_enc
    displayName: null as string | null,
    emailEnc: crypto.sealPlatform(normalizeEmail(email), emailAad(userId)) as unknown,
    displayNameEnc: (displayName ? crypto.sealPlatform(displayName, nameAad(userId)) : null) as unknown,
  };
}

/** Decrypt a user's identity, falling back to the plaintext columns for un-migrated rows. */
export function revealIdentity(crypto: EncryptionService, user: IdentityRow): { email: string; displayName: string | null } {
  let email = user.email ?? '';
  let displayName = user.displayName ?? null;
  if (user.emailEnc) {
    try { email = crypto.openPlatform(user.emailEnc as EnvelopeEnvelope, emailAad(user.id)); } catch { /* keep fallback */ }
  }
  if (user.displayNameEnc) {
    try { displayName = crypto.openPlatform(user.displayNameEnc as EnvelopeEnvelope, nameAad(user.id)); } catch { /* keep fallback */ }
  }
  return { email, displayName };
}
