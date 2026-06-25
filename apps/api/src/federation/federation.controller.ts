import { Controller, Get, Query, UseGuards } from '@nestjs/common';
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
  async search(@CurrentUser() p: Principal, @Query('q') q?: string) {
    const query = (q ?? '').trim();
    const results = query.length >= 2 ? await this.org.searchByName(p.region, query, 6) : [];
    return { query, results };
  }
}
