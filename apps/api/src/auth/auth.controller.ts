import { Body, Controller, Get, Inject, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { RegionCode } from '@anvaya/contracts';
import { AuthService, type Principal } from './auth.service';
import { signSession, verifySession, parseSessionPayload } from './session';
import { APP_CONFIG } from '../core.module';
import type { AppConfig } from '../config';

const COOKIE = 'anv_session';

interface SignupBody {
  displayName: string; email: string; country?: RegionCode; region?: RegionCode;
  mobile?: string; preferredLanguage?: string; password?: string;
}
interface LoginBody { email: string; password: string }

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, @Inject(APP_CONFIG) private readonly cfg: AppConfig) {}

  @Post('signup')
  async signup(@Body() b: SignupBody, @Res({ passthrough: true }) res: Response) {
    const region = (b.country ?? b.region ?? this.cfg.defaultRegion) as RegionCode;
    const p = await this.auth.signup({
      displayName: b.displayName, email: b.email, region,
      mobile: b.mobile, preferredLanguage: b.preferredLanguage, password: b.password,
    });
    this.setCookie(res, p);
    return p;
  }

  @Post('login')
  async login(@Body() b: LoginBody, @Res({ passthrough: true }) res: Response) {
    const p = await this.auth.login(b.email, b.password);
    this.setCookie(res, p);
    return p;
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  }

  @Post('region')
  async changeRegion(@Req() req: Request, @Body() b: { region: RegionCode }, @Res({ passthrough: true }) res: Response) {
    const p = this.principal(req);
    if (!p) throw new UnauthorizedException();
    const next = await this.auth.changeRegion(p, b.region);
    this.setCookie(res, next); // re-issue session with the new region
    return { region: next.region };
  }

  @Get('me')
  async me(@Req() req: Request) {
    const p = this.principal(req);
    if (!p) throw new UnauthorizedException();
    return this.auth.me(p);
  }

  /** All accounts this login can switch between (e.g. an India account + a UK account). */
  @Get('accounts')
  async accounts(@Req() req: Request) {
    const p = this.principal(req);
    if (!p) throw new UnauthorizedException();
    return this.auth.accounts(p);
  }

  /** Create an additional account in another country, owned by the same login. */
  @Post('accounts')
  async addAccount(@Req() req: Request, @Body() b: { region: RegionCode; label?: string }, @Res({ passthrough: true }) res: Response) {
    const p = this.principal(req);
    if (!p) throw new UnauthorizedException();
    const next = await this.auth.addAccount(p, b.region, b.label?.trim() || `My ${b.region} family`);
    this.setCookie(res, next); // switch to the newly created account
    return this.auth.me(next);
  }

  /** Switch the active account; re-issues the session cookie bound to the new circle. */
  @Post('switch')
  async switch(@Req() req: Request, @Body() b: { circleId: string }, @Res({ passthrough: true }) res: Response) {
    const p = this.principal(req);
    if (!p) throw new UnauthorizedException();
    const next = await this.auth.switchAccount(p, b.circleId);
    this.setCookie(res, next);
    return this.auth.me(next);
  }

  private principal(req: Request): Principal | null {
    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    const payload = verifySession(cookies?.[COOKIE], this.cfg.sessionSecret);
    const parts = parseSessionPayload(payload);
    if (!parts) return null;
    return { userId: parts.userId, region: parts.region as RegionCode, circleId: parts.circleId };
  }

  private setCookie(res: Response, p: Principal) {
    // Encode the active account (circleId) in the session so multi-account logins resume
    // the same account on the next request; legacy single-account cookies omit it.
    const payload = p.circleId ? `${p.userId}:${p.region}:${p.circleId}` : `${p.userId}:${p.region}`;
    res.cookie(COOKIE, signSession(payload, this.cfg.sessionSecret), {
      httpOnly: true, sameSite: 'lax', secure: true, maxAge: 7 * 24 * 3600 * 1000, path: '/',
    });
  }
}
