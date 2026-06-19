import { Injectable } from '@nestjs/common';
import { scryptSync } from 'node:crypto';
import { seal, open } from '@anvaya/domain';
import type { EnvelopeEnvelope, KeyRef, RegionCode } from '@anvaya/contracts';

// Encryption at rest for personal record data + document scans. Real envelope encryption
// (AES-256-GCM) using the @anvaya/domain primitives:
//   * a fresh Data Encryption Key (DEK) per sealed value,
//   * the DEK wrapped by a master Key Encryption Key (KEK) held in env (DATA_KEK),
//     NOT in the database — so a DB dump alone yields only ciphertext.
// AAD binds each ciphertext to its record/file + region so it can't be moved or replayed.
// (A region-pinned KMS for the KEK is the next hardening step; the seam is already here.)
@Injectable()
export class EncryptionService {
  private readonly kek: Buffer;

  constructor() {
    const fromEnv = process.env.DATA_KEK;
    if (fromEnv && Buffer.from(fromEnv, 'base64').length === 32) {
      this.kek = Buffer.from(fromEnv, 'base64');
    } else {
      // Deterministic fallback so encryption is ALWAYS on even before DATA_KEK is set:
      // derive a 32-byte key from the session secret. Set DATA_KEK in prod for a
      // dedicated, rotatable key independent of the session secret.
      const base = process.env.SESSION_SECRET ?? 'anvaya-dev-kek';
      this.kek = scryptSync(base, 'anvaya-data-kek-v1', 32);
    }
  }

  private keyRef(region: RegionCode): KeyRef {
    return { id: 'kek-master', scope: 'platform', region, version: 1 };
  }

  /** Seal a JSON-serialisable value → stored envelope. */
  sealJson(value: unknown, region: RegionCode, aad: string): EnvelopeEnvelope {
    return seal(JSON.stringify(value ?? {}), this.kek, this.keyRef(region), aad);
  }

  /** Open a stored envelope → original value (throws if tampered). */
  openJson<T>(env: EnvelopeEnvelope, aad: string): T {
    return JSON.parse(open(env, this.kek, aad)) as T;
  }

  /** Seal raw text (e.g. base64 file bytes). */
  sealText(text: string, region: RegionCode, aad: string): EnvelopeEnvelope {
    return seal(text, this.kek, this.keyRef(region), aad);
  }

  openText(env: EnvelopeEnvelope, aad: string): string {
    return open(env, this.kek, aad);
  }
}
