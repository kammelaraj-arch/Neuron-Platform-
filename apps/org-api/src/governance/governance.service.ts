import { BadRequestException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { RegionCode } from '@anvaya/contracts';
import { OrgDbService } from '../db/client';
import { AuditService } from '../audit/audit.service';
import type { OrgPrincipal } from '../auth/auth.service';
import * as s from '../db/schema';

const COUNTRIES = ['IN', 'UK', 'US'];
const KINDS = ['apply', 'renew', 'lost', 'contact', 'embassy', 'emergency', 'guidance', 'support'];
const RULE_KINDS = ['required_field', 'min_age', 'id_format', 'note'];
const rid = () => randomBytes(8).toString('hex');

export interface GuidanceInput { id?: string; country: string; entityType: string; kind: string; label: string; url?: string; summary?: string; sequence?: number; status?: string }
export interface RuleInput { id?: string; country: string; entityType: string; ruleKind: string; config?: Record<string, unknown>; description?: string; status?: string }

// Governance of the country-specific catalogue + rules — the SOURCE OF TRUTH org.anvaya.one owns and
// serves over dedapi. Every write is audited (hash-chained).
@Injectable()
export class GovernanceService {
  constructor(private readonly dbs: OrgDbService, private readonly audit: AuditService) {}
  private get db() { return this.dbs.db; }

  async listGuidance(country?: string, entityType?: string) {
    const where = [country ? eq(s.guidanceCatalog.country, country) : undefined, entityType ? eq(s.guidanceCatalog.entityType, entityType) : undefined].filter(Boolean);
    const rows = where.length
      ? await this.db.select().from(s.guidanceCatalog).where(and(...where))
      : await this.db.select().from(s.guidanceCatalog);
    return rows.sort((a, b) => a.country.localeCompare(b.country) || a.entityType.localeCompare(b.entityType) || a.sequence - b.sequence);
  }

  async setGuidance(by: OrgPrincipal, g: GuidanceInput) {
    if (!COUNTRIES.includes(g.country)) throw new BadRequestException('Unknown country.');
    if (!KINDS.includes(g.kind)) throw new BadRequestException('Unknown guidance kind.');
    if (!g.entityType?.trim() || !g.label?.trim()) throw new BadRequestException('Type and label are required.');
    const id = g.id?.trim() || `gd_${g.country}_${g.entityType}_${g.kind}_${rid()}`.toLowerCase();
    const now = Date.now();
    const existing = (await this.db.select().from(s.guidanceCatalog).where(eq(s.guidanceCatalog.id, id)))[0];
    const v = {
      country: g.country, entityType: g.entityType.trim(), kind: g.kind, label: g.label.trim(),
      url: g.url?.trim() || null, summary: g.summary?.trim() || null, sequence: g.sequence ?? KINDS.indexOf(g.kind),
      status: g.status ?? 'active', updatedBy: by.userId, updatedAt: now,
    };
    if (existing) {
      await this.db.update(s.guidanceCatalog).set(v).where(eq(s.guidanceCatalog.id, id));
      await this.audit.record('guidance', 'UPDATE', id, by.userId, existing, v);
    } else {
      await this.db.insert(s.guidanceCatalog).values({ id, governedBy: 'org.anvaya.one', createdAt: now, ...v });
      await this.audit.record('guidance', 'INSERT', id, by.userId, undefined, v);
    }
    return { id };
  }

  async deleteGuidance(by: OrgPrincipal, id: string) {
    await this.db.delete(s.guidanceCatalog).where(eq(s.guidanceCatalog.id, id));
    await this.audit.record('guidance', 'DELETE', id, by.userId);
    return { ok: true as const };
  }

  async listRules(country?: string, entityType?: string) {
    const where = [country ? eq(s.governanceRules.country, country) : undefined, entityType ? eq(s.governanceRules.entityType, entityType) : undefined].filter(Boolean);
    const rows = where.length
      ? await this.db.select().from(s.governanceRules).where(and(...where))
      : await this.db.select().from(s.governanceRules);
    return rows.sort((a, b) => a.country.localeCompare(b.country) || a.entityType.localeCompare(b.entityType));
  }

  async setRule(by: OrgPrincipal, r: RuleInput) {
    if (!COUNTRIES.includes(r.country)) throw new BadRequestException('Unknown country.');
    if (!RULE_KINDS.includes(r.ruleKind)) throw new BadRequestException('Unknown rule kind.');
    if (!r.entityType?.trim()) throw new BadRequestException('Type is required.');
    const id = r.id?.trim() || `gr_${rid()}`;
    const now = Date.now();
    const existing = (await this.db.select().from(s.governanceRules).where(eq(s.governanceRules.id, id)))[0];
    const v = {
      country: r.country, entityType: r.entityType.trim(), ruleKind: r.ruleKind, config: r.config ?? {},
      description: r.description?.trim() || null, status: r.status ?? 'active', updatedBy: by.userId, updatedAt: now,
    };
    if (existing) {
      await this.db.update(s.governanceRules).set(v).where(eq(s.governanceRules.id, id));
      await this.audit.record('rule', 'UPDATE', id, by.userId, existing, v);
    } else {
      await this.db.insert(s.governanceRules).values({ id, createdAt: now, ...v });
      await this.audit.record('rule', 'INSERT', id, by.userId, undefined, v);
    }
    return { id };
  }

  async deleteRule(by: OrgPrincipal, id: string) {
    await this.db.delete(s.governanceRules).where(eq(s.governanceRules.id, id));
    await this.audit.record('rule', 'DELETE', id, by.userId);
    return { ok: true as const };
  }

  meta() {
    return { countries: COUNTRIES as RegionCode[], kinds: KINDS, ruleKinds: RULE_KINDS };
  }
}
