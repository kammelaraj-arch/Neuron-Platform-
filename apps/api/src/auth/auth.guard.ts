import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException, createParamDecorator } from '@nestjs/common';
import type { Request } from 'express';
import type { RegionCode } from '@anvaya/contracts';
import { verifySession } from './session';
import { APP_CONFIG } from '../core.module';
import type { AppConfig } from '../config';
import type { Principal } from './auth.service';

const COOKIE = 'anv_session';

// Guard: requires a valid signed session cookie; attaches the Principal to the request.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request & { principal?: Principal; cookies?: Record<string, string> }>();
    const payload = verifySession(req.cookies?.[COOKIE], this.cfg.sessionSecret);
    if (!payload) throw new UnauthorizedException();
    const idx = payload.lastIndexOf(':');
    if (idx <= 0) throw new UnauthorizedException();
    req.principal = { userId: payload.slice(0, idx), region: payload.slice(idx + 1) as RegionCode };
    return true;
  }
}

// Param decorator to inject the authenticated Principal into a handler.
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): Principal => {
  const req = ctx.switchToHttp().getRequest<Request & { principal?: Principal }>();
  if (!req.principal) throw new UnauthorizedException();
  return req.principal;
});
