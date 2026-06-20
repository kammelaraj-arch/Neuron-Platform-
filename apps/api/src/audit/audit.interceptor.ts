// Global audit interceptor — records a hash-chained audit entry for every state-changing
// request (and login) automatically, so auditing is built in at every level, not per-handler.
// Best-effort: an audit failure never breaks the request. Reads/sensitive field reveals are
// audited separately (file serve below; field reveals via the control library's onAudit).

import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { Observable, tap } from 'rxjs';
import type { AuditOperation, RegionCode } from '@anvaya/contracts';
import { AuditService } from './audit.service';
import type { Principal } from '../auth/auth.service';

const OP: Record<string, AuditOperation> = { POST: 'INSERT', PUT: 'UPDATE', PATCH: 'UPDATE', DELETE: 'DELETE' };

// Map a request path to the entity/resource it touches.
function entityFromPath(path: string): string {
  if (path.startsWith('/records') && path.includes('/files')) return 'record_files';
  const seg = path.split('/').filter(Boolean)[0] ?? 'unknown';
  return seg === 'circles' ? 'memberships' : seg;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly audit: AuditService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request & { principal?: Principal; params?: Record<string, string> }>();
    return next.handle().pipe(tap((body) => { void this.maybeAudit(req, body); }));
  }

  private async maybeAudit(
    req: Request & { principal?: Principal; params?: Record<string, string> },
    body: unknown,
  ): Promise<void> {
    try {
      const path = req.path;
      const result = body as { userId?: string; region?: string; id?: string } | undefined;
      // Login is region-agnostic (no session yet) — actor comes from the result.
      if (req.method === 'POST' && path === '/auth/login' && result?.userId && result.region) {
        await this.audit.record({ region: result.region as RegionCode, entity: 'auth', operation: 'LOGIN', rowId: result.userId, changedBy: result.userId });
        return;
      }
      const op = OP[req.method];
      if (!op) return; // only state-changing methods (+ login above)
      const p = req.principal;
      if (!p) return; // unauthenticated mutations are rejected upstream
      const rowId = req.params?.id ?? result?.id ?? '';
      await this.audit.record({ region: p.region, entity: entityFromPath(path), operation: op, rowId: String(rowId), changedBy: p.userId });
    } catch {
      /* auditing must never break the request */
    }
  }
}
