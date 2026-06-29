import { Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { guidanceSeedFor, complianceSeedFor, type GuidanceItem, type ComplianceNote, type RegionCode } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { SettingsService, isFabric, type Fabric } from '../settings/settings.service';
import * as s from '../db/schema';

// Federation link to the (separate) Organisation platform — a PRIVILEGED, trusted inter-platform
// connection (Anvaya's federation plane), distinct from external 3rd-party sources. Each registry is
// PER-COUNTRY: Companies House is UK-only, configured under the UK fabric; India/US use their own.
// Lookups resolve the registry for the CALLER'S region; with none configured we serve the built-in
// `org_mock` directory so the seam works end-to-end. No shared DB.
export interface FederatedOrg { ref: string; name: string; domains: string[]; sector: string | null; country: string | null; verified: boolean }

@Injectable()
export class OrgFederationService {
  constructor(private readonly router: RegionRouter, private readonly settings: SettingsService) {}

  // Federation registries are country-specific connections, configured under THAT country's fabric
  // (e.g. Companies House under UK). Resolve from the caller's region fabric only.
  private async fedConfig(region: string, kind: string, key: string): Promise<string | undefined> {
    const fabric: Fabric = isFabric(region) ? region : 'MAIN';
    return (await this.settings.resolveByKind(fabric, kind, key)) || undefined;
  }

  /** Resolve an organisation by one of its email/web domains, scoped to the caller's region. */
  async lookupByDomain(region: string, domain: string): Promise<FederatedOrg | null> {
    const d = domain.trim().toLowerCase();
    if (!d) return null;
    // 1) Live Org platform, if the federation connection is configured for this region (privileged).
    const live = await this.lookupLive(region, d);
    if (live !== undefined) return live;
    // 2) Otherwise the built-in mock directory (Common DB) — the seam works before the platform exists.
    const row = (await this.router.common().select().from(s.orgMock).where(sql`${d} = ANY(${s.orgMock.domains})`))[0];
    return row ? this.toOrg(row) : null;
  }

  /** Call the configured Org-platform federation endpoint. Returns undefined when NOT configured
   *  (caller falls back to the mock); null/value when configured (live answer, even if "not found"). */
  private async lookupLive(region: string, domain: string): Promise<FederatedOrg | null | undefined> {
    const endpoint = await this.fedConfig(region, 'org_federation', 'endpoint');
    if (!endpoint) return undefined;
    try {
      const token = await this.fedConfig(region, 'org_federation', 'api_key');
      const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}domain=${encodeURIComponent(domain)}`;
      const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) return null;
      const j = (await res.json()) as { found?: FederatedOrg | null };
      return j.found ?? null;
    } catch { return null; }
  }

  /** Resolve by the global org ref (e.g. when re-verifying a stored company link). */
  async lookupByRef(ref: string): Promise<FederatedOrg | null> {
    const row = (await this.router.common().select().from(s.orgMock).where(eq(s.orgMock.id, ref)))[0];
    return row ? this.toOrg(row) : null;
  }

  /** Search organisations by NAME for the caller's region. UK → live Companies House (when its key
   *  is configured under the UK fabric); otherwise a name search over the mock directory. */
  async searchByName(region: string, query: string, limit = 6): Promise<FederatedOrg[]> {
    const q = query.trim();
    if (q.length < 2) return [];
    // 1) Governed channel FIRST: org.anvaya.one via dedapi (the single source of truth for company
    //    verification). Repointable by config; no client-hardcoded directory.
    const dedapi = await this.companiesDedapiSearch(region, q, limit);
    if (dedapi !== undefined) return dedapi;
    // 2) Direct Companies House, if a key is configured under this (UK) fabric (pre-dedapi fallback).
    const live = await this.companiesHouseSearch(region, q, limit);
    if (live !== undefined) return live;
    // 3) Built-in mock directory so the seam works before any registry is configured.
    const rows = await this.router.common().select().from(s.orgMock).where(sql`${s.orgMock.name} ILIKE ${'%' + q + '%'}`).limit(limit);
    return rows.map((r) => this.toOrg(r));
  }

  /** Search companies through the GOVERNED dedapi channel (org.anvaya.one) when the region's
   *  `org_federation` endpoint is configured. undefined ⇒ not configured / org says CH not set up
   *  there (caller falls back); [] ⇒ configured but no match. */
  private async companiesDedapiSearch(region: string, query: string, limit: number): Promise<FederatedOrg[] | undefined> {
    const endpoint = await this.fedConfig(region, 'org_federation', 'endpoint');
    if (!endpoint) return undefined;
    try {
      const token = await this.fedConfig(region, 'org_federation', 'api_key');
      const base = endpoint.replace(/\/+$/, '');
      const res = await fetch(`${base}/companies/search?q=${encodeURIComponent(query)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) return [];
      const j = (await res.json()) as { configured?: boolean; items?: Array<{ number: string; name: string; status?: string; address?: string }> };
      if (j.configured === false) return undefined; // org reachable but its CH key isn't set → fall back
      return (j.items ?? []).slice(0, limit).map((i) => ({
        ref: `ch://companieshouse.gov.uk/${i.number}`,
        name: i.name,
        domains: [],
        sector: i.address ? `Companies House · ${i.address}` : (i.status ? `Companies House · ${i.status}` : 'Companies House'),
        country: 'UK',
        verified: true,
      }));
    } catch { return []; }
  }

  /** Call Companies House (UK registry) when its key is configured under the caller's (UK) fabric.
   *  Basic auth, key as username. undefined ⇒ not configured (caller falls back to the mock). */
  private async companiesHouseSearch(region: string, query: string, limit: number): Promise<FederatedOrg[] | undefined> {
    const key = await this.fedConfig(region, 'companies_house', 'api_key');
    if (!key) return undefined;
    const base = (await this.fedConfig(region, 'companies_house', 'base_url')) || 'https://api.company-information.service.gov.uk';
    try {
      const auth = Buffer.from(`${key}:`).toString('base64');
      const res = await fetch(`${base.replace(/\/+$/, '')}/search/companies?q=${encodeURIComponent(query)}&items_per_page=${limit}`, { headers: { Authorization: `Basic ${auth}` } });
      if (!res.ok) return [];
      const j = (await res.json()) as { items?: Array<{ title?: string; company_number?: string; company_status?: string }> };
      return (j.items ?? []).filter((i) => i.company_number).map((i) => ({
        ref: `ch://companieshouse.gov.uk/${i.company_number}`,
        name: i.title ?? i.company_number ?? 'Company',
        domains: [], sector: i.company_status ? `Companies House · ${i.company_status}` : 'Companies House', country: 'UK', verified: true,
      }));
    } catch { return []; }
  }

  /** Governed country-specific GUIDANCE for an Information-Library type, for the caller's region.
   *  Sourced ONLY through the governed channel: the live org.anvaya.one platform via dedapi when its
   *  `org_federation` endpoint is configured for the region, otherwise the governed reference catalogue
   *  in @anvaya/contracts (the pre-platform fallback — never client-hardcoded). No bypass. */
  async guidance(region: string, entityType: string): Promise<GuidanceItem[]> {
    const type = entityType.trim();
    if (!type) return [];
    const live = await this.guidanceLive(region, type);
    if (live !== undefined) return live;
    return guidanceSeedFor(region as RegionCode, type);
  }

  /** Call the configured dedapi guidance endpoint. undefined ⇒ not configured (caller falls back). */
  private async guidanceLive(region: string, type: string): Promise<GuidanceItem[] | undefined> {
    const endpoint = await this.fedConfig(region, 'org_federation', 'endpoint');
    if (!endpoint) return undefined;
    try {
      const token = await this.fedConfig(region, 'org_federation', 'api_key');
      const base = endpoint.replace(/\/+$/, '');
      const url = `${base}/guidance?type=${encodeURIComponent(type)}&country=${encodeURIComponent(region)}`;
      const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) return [];
      const j = (await res.json()) as { items?: GuidanceItem[] };
      return Array.isArray(j.items) ? j.items : [];
    } catch { return []; }
  }

  /** Governed COMPLIANCE notices (regional law + rights) for a type, for the caller's region. Live
   *  dedapi when configured, else the governed reference catalogue. Country-wide ('*') notices included. */
  async compliance(region: string, entityType: string): Promise<ComplianceNote[]> {
    const type = entityType.trim();
    const live = await this.complianceLive(region, type);
    if (live !== undefined) return live;
    return complianceSeedFor(region as RegionCode, type || undefined);
  }

  private async complianceLive(region: string, type: string): Promise<ComplianceNote[] | undefined> {
    const endpoint = await this.fedConfig(region, 'org_federation', 'endpoint');
    if (!endpoint) return undefined;
    try {
      const token = await this.fedConfig(region, 'org_federation', 'api_key');
      const base = endpoint.replace(/\/+$/, '');
      const url = `${base}/compliance?type=${encodeURIComponent(type)}&country=${encodeURIComponent(region)}`;
      const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) return [];
      const j = (await res.json()) as { notes?: ComplianceNote[] };
      return Array.isArray(j.notes) ? j.notes : [];
    } catch { return []; }
  }

  /** Validate a draft record/profile against the GOVERNED rules (required fields, min age, ID format)
   *  via the dedapi channel. When the org platform isn't configured for the region there are no
   *  governed rules to apply, so it passes (valid) — governance is additive, never a local invention. */
  async validateProfile(region: string, entityType: string, payload: Record<string, unknown>): Promise<{ valid: boolean; issues: { field?: string; message: string }[] }> {
    const endpoint = await this.fedConfig(region, 'org_federation', 'endpoint');
    if (!endpoint) return { valid: true, issues: [] };
    try {
      const token = await this.fedConfig(region, 'org_federation', 'api_key');
      const base = endpoint.replace(/\/+$/, '');
      const res = await fetch(`${base}/validate-profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ country: region, type: entityType, payload }),
      });
      if (!res.ok) return { valid: true, issues: [] };
      const j = (await res.json()) as { valid?: boolean; issues?: { field?: string; message: string }[] };
      return { valid: j.valid !== false, issues: Array.isArray(j.issues) ? j.issues : [] };
    } catch {
      // Never block the user on a governance-channel outage — fail open (the save still records).
      return { valid: true, issues: [] };
    }
  }

  private toOrg(row: typeof s.orgMock.$inferSelect): FederatedOrg {
    return { ref: row.id, name: row.name, domains: row.domains ?? [], sector: row.sector ?? null, country: row.country ?? null, verified: row.verified };
  }
}
