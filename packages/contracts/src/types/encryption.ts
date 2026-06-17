// Envelope-encryption contracts for data-at-rest (per docs/security-secrets-management.md).
//
// Key hierarchy (each level wraps the one below): Platform → Tenant → Circle →
// Person → Record → Field. A per-record/-field Data Encryption Key (DEK) encrypts
// the value; the DEK is itself encrypted ("wrapped") by a higher-level Key Encryption
// Key (KEK) that lives in a region-pinned KMS. Personal data and the keys that protect
// it never leave their home region cell (IN / UK / US).
//
// Cross-region/circle sharing = re-wrapping a DEK under the recipient's KEK (an
// envelope GRANT), never moving the canonical ciphertext. Revocation = drop the grant.
//
// STRUCTURE only — no keys, no data. The crypto primitives that operate on these
// types live in `@anvaya/domain` (src/secrets/envelope.ts); KMS-backed KEK storage
// and rotation are the M2 backend's responsibility.

import type { RegionCode } from './catalog';

// --- Authenticated symmetric algorithm. AES-256-GCM gives confidentiality + integrity. ---
export const EncryptionAlgorithm = {
  aes_256_gcm: 'AES-256-GCM',
} as const;
export type EncryptionAlgorithm = (typeof EncryptionAlgorithm)[keyof typeof EncryptionAlgorithm];

// --- Where a key sits in the envelope hierarchy. ---
export const KeyScope = {
  platform: 'platform',
  tenant: 'tenant',
  circle: 'circle',
  person: 'person',
  record: 'record',
  field: 'field',
} as const;
export type KeyScope = (typeof KeyScope)[keyof typeof KeyScope];

/** A reference to a key in the (region-local) KMS — never the key material itself. */
export interface KeyRef {
  id: string; // stable key id (KMS handle)
  scope: KeyScope;
  region: RegionCode; // keys never leave their home region
  version: number; // for rotation (KMS keeps prior versions to decrypt old data)
}

/**
 * A ciphertext envelope. Holds everything needed to decrypt EXCEPT the key (which is
 * resolved via `wrappedKey` → KMS). All binary fields are base64url. `aad` (additional
 * authenticated data) binds the ciphertext to its context (e.g. record id + region) so
 * it can't be moved/replayed elsewhere; it is authenticated but not encrypted.
 */
export interface EncryptedPayload {
  algorithm: EncryptionAlgorithm;
  iv: string; // base64url nonce (96-bit for GCM)
  ciphertext: string; // base64url
  authTag: string; // base64url GCM tag (integrity)
  aad?: string; // optional context string, authenticated not encrypted
}

/**
 * A Data Encryption Key wrapped (encrypted) by a Key Encryption Key. The wrapped form
 * is what gets stored alongside the ciphertext; the unwrapped DEK lives only in memory
 * during an authorised operation. `wrappedBy` identifies the KEK needed to unwrap.
 */
export interface WrappedKey {
  wrappedBy: KeyRef; // the KEK that wrapped this DEK (region-pinned)
  payload: EncryptedPayload; // the DEK bytes, encrypted under the KEK
}

/**
 * The full at-rest envelope for one protected value: the ciphertext plus the wrapped
 * DEK that protects it. To read: KMS unwraps `key` using its KEK → DEK → decrypt
 * `data`. This is the unit stored per encrypted record/field.
 */
export interface EnvelopeEnvelope {
  data: EncryptedPayload; // value encrypted under the DEK
  key: WrappedKey; // the DEK, encrypted under a KEK
}

/**
 * An envelope GRANT — how a DEK is shared to another circle/person without moving the
 * canonical ciphertext: the DEK is re-wrapped under the grantee's KEK. Revoking a grant
 * (deleting this record) removes access; the canonical data is never copied or moved.
 */
export interface EnvelopeGrant {
  grantId: string;
  /** The KEK of the grantee (recipient circle/person), in their region. */
  grantee: KeyRef;
  /** The DEK re-wrapped under the grantee's KEK. */
  wrappedKey: WrappedKey;
  grantedAt: number; // epoch ms
  grantedBy: string; // actor id (not raw PII)
  expiresAt?: number; // epoch ms — time-boxed sharing
}
