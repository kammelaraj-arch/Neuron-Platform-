// Structured request logging — one JSON line per request with correlation id, route, status,
// duration and the actor (no PII / secrets / values). The base for observability; OpenTelemetry
// traces/metrics export is the production hardening on top of this (deps, later).

import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import type { Principal } from '../auth/auth.service';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request & { reqId?: string; principal?: Principal }>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const start = Date.now();
    const line = (outcome: 'ok' | 'error') => {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify({
        ts: new Date().toISOString(), level: outcome === 'ok' ? 'info' : 'error',
        reqId: req.reqId, method: req.method, path: req.path, status: res.statusCode,
        durationMs: Date.now() - start, userId: req.principal?.userId, region: req.principal?.region, outcome,
      }));
    };
    return next.handle().pipe(tap({ next: () => line('ok'), error: () => line('error') }));
  }
}
