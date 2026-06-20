// Tamper-evident audit log — appends a hash-chained entry to the audit_log table in the
// actor's region cell, using the @anvaya/domain hash-chain primitive. Appends are serialized
// per region (in-process) so the chain can't fork under concurrency. Never stores plaintext
// or PII — only the operation metadata + optional snapshot hashes.

import { Injectable } from '@nestjs/common';
import { desc } from 'drizzle-orm';
import { appendEntry } from '@anvaya/domain';
import type { AuditLogEntry, AuditOperation, RegionCode } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import * as s from '../db/schema';

const rid = () => Math.random().toString(36).slice(2, 12);

export interface AuditInput {
  region: RegionCode;
  entity: string;
  operation: AuditOperation;
  rowId: string;
  changedBy: string;
  beforeHash?: string;
  afterHash?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly router: RegionRouter) {}

  /** Per-region append queue so concurrent writes link onto the same chain head. */
  private chains = new Map<string, Promise<unknown>>();

  async record(input: AuditInput): Promise<void> {
    const prev = this.chains.get(input.region) ?? Promise.resolve();
    const next = prev
      .then(() => this.append(input))
      .catch((e) => console.warn('audit append failed:', e instanceof Error ? e.message : e));
    this.chains.set(input.region, next);
    await next;
  }

  private async append(input: AuditInput): Promise<void> {
    const db = this.router.db(input.region);
    const last = (await db.select().from(s.auditLog).orderBy(desc(s.auditLog.changedAt)).limit(1))[0];
    const prev: AuditLogEntry | undefined = last
      ? {
          id: last.id, entity: last.entity, operation: last.operation as AuditOperation, rowId: last.rowId,
          beforeHash: last.beforeHash ?? undefined, afterHash: last.afterHash ?? undefined,
          prevEntryHash: last.prevEntryHash ?? undefined, entryHash: last.entryHash,
          changedBy: last.changedBy, changedAt: last.changedAt,
        }
      : undefined;
    const entry = appendEntry(prev, {
      id: `aud_${rid()}`, entity: input.entity, operation: input.operation, rowId: input.rowId,
      changedBy: input.changedBy, changedAt: Date.now(),
      ...(input.beforeHash ? { beforeHash: input.beforeHash } : {}),
      ...(input.afterHash ? { afterHash: input.afterHash } : {}),
    });
    await db.insert(s.auditLog).values({
      id: entry.id, region: input.region, entity: entry.entity, operation: entry.operation, rowId: entry.rowId,
      beforeHash: entry.beforeHash ?? null, afterHash: entry.afterHash ?? null,
      prevEntryHash: entry.prevEntryHash ?? null, entryHash: entry.entryHash,
      changedBy: entry.changedBy, changedAt: entry.changedAt,
    });
  }
}
