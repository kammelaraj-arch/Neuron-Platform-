import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { and, eq, ne } from 'drizzle-orm';
import type { EnvelopeEnvelope, RegionCode } from '@anvaya/contracts';
import { patternsForScope, type PatternScope } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { EncryptionService } from '../crypto/encryption.service';
import { APP_CONFIG } from '../core.tokens';
import type { AppConfig } from '../config';
import { isSecretField } from './connection-types';
import * as s from '../db/schema';

// A FABRIC is a deployment cell the admin configures separately: the three country cells plus
// the Main/gateway fabric. Each fabric's data sources + config live in that fabric's OWN DB.
export type Fabric = RegionCode | 'MAIN';
export const FABRICS: Fabric[] = ['MAIN', 'IN', 'UK', 'US'];
export const isFabric = (f: string): f is Fabric => (FABRICS as string[]).includes(f);

export interface DataSourceRow { id: string; kind: string; name: string; status: string; updatedAt: number; system?: boolean }
export interface ConfigEntry { key: string; secret: boolean; status: string; set: boolean; updatedAt: number; value?: string; readOnly?: boolean }
/** A built-in (provisioned-at-deploy) data source with its connection info shown read-only. */
export interface SystemSource { id: string; kind: string; name: string; status: string; system: true; config: ConfigEntry[] }

@Injectable()
export class SettingsService implements OnModuleInit {
  constructor(
    private readonly router: RegionRouter,
    private readonly crypto: EncryptionService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  // On boot, GUARANTEE every fabric this service can reach has its validation-pattern catalogue
  // (the regex rules every entity field references). Idempotent and best-effort: it inserts any
  // missing patterns from the shared catalogue (country-specific per fabric) without touching
  // admin-authored ones — so the patterns ALWAYS populate even if the migrate CLI didn't seed
  // them or a cell DB was provisioned later. Failures (DB unreachable / table not yet created)
  // are swallowed so a transient DB issue never blocks API startup.
  onModuleInit(): void {
    // Fire-and-forget so a slow/unreachable DB can never delay or fail API startup.
    void this.ensurePatterns().catch(() => undefined);
  }

  private scopeFor(fabric: Fabric): PatternScope {
    return fabric === 'MAIN' ? 'COMMON' : fabric;
  }

  /** Ensure the validation-pattern catalogue exists in every reachable fabric (insert-missing). */
  async ensurePatterns(): Promise<void> {
    const fabrics: Fabric[] = ['MAIN', ...this.router.regions()];
    const now = Date.now();
    for (const fabric of fabrics) {
      const values = patternsForScope(this.scopeFor(fabric)).map((p) => ({
        id: p.id, name: p.name, pattern: p.pattern, example: p.example, message: p.message,
        messageI18n: {}, status: 'active', updatedBy: 'system', updatedAt: now,
      }));
      try {
        await this.db(fabric).insert(s.validationPatterns).values(values).onConflictDoNothing();
      } catch { /* DB unreachable / table not yet migrated — best effort */ }
    }
  }

  // The DB that holds a fabric's config: the Common DB for Main, else the country cell.
  private db(fabric: Fabric) {
    return fabric === 'MAIN' ? this.router.common() : this.router.db(fabric);
  }
  private aad(fabric: Fabric, id: string): string { return `cfg:${fabric}:${id}`; }
  // Main config is sealed with the shared platform key (gateway holds it); a cell's config is
  // sealed with that country's KEK so it never opens outside the cell.
  private sealValue(fabric: Fabric, text: string, aad: string): EnvelopeEnvelope {
    return fabric === 'MAIN' ? this.crypto.sealPlatform(text, aad) : this.crypto.sealText(text, fabric, aad);
  }
  private openValue(fabric: Fabric, env: EnvelopeEnvelope, aad: string): string {
    return fabric === 'MAIN' ? this.crypto.openPlatform(env, aad) : this.crypto.openText(env, aad);
  }

  // The fabric's PRIMARY datastore + graph, provisioned at deploy (env/secret), surfaced
  // read-only so the admin can SEE the existing connection. These bootstrap the fabric itself,
  // so they can't be stored inside the fabric's own DB; additional sources added in the console
  // ARE stored encrypted here. Passwords are masked — never returned.
  private static MASK = '••••••';
  private cfgEntry(key: string, value: string, secret = false): ConfigEntry {
    return { key, secret, status: 'active', set: value !== '', updatedAt: 0, readOnly: true, value: secret ? SettingsService.MASK : value };
  }
  private pgSource(id: string, name: string, url: string | null | undefined): SystemSource | null {
    if (!url) return null;
    let host = '', port = '5432', database = '', user = '', ssl = '';
    try {
      const u = new URL(url);
      host = u.hostname; port = u.port || '5432'; database = decodeURIComponent(u.pathname.replace(/^\//, ''));
      user = decodeURIComponent(u.username); ssl = u.searchParams.get('sslmode') ?? '';
    } catch { /* unparseable URL — show nothing rather than leak the raw string */ return null; }
    const config: ConfigEntry[] = [
      this.cfgEntry('host', host), this.cfgEntry('port', port), this.cfgEntry('database', database),
      this.cfgEntry('username', user), this.cfgEntry('password', 'set', true),
    ];
    if (ssl) config.push(this.cfgEntry('sslmode', ssl));
    return { id, kind: 'postgres', name, status: 'active', system: true, config };
  }

  /** Built-in (provisioned) sources for a fabric: its primary Postgres + Neo4j graph. */
  systemSources(fabric: Fabric): SystemSource[] {
    const out: SystemSource[] = [];
    if (fabric === 'MAIN') {
      const pg = this.pgSource('sys_pg', 'Common database (provisioned)', this.cfg.commonUrl);
      if (pg) out.push(pg);
    } else {
      const cell = this.cfg.regions.find((r) => r.region === fabric);
      const pg = this.pgSource('sys_pg', `${fabric} database (provisioned)`, cell?.postgresUrl);
      if (pg) out.push(pg);
      if (cell?.neo4j) {
        out.push({
          id: 'sys_graph', kind: 'neo4j', name: `${fabric} knowledge graph (provisioned)`, status: 'active', system: true,
          config: [this.cfgEntry('uri', cell.neo4j.uri), this.cfgEntry('username', cell.neo4j.user), this.cfgEntry('password', 'set', true)],
        });
      }
    }
    return out;
  }

  // --- Data sources (Level 0) ---
  async listSources(fabric: Fabric): Promise<DataSourceRow[]> {
    const rows = await this.db(fabric).select().from(s.dataSources);
    return rows.map((r) => ({ id: r.id, kind: r.kind, name: r.name, status: r.status, updatedAt: r.updatedAt, system: false }));
  }
  async addSource(fabric: Fabric, kind: string, name: string, by: string): Promise<string> {
    const id = `ds_${Math.random().toString(36).slice(2, 12)}`;
    const now = Date.now();
    await this.db(fabric).insert(s.dataSources).values({ id, kind, name, status: 'active', updatedBy: by, updatedAt: now });
    return id;
  }
  async setSourceStatus(fabric: Fabric, id: string, status: string, by: string): Promise<void> {
    await this.db(fabric).update(s.dataSources).set({ status, updatedBy: by, updatedAt: Date.now() }).where(eq(s.dataSources.id, id));
  }
  async removeSource(fabric: Fabric, id: string): Promise<void> {
    await this.db(fabric).delete(s.settings).where(eq(s.settings.sourceId, id));
    await this.db(fabric).delete(s.dataSources).where(eq(s.dataSources.id, id));
  }

  // --- Config entries (Level 1) ---
  async listConfig(fabric: Fabric, sourceId: string): Promise<ConfigEntry[]> {
    const rows = await this.db(fabric).select().from(s.settings).where(eq(s.settings.sourceId, sourceId));
    return rows.map((r) => ({ key: r.key, secret: r.secret, status: r.status, set: true, updatedAt: r.updatedAt }));
  }
  async setConfig(fabric: Fabric, sourceId: string, kind: string, key: string, value: string, by: string): Promise<void> {
    const id = `${sourceId}.${key}`;
    const secret = isSecretField(kind, key);
    const sealed = this.sealValue(fabric, value, this.aad(fabric, id));
    const now = Date.now();
    const existing = (await this.db(fabric).select().from(s.settings).where(eq(s.settings.id, id)))[0];
    if (existing) {
      await this.db(fabric).update(s.settings).set({ valueEnvelope: sealed, secret, updatedBy: by, updatedAt: now }).where(eq(s.settings.id, id));
    } else {
      await this.db(fabric).insert(s.settings).values({ id, sourceId, key, valueEnvelope: sealed, secret, status: 'active', updatedBy: by, updatedAt: now });
    }
  }
  async clearConfig(fabric: Fabric, sourceId: string, key: string): Promise<void> {
    await this.db(fabric).delete(s.settings).where(eq(s.settings.id, `${sourceId}.${key}`));
  }

  // --- Resolution for the platform (address lookup, OAuth, …) ---
  // Find the first ACTIVE data source of `kind` in the fabric and read one of its config
  // values (decrypted). NOTHING comes from env — config is per fabric, admin-managed only.
  async resolveByKind(fabric: Fabric, kind: string, key: string): Promise<string | undefined> {
    try {
      const src = (await this.db(fabric).select().from(s.dataSources).where(and(eq(s.dataSources.kind, kind), eq(s.dataSources.status, 'active'))))[0];
      if (!src) return undefined;
      const id = `${src.id}.${key}`;
      const row = (await this.db(fabric).select().from(s.settings).where(eq(s.settings.id, id)))[0];
      if (row?.valueEnvelope && row.status === 'active') {
        const v = this.openValue(fabric, row.valueEnvelope as EnvelopeEnvelope, this.aad(fabric, id));
        return v || undefined;
      }
    } catch {
      /* not configured */
    }
    return undefined;
  }

  // --- Platform security PIN (a managed code that gates destructive actions) ---
  // Stored as a bcrypt hash, SEALED in the Main fabric's settings store (never returned in
  // plaintext). The hash is read only to verify an entered PIN server-side.
  private readonly SECURITY_PIN_ID = 'sys_security.delete_pin';
  async securityPinConfigured(): Promise<boolean> {
    const row = (await this.db('MAIN').select().from(s.settings).where(eq(s.settings.id, this.SECURITY_PIN_ID)))[0];
    return Boolean(row?.valueEnvelope);
  }
  async setSecurityPinHash(hash: string, by: string): Promise<void> {
    const sealed = this.sealValue('MAIN', hash, this.aad('MAIN', this.SECURITY_PIN_ID));
    const now = Date.now();
    const existing = (await this.db('MAIN').select().from(s.settings).where(eq(s.settings.id, this.SECURITY_PIN_ID)))[0];
    if (existing) await this.db('MAIN').update(s.settings).set({ valueEnvelope: sealed, secret: true, updatedBy: by, updatedAt: now }).where(eq(s.settings.id, this.SECURITY_PIN_ID));
    else await this.db('MAIN').insert(s.settings).values({ id: this.SECURITY_PIN_ID, sourceId: 'sys_security', key: 'delete_pin', valueEnvelope: sealed, secret: true, status: 'active', updatedBy: by, updatedAt: now });
  }
  async readSecurityPinHash(): Promise<string | undefined> {
    const row = (await this.db('MAIN').select().from(s.settings).where(eq(s.settings.id, this.SECURITY_PIN_ID)))[0];
    if (!row?.valueEnvelope) return undefined;
    try { return this.openValue('MAIN', row.valueEnvelope as EnvelopeEnvelope, this.aad('MAIN', this.SECURITY_PIN_ID)); } catch { return undefined; }
  }
  async clearSecurityPin(): Promise<void> {
    await this.db('MAIN').delete(s.settings).where(eq(s.settings.id, this.SECURITY_PIN_ID));
  }

  // --- Per-USER security PIN (each person sets their own; gates revealing their sensitive fields) ---
  // Stored like the TOTP secret: the bcrypt HASH is sealed in the Main fabric settings store, keyed
  // per user; never returned in plaintext.
  private userPinId(userId: string): string { return `sys_security.pin.${userId}`; }
  async userPinConfigured(userId: string): Promise<boolean> {
    const row = (await this.db('MAIN').select().from(s.settings).where(eq(s.settings.id, this.userPinId(userId))))[0];
    return Boolean(row?.valueEnvelope);
  }
  async setUserPinHash(userId: string, hash: string, by: string): Promise<void> {
    const id = this.userPinId(userId);
    const sealed = this.sealValue('MAIN', hash, this.aad('MAIN', id));
    const now = Date.now();
    const existing = (await this.db('MAIN').select().from(s.settings).where(eq(s.settings.id, id)))[0];
    if (existing) await this.db('MAIN').update(s.settings).set({ valueEnvelope: sealed, secret: true, updatedBy: by, updatedAt: now }).where(eq(s.settings.id, id));
    else await this.db('MAIN').insert(s.settings).values({ id, sourceId: 'sys_security', key: `pin.${userId}`, valueEnvelope: sealed, secret: true, status: 'active', updatedBy: by, updatedAt: now });
  }
  async readUserPinHash(userId: string): Promise<string | undefined> {
    const id = this.userPinId(userId);
    const row = (await this.db('MAIN').select().from(s.settings).where(eq(s.settings.id, id)))[0];
    if (!row?.valueEnvelope) return undefined;
    try { return this.openValue('MAIN', row.valueEnvelope as EnvelopeEnvelope, this.aad('MAIN', id)); } catch { return undefined; }
  }
  async clearUserPin(userId: string): Promise<void> {
    await this.db('MAIN').delete(s.settings).where(eq(s.settings.id, this.userPinId(userId)));
  }

  // --- RESET tickets (email-verified) for PIN or PASSWORD — keyed by the reset token's hash so the
  // public reset endpoint resolves the user from the link alone. Holds the one-time code hash, the
  // reset kind ('pin' | 'password') and expiry.
  private resetTicketId(tokenHash: string): string { return `sys_security.reset.${tokenHash}`; }
  async setResetTicket(tokenHash: string, payload: { userId: string; codeHash: string; expiresAt: number; kind: 'pin' | 'password' }, by: string): Promise<void> {
    const id = this.resetTicketId(tokenHash);
    const sealed = this.sealValue('MAIN', JSON.stringify(payload), this.aad('MAIN', id));
    const now = Date.now();
    const existing = (await this.db('MAIN').select().from(s.settings).where(eq(s.settings.id, id)))[0];
    // NOTE: the `key` column is varchar(64). The lookup is by `id` (the PK), so `key` is only a
    // short human descriptor here — it must NOT be `reset.${tokenHash}` (70 chars → overflows the
    // column and fails the insert). A stable short value is sufficient and never used for lookup.
    if (existing) await this.db('MAIN').update(s.settings).set({ valueEnvelope: sealed, secret: true, updatedBy: by, updatedAt: now }).where(eq(s.settings.id, id));
    else await this.db('MAIN').insert(s.settings).values({ id, sourceId: 'sys_security', key: 'reset', valueEnvelope: sealed, secret: true, status: 'active', updatedBy: by, updatedAt: now });
  }
  async readResetTicket(tokenHash: string): Promise<{ userId: string; codeHash: string; expiresAt: number; kind: 'pin' | 'password' } | undefined> {
    const id = this.resetTicketId(tokenHash);
    const row = (await this.db('MAIN').select().from(s.settings).where(eq(s.settings.id, id)))[0];
    if (!row?.valueEnvelope) return undefined;
    try { return JSON.parse(this.openValue('MAIN', row.valueEnvelope as EnvelopeEnvelope, this.aad('MAIN', id)) ?? '{}'); } catch { return undefined; }
  }
  async clearResetTicket(tokenHash: string): Promise<void> {
    await this.db('MAIN').delete(s.settings).where(eq(s.settings.id, this.resetTicketId(tokenHash)));
  }

  // --- Per-user authenticator (TOTP) second factor ---
  // The authenticator secret is SEALED in the Main fabric's settings store, keyed per user, and
  // never returned in plaintext after enrolment. `active` flips true once the user proves they
  // scanned it by entering a valid code. A pending (inactive) secret is overwritten on re-enrol.
  private totpId(userId: string): string { return `sys_security.totp.${userId}`; }
  async totpStatus(userId: string): Promise<{ enrolled: boolean; active: boolean }> {
    const row = (await this.db('MAIN').select().from(s.settings).where(eq(s.settings.id, this.totpId(userId))))[0];
    if (!row?.valueEnvelope) return { enrolled: false, active: false };
    try {
      const v = JSON.parse(this.openValue('MAIN', row.valueEnvelope as EnvelopeEnvelope, this.aad('MAIN', this.totpId(userId))) ?? '{}');
      return { enrolled: true, active: Boolean(v.active) };
    } catch { return { enrolled: false, active: false }; }
  }
  async setTotp(userId: string, secret: string, active: boolean, by: string): Promise<void> {
    const id = this.totpId(userId);
    const sealed = this.sealValue('MAIN', JSON.stringify({ secret, active }), this.aad('MAIN', id));
    const now = Date.now();
    const existing = (await this.db('MAIN').select().from(s.settings).where(eq(s.settings.id, id)))[0];
    if (existing) await this.db('MAIN').update(s.settings).set({ valueEnvelope: sealed, secret: true, updatedBy: by, updatedAt: now }).where(eq(s.settings.id, id));
    else await this.db('MAIN').insert(s.settings).values({ id, sourceId: 'sys_security', key: `totp.${userId}`, valueEnvelope: sealed, secret: true, status: 'active', updatedBy: by, updatedAt: now });
  }
  async readTotp(userId: string): Promise<{ secret: string; active: boolean } | undefined> {
    const row = (await this.db('MAIN').select().from(s.settings).where(eq(s.settings.id, this.totpId(userId))))[0];
    if (!row?.valueEnvelope) return undefined;
    try {
      const v = JSON.parse(this.openValue('MAIN', row.valueEnvelope as EnvelopeEnvelope, this.aad('MAIN', this.totpId(userId))) ?? '{}');
      return typeof v.secret === 'string' ? { secret: v.secret, active: Boolean(v.active) } : undefined;
    } catch { return undefined; }
  }
  async clearTotp(userId: string): Promise<void> {
    await this.db('MAIN').delete(s.settings).where(eq(s.settings.id, this.totpId(userId)));
  }

  /** True when an active data source of `kind` exists in the fabric (has any config). */
  async hasKind(fabric: Fabric, kind: string): Promise<boolean> {
    const src = (await this.db(fabric).select().from(s.dataSources).where(and(eq(s.dataSources.kind, kind), eq(s.dataSources.status, 'active'))))[0];
    return Boolean(src);
  }

  // --- Validation patterns (regex catalogue) per fabric ---
  async listPatterns(fabric: Fabric) {
    const rows = await this.db(fabric).select().from(s.validationPatterns);
    return rows
      .map((r) => ({ id: r.id, name: r.name, pattern: r.pattern, example: r.example ?? '', message: r.message, status: r.status, updatedAt: r.updatedAt }))
      .sort((a, b) => a.id.localeCompare(b.id));
  }
  async setPattern(fabric: Fabric, p: { id: string; name: string; pattern: string; example?: string; message: string }, by: string): Promise<void> {
    const now = Date.now();
    const existing = (await this.db(fabric).select().from(s.validationPatterns).where(eq(s.validationPatterns.id, p.id)))[0];
    const values = { name: p.name, pattern: p.pattern, example: p.example ?? '', message: p.message, updatedBy: by, updatedAt: now };
    if (existing) await this.db(fabric).update(s.validationPatterns).set(values).where(eq(s.validationPatterns.id, p.id));
    else await this.db(fabric).insert(s.validationPatterns).values({ id: p.id, status: 'active', messageI18n: {}, ...values });
  }
  async deletePattern(fabric: Fabric, id: string): Promise<void> {
    await this.db(fabric).delete(s.validationPatterns).where(eq(s.validationPatterns.id, id));
  }

  // --- Authored entity model (entities + fields) per fabric ---
  async listEntities(fabric: Fabric) {
    const rows = await this.db(fabric).select().from(s.catalogEntities);
    return rows
      .map((r) => ({ id: r.id, name: r.name, label: r.label, description: r.description ?? '', status: r.status, sequence: r.sequence, updatedAt: r.updatedAt }))
      .sort((a, b) => a.sequence - b.sequence || a.label.localeCompare(b.label));
  }
  async setEntity(fabric: Fabric, e: { id: string; name: string; label: string; description?: string; status?: string }, by: string): Promise<void> {
    const now = Date.now();
    const existing = (await this.db(fabric).select().from(s.catalogEntities).where(eq(s.catalogEntities.id, e.id)))[0];
    const v = { name: e.name, label: e.label, description: e.description ?? '', status: e.status ?? 'active', updatedBy: by, updatedAt: now };
    if (existing) await this.db(fabric).update(s.catalogEntities).set(v).where(eq(s.catalogEntities.id, e.id));
    else await this.db(fabric).insert(s.catalogEntities).values({ id: e.id, sequence: 0, ...v });
  }
  async deleteEntity(fabric: Fabric, id: string): Promise<void> {
    await this.db(fabric).delete(s.catalogFields).where(eq(s.catalogFields.entityId, id));
    await this.db(fabric).delete(s.catalogEntities).where(eq(s.catalogEntities.id, id));
  }

  async listFields(fabric: Fabric, entityId: string) {
    const rows = await this.db(fabric).select().from(s.catalogFields).where(eq(s.catalogFields.entityId, entityId));
    return rows
      .map((r) => ({
        id: r.id, entityId: r.entityId, name: r.name, label: r.label, dataType: r.dataType, controlType: r.controlType,
        validationPatternId: r.validationPatternId ?? '', category: r.category, required: r.required, readOnly: r.readOnly,
        isPrimaryKey: r.isPrimaryKey, isForeignKey: r.isForeignKey, isUnique: r.isUnique, fkEntityId: r.fkEntityId ?? '',
        securityLevel: r.securityLevel, info: r.info ?? '', defaultValue: r.defaultValue ?? '', options: (r.options as string[]) ?? [],
        controlOptions: (r.controlOptions as Record<string, unknown>) ?? {}, sequence: r.sequence, status: r.status, updatedAt: r.updatedAt,
      }))
      .sort((a, b) => a.sequence - b.sequence || a.label.localeCompare(b.label));
  }
  async setField(fabric: Fabric, f: {
    id: string; entityId: string; name: string; label: string; dataType: string; controlType: string;
    validationPatternId?: string; category?: string; required?: boolean; readOnly?: boolean; securityLevel?: string;
    isPrimaryKey?: boolean; isForeignKey?: boolean; isUnique?: boolean; fkEntityId?: string;
    info?: string; defaultValue?: string; options?: string[]; controlOptions?: Record<string, unknown>; sequence?: number;
  }, by: string): Promise<void> {
    const now = Date.now();
    const existing = (await this.db(fabric).select().from(s.catalogFields).where(eq(s.catalogFields.id, f.id)))[0];
    const v = {
      entityId: f.entityId, name: f.name, label: f.label, dataType: f.dataType, controlType: f.controlType,
      validationPatternId: f.validationPatternId ?? null, category: f.category ?? 'primary', required: f.required ?? false,
      readOnly: f.readOnly ?? false, isPrimaryKey: f.isPrimaryKey ?? false, isForeignKey: f.isForeignKey ?? false,
      isUnique: f.isUnique ?? false, fkEntityId: f.fkEntityId || null,
      securityLevel: f.securityLevel ?? 'personal', info: f.info ?? '', defaultValue: f.defaultValue ?? '',
      options: f.options ?? [], controlOptions: f.controlOptions ?? {}, sequence: f.sequence ?? 0,
      status: 'active', updatedBy: by, updatedAt: now,
    };
    if (existing) await this.db(fabric).update(s.catalogFields).set(v).where(eq(s.catalogFields.id, f.id));
    else await this.db(fabric).insert(s.catalogFields).values({ id: f.id, ...v });
  }
  async deleteField(fabric: Fabric, id: string): Promise<void> {
    await this.db(fabric).delete(s.catalogFields).where(eq(s.catalogFields.id, id));
  }

  // --- View templates (admin-built quick-card layouts) per fabric ---
  async listTemplates(fabric: Fabric, entityId?: string) {
    const rows = await this.db(fabric).select().from(s.viewTemplates);
    return rows
      .filter((r) => !entityId || r.entityId === entityId)
      .map((r) => ({ id: r.id, entityId: r.entityId, name: r.name, layout: r.layout as unknown, isQuickCard: r.isQuickCard, status: r.status, updatedAt: r.updatedAt }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  /** The active quick-card template for an entity (the one marked for display), if any. */
  async quickCardTemplate(fabric: Fabric, entityId: string) {
    const rows = await this.db(fabric).select().from(s.viewTemplates).where(and(eq(s.viewTemplates.entityId, entityId), eq(s.viewTemplates.isQuickCard, true)));
    const r = rows[0];
    return r ? { id: r.id, entityId: r.entityId, name: r.name, layout: r.layout as unknown } : null;
  }
  async setTemplate(fabric: Fabric, t: { id: string; entityId: string; name: string; layout: unknown; isQuickCard?: boolean }, by: string): Promise<void> {
    const now = Date.now();
    const values = { entityId: t.entityId, name: t.name, layout: t.layout as object, isQuickCard: t.isQuickCard ?? false, updatedBy: by, updatedAt: now };
    const existing = (await this.db(fabric).select().from(s.viewTemplates).where(eq(s.viewTemplates.id, t.id)))[0];
    if (existing) await this.db(fabric).update(s.viewTemplates).set(values).where(eq(s.viewTemplates.id, t.id));
    else await this.db(fabric).insert(s.viewTemplates).values({ id: t.id, status: 'active', ...values });
    // Marking one quick-card unmarks the others for the same entity (one display card per entity).
    if (values.isQuickCard) {
      await this.db(fabric).update(s.viewTemplates).set({ isQuickCard: false })
        .where(and(eq(s.viewTemplates.entityId, t.entityId), ne(s.viewTemplates.id, t.id)));
    }
  }
  async deleteTemplate(fabric: Fabric, id: string): Promise<void> {
    await this.db(fabric).delete(s.viewTemplates).where(eq(s.viewTemplates.id, id));
  }
}
