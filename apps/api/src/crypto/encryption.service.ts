import { Injectable } from '@nestjs/common';
import { scryptSync, createHmac } from 'node:crypto';
import { seal, open, wrapKey, unwrapKey, generateDataKey } from '@anvaya/domain';
import type { EnvelopeEnvelope, KeyRef, RegionCode, WrappedKey } from '@anvaya/contracts';
import { makeKekProvider, type KekProvider } from './kek-provider';

// Encryption at rest for personal record data + document scans. Real envelope encryption
// (AES-256-GCM) using the @anvaya/domain primitives:
//   * a fresh Data Encryption Key (DEK) per sealed value,
//   * the DEK wrapped by a PER-COUNTRY master Key Encryption Key (KEK) held in env
//     (DATA_KEK_<REGION>), NOT in the database — so a DB dump alone yields only ciphertext
//     and a key compromise is contained to one country cell.
// AAD binds each ciphertext to its record/file + region so it can't be moved or replayed.
// On open, the region is read from the envelope's keyRef so the right country KEK is used.
@Injectable()
export class EncryptionService {
  private readonly kekCache = new Map<string, Buffer>();
  private readonly provider: KekProvider = makeKekProvider();

  /**
   * Populate the KEK cache from the custody provider (e.g. our Vault) at startup, so the hot
   * crypto path stays synchronous. A provider miss (Vault sealed/unreachable, or a region not
   * yet seeded) leaves the cache empty for that region → kekFor falls back to the env/derived
   * KEK. This makes enabling Vault non-destructive: existing data always still opens.
   */
  async loadKeys(regions: RegionCode[]): Promise<void> {
    if (this.provider.name === 'env') return;
    for (const region of regions) {
      const k = await this.provider.fetchKek(region);
      if (k) this.kekCache.set(region, k);
    }
    const platform = await this.provider.fetchKek('__platform__');
    if (platform) this.kekCache.set('__platform__', platform);
    // eslint-disable-next-line no-console
    console.log(`KEK custody: ${this.provider.name} (${this.kekCache.size} key(s) loaded; env fallback active for the rest)`);
  }

  /** The env/derived KEK for a region — the fallback used when no custody provider supplied one.
   *  Order: DATA_KEK_<REGION> → DATA_KEK → deterministic SESSION_SECRET derivation. */
  private envKek(region: RegionCode): Buffer {
    const fromEnv = process.env[`DATA_KEK_${region}`] ?? process.env.DATA_KEK;
    if (fromEnv && Buffer.from(fromEnv, 'base64').length === 32) return Buffer.from(fromEnv, 'base64');
    const base = process.env.SESSION_SECRET ?? 'anvaya-dev-kek';
    return scryptSync(base, 'anvaya-data-kek-v1', 32);
  }

  /** Resolve the master KEK for a country cell: a provider-loaded key (cached) if present,
   *  otherwise the env/derived KEK. Per-country isolation kicks in once a per-region KEK exists. */
  private kekFor(region: RegionCode): Buffer {
    const cached = this.kekCache.get(region);
    if (cached) return cached;
    const kek = this.envKek(region);
    this.kekCache.set(region, kek);
    return kek;
  }

  private keyRef(region: RegionCode): KeyRef {
    return { id: `kek-${region}`, scope: 'platform', region, version: 1 };
  }

  /** Seal a JSON-serialisable value → stored envelope (sealed under the region's KEK). */
  sealJson(value: unknown, region: RegionCode, aad: string): EnvelopeEnvelope {
    return seal(JSON.stringify(value ?? {}), this.kekFor(region), this.keyRef(region), aad);
  }

  /** Open a stored envelope → original value (region taken from the envelope's keyRef). */
  openJson<T>(env: EnvelopeEnvelope, aad: string): T {
    return JSON.parse(open(env, this.kekFor(env.key.wrappedBy.region), aad)) as T;
  }

  /** Seal raw text (e.g. base64 file bytes). */
  sealText(text: string, region: RegionCode, aad: string): EnvelopeEnvelope {
    return seal(text, this.kekFor(region), this.keyRef(region), aad);
  }

  openText(env: EnvelopeEnvelope, aad: string): string {
    return open(env, this.kekFor(env.key.wrappedBy.region), aad);
  }

  // --- Key hierarchy primitives (region KEK wraps circle/person keys; those wrap record DEKs) ---
  // A fresh 256-bit owner key (circle/person), to be wrapped under the region KEK for storage.
  newOwnerKey(): Buffer { return generateDataKey(); }
  /** Wrap an owner key (circle/person) under the region KEK for at-rest storage. */
  wrapUnderRegion(key: Buffer, region: RegionCode, ref: KeyRef): WrappedKey {
    return wrapKey(key, this.kekFor(region), ref);
  }
  /** Unwrap a stored owner key with the region KEK. */
  unwrapUnderRegion(wrapped: WrappedKey, region: RegionCode): Buffer {
    return unwrapKey(wrapped, this.kekFor(region));
  }
  /** Seal a JSON value under a supplied owner key (the DEK is wrapped by that owner key). */
  sealJsonWith(value: unknown, ownerKey: Buffer, ref: KeyRef, aad: string): EnvelopeEnvelope {
    return seal(JSON.stringify(value ?? {}), ownerKey, ref, aad);
  }
  /** Open a value sealed under a supplied owner key. */
  openJsonWith<T>(env: EnvelopeEnvelope, ownerKey: Buffer, aad: string): T {
    return JSON.parse(open(env, ownerKey, aad)) as T;
  }
  /** Region KEK reference (the root that wraps owner keys). */
  regionKeyRef(region: RegionCode): KeyRef { return this.keyRef(region); }

  // --- Platform-scoped seal/open for control-plane secrets (admin-managed settings) ---
  // Uses the SHARED master key (DATA_KEK) which every service holds, so a value sealed on the
  // gateway opens on any country cell. (Per-country isolation is for personal data; platform
  // integration secrets are operator-wide by nature.)
  private platformKek(): Buffer {
    const cached = this.kekCache.get('__platform__');
    if (cached) return cached;
    const fromEnv = process.env.DATA_KEK;
    const kek = fromEnv && Buffer.from(fromEnv, 'base64').length === 32
      ? Buffer.from(fromEnv, 'base64')
      : scryptSync(process.env.SESSION_SECRET ?? 'anvaya-dev-kek', 'anvaya-data-kek-v1', 32);
    this.kekCache.set('__platform__', kek);
    return kek;
  }

  /**
   * Deterministic, region-scoped BLIND INDEX of a value (HMAC-SHA256 under the region KEK).
   * Used to de-duplicate strong identifiers (national IDs) WITHOUT storing their plaintext:
   * the same value always maps to the same opaque key, so a unique constraint on the key
   * prevents two profiles in a country claiming the same ID — yet the index can't be reversed
   * to the original value. Region-scoped so the same ID in two countries never collides.
   */
  blindIndex(region: RegionCode, value: string): string {
    return createHmac('sha256', this.kekFor(region)).update(`bidx:${value}`).digest('hex');
  }

  /** Platform-scoped blind index (HMAC under the shared master key) for control-plane lookups
   *  where there is no region — e.g. finding a user by email without storing the email plaintext. */
  blindIndexPlatform(value: string): string {
    return createHmac('sha256', this.platformKek()).update(`bidx:${value}`).digest('hex');
  }

  sealPlatform(text: string, aad: string): EnvelopeEnvelope {
    return seal(text, this.platformKek(), { id: 'kek-platform', scope: 'platform', region: 'IN', version: 1 }, aad);
  }

  openPlatform(env: EnvelopeEnvelope, aad: string): string {
    return open(env, this.platformKek(), aad);
  }
}
