import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { OrgFederationService } from './org-federation.service';
import { normalizeDomain } from '@anvaya/domain';
import type { Principal } from '../auth/auth.service';

// Federation API to country registries / the (separate) Organisation platform. Registries are
// per-country (UK → Companies House); lookups use the CALLER'S region. Backed by the mock until the
// region's registry is configured, then repointed with no caller change. No shared database.
@Controller('federation')
@UseGuards(AuthGuard)
export class FederationController {
  constructor(private readonly org: OrgFederationService) {}

  /** Look up an organisation by a domain (or an email — we take its domain), for the caller's region. */
  @Get('org')
  async org_(@CurrentUser() p: Principal, @Query('domain') domain?: string) {
    const d = normalizeDomain(domain);
    const found = d ? await this.org.lookupByDomain(p.region, d) : null;
    return { query: d, found };
  }

  /** Search the caller's region registry by name (UK → Companies House when configured, else mock)
   *  — for the "add company" type-ahead so the user can pick a verified organisation. */
  @Get('org/search')
  async search(@CurrentUser() p: Principal, @Query('q') q?: string, @Query('country') country?: string) {
    const query = (q ?? '').trim();
    // Search the record's country registry when given (e.g. a UK bank on a UK record), else the
    // caller's active region. Companies House is UK-only; other countries' registries plug in here.
    const region = (country && ['IN', 'UK', 'US'].includes(country)) ? country : p.region;
    const results = query.length >= 2 ? await this.org.searchByName(region, query, 6) : [];
    return { query, results };
  }

  /** Governed country-specific guidance for an Information-Library type (Passport, Driving licence, …),
   *  for the active profile's country (defaults to the caller's region). Served via the federation
   *  (dedapi) channel — repointable to org.anvaya.one with no client change. */
  @Get('guidance')
  async guidance(@CurrentUser() p: Principal, @Query('type') type?: string, @Query('country') country?: string) {
    const t = (type ?? '').trim();
    const region = (country ?? '').trim() || p.region;
    const items = t ? await this.org.guidance(region, t) : [];
    return { type: t, country: region, governedBy: 'org.anvaya.one', items };
  }

  /** Governed compliance notices (regional law + rights) for a type, for the active profile's country. */
  @Get('compliance')
  async compliance(@CurrentUser() p: Principal, @Query('type') type?: string, @Query('country') country?: string) {
    const t = (type ?? '').trim();
    const region = (country ?? '').trim() || p.region;
    const notes = await this.org.compliance(region, t);
    return { type: t, country: region, governedBy: 'org.anvaya.one', notes };
  }

  /** Validate a draft record/profile against the governed rules before saving (the create/update
   *  trigger). Returns { valid, issues } from the governed channel; passes when none configured. */
  @Post('validate-profile')
  async validateProfile(@CurrentUser() p: Principal, @Body() b: { type?: string; country?: string; payload?: Record<string, unknown> }) {
    const t = (b?.type ?? '').trim();
    const region = (b?.country ?? '').trim() || p.region;
    if (!t) return { valid: true, issues: [] };
    return this.org.validateProfile(region, t, b?.payload ?? {});
  }
}
