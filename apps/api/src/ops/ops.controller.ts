// Operations readout — lets the admin see the live topology: the Common DB, each country
// cell's DB, each country fabric SERVICE (pinged by the gateway), and the integrity of each
// region's tamper-evident audit chain. Read-only.

import http from 'node:http';
import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { verifyChain } from '@anvaya/domain';
import type { AuditLogEntry, AuditOperation, RegionCode } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { Principal } from '../auth/auth.service';
import { APP_CONFIG } from '../core.module';
import type { AppConfig } from '../config';
import * as s from '../db/schema';

const REGIONS: RegionCode[] = ['IN', 'UK', 'US'];

async function pingDb(fn: () => Promise<unknown>): Promise<'up' | 'down'> {
  try { await fn(); return 'up'; } catch { return 'down'; }
}

function pingHttp(url: string): Promise<'up' | 'down'> {
  return new Promise((resolve) => {
    try {
      const u = new URL(url);
      const req = http.get({ hostname: u.hostname, port: u.port || 80, path: u.pathname, timeout: 3000 }, (res) => {
        res.resume();
        resolve((res.statusCode ?? 500) < 500 ? 'up' : 'down');
      });
      req.on('error', () => resolve('down'));
      req.on('timeout', () => { req.destroy(); resolve('down'); });
    } catch { resolve('down'); }
  });
}

@Controller('ops')
@UseGuards(AuthGuard)
export class OpsController {
  constructor(private readonly router: RegionRouter, @Inject(APP_CONFIG) private readonly cfg: AppConfig) {}

  /** Live health of the Common DB + each country cell (DB + fabric service). */
  @Get('cells')
  async cells() {
    const common = await pingDb(() => this.router.common().execute(sql`select 1`));
    const cells = [];
    for (const region of REGIONS) {
      const db = await pingDb(() => this.router.db(region).execute(sql`select 1`));
      const service = await pingHttp(`${this.cfg.fabricUrls[region]}/health`);
      cells.push({ region, db, service });
    }
    return { role: this.cfg.fabricRole, common, cells };
  }

  /** Verify a region's tamper-evident audit chain (recompute + link check). */
  @Get('audit/verify')
  async auditVerify(@CurrentUser() p: Principal, @Query('region') region?: string) {
    const r = (region as RegionCode) ?? p.region;
    const rows = await this.router.db(r).select().from(s.auditLog).orderBy(asc(s.auditLog.changedAt));
    return { region: r, ...verifyChain(rows.map(toEntry)) };
  }

  /** Recent audit entries for a region + the chain verification — powers the investigate view.
   *  Optional ?entity / ?op filters; newest first, capped. */
  @Get('audit')
  async audit(
    @CurrentUser() p: Principal,
    @Query('region') region?: string,
    @Query('entity') entity?: string,
    @Query('op') op?: string,
  ) {
    const r = (region as RegionCode) ?? p.region;
    const db = this.router.db(r);
    const all = await db.select().from(s.auditLog).orderBy(asc(s.auditLog.changedAt));
    const verification = verifyChain(all.map(toEntry)); // verify over the FULL chain
    const where = [
      ...(entity ? [eq(s.auditLog.entity, entity)] : []),
      ...(op ? [eq(s.auditLog.operation, op)] : []),
    ];
    const rows = await db.select().from(s.auditLog)
      .where(where.length ? and(...where) : undefined)
      .orderBy(desc(s.auditLog.changedAt)).limit(200);
    return { region: r, verification, entries: rows };
  }
}

function toEntry(x: typeof s.auditLog.$inferSelect): AuditLogEntry {
  return {
    id: x.id, entity: x.entity, operation: x.operation as AuditOperation, rowId: x.rowId,
    beforeHash: x.beforeHash ?? undefined, afterHash: x.afterHash ?? undefined,
    prevEntryHash: x.prevEntryHash ?? undefined, entryHash: x.entryHash,
    changedBy: x.changedBy, changedAt: x.changedAt,
  };
}
