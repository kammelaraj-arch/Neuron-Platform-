// Envelope-encryption primitives — real AES-256-GCM over the encryption contracts.
//
// These are the pure, framework-agnostic building blocks the M2 backend will call.
// They do NOT talk to a KMS or persist anything: a KEK is passed in (in production it
// is resolved/used inside the region-local KMS and never leaves it). The pattern:
//
//   DEK = generateDataKey()                     // random per record/field
//   data = encrypt(plaintext, DEK, aad)         // value under the DEK
//   key  = wrapKey(DEK, KEK, aad)               // DEK under the KEK (the "envelope")
//   store { data, key }                          // ciphertext + wrapped DEK
//   ...to read: DEK = unwrapKey(key, KEK); decrypt(data, DEK)
//
// AES-256-GCM provides confidentiality AND integrity (the auth tag); decryption throws
// if the ciphertext, IV, tag, or AAD has been tampered with. No business data, no keys.

import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import type {
  EncryptedPayload,
  EnvelopeEnvelope,
  KeyRef,
  WrappedKey,
} from '@anvaya/contracts';
import { EncryptionAlgorithm } from '@anvaya/contracts';

const KEY_BYTES = 32; // AES-256
const IV_BYTES = 12; // 96-bit nonce recommended for GCM

function b64url(buf: Buffer): string {
  return buf.toString('base64url');
}
function fromB64url(s: string): Buffer {
  return Buffer.from(s, 'base64url');
}

/** Generate a fresh 256-bit Data Encryption Key (DEK). Returned as raw bytes. */
export function generateDataKey(): Buffer {
  return randomBytes(KEY_BYTES);
}

/** Encrypt UTF-8 plaintext under `key` (32 bytes) with optional authenticated `aad`. */
export function encrypt(plaintext: string, key: Buffer, aad?: string): EncryptedPayload {
  assertKey(key);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  if (aad !== undefined) cipher.setAAD(Buffer.from(aad, 'utf8'));
  const ct = Buffer.concat([cipher.update(Buffer.from(plaintext, 'utf8')), cipher.final()]);
  return {
    algorithm: EncryptionAlgorithm.aes_256_gcm,
    iv: b64url(iv),
    ciphertext: b64url(ct),
    authTag: b64url(cipher.getAuthTag()),
    ...(aad !== undefined ? { aad } : {}),
  };
}

/** Decrypt a payload under `key`. Throws if integrity/authentication fails. */
export function decrypt(payload: EncryptedPayload, key: Buffer): string {
  assertKey(key);
  if (payload.algorithm !== EncryptionAlgorithm.aes_256_gcm) {
    throw new Error(`unsupported algorithm: ${payload.algorithm}`);
  }
  const decipher = createDecipheriv('aes-256-gcm', key, fromB64url(payload.iv));
  if (payload.aad !== undefined) decipher.setAAD(Buffer.from(payload.aad, 'utf8'));
  decipher.setAuthTag(fromB64url(payload.authTag));
  const pt = Buffer.concat([decipher.update(fromB64url(payload.ciphertext)), decipher.final()]);
  return pt.toString('utf8');
}

/**
 * Wrap (encrypt) a DEK under a KEK, recording which KEK did it (`wrappedBy`). The KEK
 * is supplied as raw bytes here; in production the wrap happens inside the region KMS.
 */
export function wrapKey(dek: Buffer, kek: Buffer, wrappedBy: KeyRef, aad?: string): WrappedKey {
  assertKey(dek);
  assertKey(kek);
  // The DEK bytes are the "plaintext" being encrypted under the KEK.
  const payload = encrypt(dek.toString('base64url'), kek, aad);
  return { wrappedBy, payload };
}

/** Unwrap (decrypt) a DEK using its KEK. Returns raw DEK bytes. */
export function unwrapKey(wrapped: WrappedKey, kek: Buffer, aad?: string): Buffer {
  const dekB64 = decrypt(aad !== undefined ? { ...wrapped.payload, aad } : wrapped.payload, kek);
  const dek = fromB64url(dekB64);
  assertKey(dek);
  return dek;
}

/**
 * Seal a plaintext into a full envelope: generate a fresh DEK, encrypt the value under
 * it, and wrap the DEK under the KEK. Returns the stored unit `{ data, key }`.
 */
export function seal(
  plaintext: string,
  kek: Buffer,
  wrappedBy: KeyRef,
  aad?: string,
): EnvelopeEnvelope {
  const dek = generateDataKey();
  const data = encrypt(plaintext, dek, aad);
  const key = wrapKey(dek, kek, wrappedBy, aad);
  return { data, key };
}

/** Open a sealed envelope: unwrap the DEK with the KEK, then decrypt the value. */
export function open(envelope: EnvelopeEnvelope, kek: Buffer, aad?: string): string {
  const dek = unwrapKey(envelope.key, kek, aad);
  return decrypt(aad !== undefined ? { ...envelope.data, aad } : envelope.data, dek);
}

/**
 * Re-wrap a DEK under a different (grantee's) KEK — the envelope GRANT used for
 * cross-circle sharing. The canonical ciphertext is never touched or copied; only the
 * small wrapped-DEK is produced for the grantee.
 */
export function rewrapForGrantee(
  envelope: EnvelopeEnvelope,
  currentKek: Buffer,
  granteeKek: Buffer,
  granteeKeyRef: KeyRef,
  aad?: string,
): WrappedKey {
  const dek = unwrapKey(envelope.key, currentKek, aad);
  return wrapKey(dek, granteeKek, granteeKeyRef, aad);
}

function assertKey(key: Buffer): void {
  if (key.length !== KEY_BYTES) {
    throw new Error(`key must be ${KEY_BYTES} bytes (AES-256); got ${key.length}`);
  }
}

/**
 * Field-level key path / AAD from a field address (entity + field [+ record]) and
 * region. This is REQUIRED to encrypt at field granularity: the per-field KEK is
 * addressed by this path, and binding the ciphertext to it as AAD means a value can
 * only be opened in its own field/record slot — which is also what makes single-field
 * updates safe (you re-seal exactly one address, nothing else).
 */
export function fieldKeyPath(
  binding: { entityId: string; fieldId: string; recordId?: string },
  region: string,
): string {
  const base = `kek://${region}/field/${binding.entityId}/${binding.fieldId}`;
  return binding.recordId ? `${base}/${binding.recordId}` : base;
}
