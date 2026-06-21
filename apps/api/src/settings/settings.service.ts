import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { EnvelopeEnvelope } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { EncryptionService } from '../crypto/encryption.service';
import { APP_CONFIG } from '../core.tokens';
import type { AppConfig } from '../config';
import * as s from '../db/schema';

// The integration settings an operator manages from the admin UI. Secret values are stored
// ENCRYPTED in the Common DB (control plane) and read by the fabrics at request time — env is
// only a bootstrap fallback. `secret: false` items (URLs) are not sensitive but live here too
// so all integration config is in one admin-managed place.
export interface SettingDef { key: string; label: string; group: string; secret: boolean }
export const INTEGRATION_SETTINGS: SettingDef[] = [
  { key: 'IDEAL_POSTCODES_KEY', label: 'Ideal Postcodes key — UK house-level address', group: 'Address lookup', secret: true },
  { key: 'GOOGLE_MAPS_API_KEY', label: 'Google Maps API key — India / US address', group: 'Address lookup', secret: true },
  { key: 'GOOGLE_OAUTH_CLIENT_ID', label: 'Google OAuth client ID', group: 'Contacts import', secret: false },
  { key: 'GOOGLE_OAUTH_CLIENT_SECRET', label: 'Google OAuth client secret', group: 'Contacts import', secret: true },
  { key: 'MICROSOFT_OAUTH_CLIENT_ID', label: 'Microsoft OAuth client ID', group: 'Contacts import', secret: false },
  { key: 'MICROSOFT_OAUTH_CLIENT_SECRET', label: 'Microsoft OAuth client secret', group: 'Contacts import', secret: true },
  { key: 'OAUTH_REDIRECT_BASE', label: 'OAuth redirect base (API URL, e.g. https://api.anvaya.one)', group: 'Contacts import', secret: false },
  { key: 'APP_BASE', label: 'App base (web URL, e.g. https://anvaya.one)', group: 'Contacts import', secret: false },
];
const KNOWN = new Set(INTEGRATION_SETTINGS.map((d) => d.key));
export const isKnownSetting = (key: string): boolean => KNOWN.has(key);

@Injectable()
export class SettingsService {
  constructor(
    private readonly router: RegionRouter,
    private readonly crypto: EncryptionService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  private aad(key: string): string { return `setting:${key}`; }

  /** Resolve a setting: admin-stored (decrypted) wins; else the env var (bootstrap fallback). */
  async resolve(key: string): Promise<string | undefined> {
    try {
      const row = (await this.router.common().select().from(s.settings).where(eq(s.settings.key, key)))[0];
      if (row?.valueEnvelope) {
        const v = this.crypto.openPlatform(row.valueEnvelope as EnvelopeEnvelope, this.aad(key));
        if (v) return v;
      }
    } catch {
      /* fall back to env */
    }
    return process.env[key] || undefined;
  }

  async set(key: string, value: string, by: string): Promise<void> {
    const env = this.crypto.sealPlatform(value, this.aad(key));
    const now = Date.now();
    const existing = (await this.router.common().select().from(s.settings).where(eq(s.settings.key, key)))[0];
    if (existing) {
      await this.router.common().update(s.settings).set({ valueEnvelope: env, updatedBy: by, updatedAt: now }).where(eq(s.settings.key, key));
    } else {
      await this.router.common().insert(s.settings).values({ key, valueEnvelope: env, secret: true, updatedBy: by, updatedAt: now });
    }
  }

  async clear(key: string): Promise<void> {
    await this.router.common().delete(s.settings).where(eq(s.settings.key, key));
  }

  /** Admin status — NEVER returns secret values, only whether each is set and from where. */
  async status(): Promise<Array<SettingDef & { set: boolean; source: 'admin' | 'env' | 'none'; updatedAt?: number }>> {
    const rows = await this.router.common().select().from(s.settings);
    const byKey = new Map(rows.map((r) => [r.key, r]));
    return INTEGRATION_SETTINGS.map((d) => {
      const stored = byKey.get(d.key);
      const set = Boolean(stored) || Boolean(process.env[d.key]);
      const source: 'admin' | 'env' | 'none' = stored ? 'admin' : (process.env[d.key] ? 'env' : 'none');
      return { ...d, set, source, ...(stored ? { updatedAt: stored.updatedAt } : {}) };
    });
  }
}
