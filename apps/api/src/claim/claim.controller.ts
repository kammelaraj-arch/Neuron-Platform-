import { Body, Controller, Get, Inject, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AuthService, type Principal } from '../auth/auth.service';
import { signSession } from '../auth/session';
import { APP_CONFIG } from '../core.module';
import type { AppConfig } from '../config';

const COOKIE = 'anv_session';

interface ClaimBody { token: string; password: string }

/**
 * PUBLIC claim flow (no AuthGuard): a managed family member, invited by their guardian/owner,
 * provisions their own login from a one-time magic link. Gateway-local — it isn't a data-plane
 * proxy prefix, and it must scan all cells to find the invite + Person, so the gateway (which
 * holds every region DB) serves it directly. On success it sets the session cookie (auto-login).
 */
@Controller('claim')
export class ClaimController {
  constructor(private readonly auth: AuthService, @Inject(APP_CONFIG) private readonly cfg: AppConfig) {}

  /** Read-only preview for the landing page: who/which family is being claimed. */
  @Get('info')
  async info(@Query('token') token: string) {
    return this.auth.claimInfo((token ?? '').trim());
  }

  /** Accept the invite, set a password, provision the account, and sign in. */
  @Post()
  async claim(@Body() b: ClaimBody, @Res({ passthrough: true }) res: Response) {
    const p = await this.auth.claimByToken((b.token ?? '').trim(), b.password ?? '');
    this.setCookie(res, p);
    return this.auth.me(p);
  }

  private setCookie(res: Response, p: Principal) {
    const payload = p.circleId ? `${p.userId}:${p.region}:${p.circleId}` : `${p.userId}:${p.region}`;
    res.cookie(COOKIE, signSession(payload, this.cfg.sessionSecret), {
      httpOnly: true, sameSite: 'lax', secure: true, maxAge: 7 * 24 * 3600 * 1000, path: '/',
    });
  }
}
