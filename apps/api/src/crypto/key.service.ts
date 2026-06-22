// KeyService — the key hierarchy in practice: region KEK → circle/person OWNER key → record DEK.
//
// A record's data is sealed under its OWNER key: the family circle's key for shared records, or
// a person's own key for private records. Owner keys are random 256-bit keys stored WRAPPED under
// the region KEK (in crypto_keys), so a DB dump never yields a usable key, and each owner's data
// can be rotated/contained independently. Backward-compatible: legacy records sealed directly
// under the region KEK still open (detected by the envelope's key scope).

import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { EnvelopeEnvelope, KeyRef, RegionCode, WrappedKey, KeyScope } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { EncryptionService } from './encryption.service';
import * as s from '../db/schema';

export type OwnerScope = 'circle' | 'person';
export interface Owner { scope: OwnerScope; id: string }

@Injectable()
export class KeyService {
  private readonly cache = new Map<string, Buffer>();

  constructor(private readonly router: RegionRouter, private readonly crypto: EncryptionService) {}

  private db(region: RegionCode) { return this.router.db(region); }
  private ref(scope: KeyScope, id: string, region: RegionCode): KeyRef { return { id: `${scope}:${id}`, scope, region, version: 1 }; }

  /** Get (or create) an owner's key, unwrapped. Created keys are stored wrapped under region KEK. */
  async ownerKey(region: RegionCode, scope: OwnerScope, ownerId: string): Promise<Buffer> {
    const id = `${scope}:${ownerId}`;
    const hit = this.cache.get(`${region}:${id}`);
    if (hit) return hit;
    const row = (await this.db(region).select().from(s.cryptoKeys).where(eq(s.cryptoKeys.id, id)))[0];
    let key: Buffer;
    if (row) {
      key = this.crypto.unwrapUnderRegion(row.wrapped as WrappedKey, region);
    } else {
      key = this.crypto.newOwnerKey();
      const wrapped = this.crypto.wrapUnderRegion(key, region, this.crypto.regionKeyRef(region));
      await this.db(region).insert(s.cryptoKeys)
        .values({ id, scope, ownerId, region, wrapped, createdAt: Date.now() })
        .onConflictDoNothing();
      // If a concurrent request created it first, prefer the stored one.
      const after = (await this.db(region).select().from(s.cryptoKeys).where(eq(s.cryptoKeys.id, id)))[0];
      if (after) key = this.crypto.unwrapUnderRegion(after.wrapped as WrappedKey, region);
    }
    this.cache.set(`${region}:${id}`, key);
    return key;
  }

  /** Seal a JSON value under the record's owner key (falls back to region KEK if keys are
   *  unavailable, so a transient DB issue never blocks a write). */
  async sealJson(value: unknown, region: RegionCode, owner: Owner, aad: string): Promise<EnvelopeEnvelope> {
    try {
      const key = await this.ownerKey(region, owner.scope, owner.id);
      return this.crypto.sealJsonWith(value, key, this.ref(owner.scope, owner.id, region), aad);
    } catch {
      return this.crypto.sealJson(value, region, aad);
    }
  }

  /** Open a JSON value: routes by the envelope's key scope — owner key for circle/person,
   *  region KEK for legacy/platform-sealed values. */
  async openJson<T>(env: EnvelopeEnvelope, region: RegionCode, aad: string): Promise<T> {
    const ref = env.key.wrappedBy;
    if (ref.scope === 'circle' || ref.scope === 'person') {
      const ownerId = ref.id.slice(ref.id.indexOf(':') + 1);
      const key = await this.ownerKey(region, ref.scope, ownerId);
      return this.crypto.openJsonWith<T>(env, key, aad);
    }
    return this.crypto.openJson<T>(env, aad);
  }
}
