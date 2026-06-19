import { Body, Controller, Get, Inject, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { RegionCode } from '@anvaya/contracts';
import { AuthService, type Principal } from './auth.service';
import { signSession, verifySession } from './session';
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

  private principal(req: Request): Principal | null {
    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    const payload = verifySession(cookies?.[COOKIE], this.cfg.sessionSecret);
    if (!payload) return null;
    const idx = payload.lastIndexOf(':');
    if (idx <= 0) return null;
    return { userId: payload.slice(0, idx), region: payload.slice(idx + 1) as RegionCode };
  }

  private setCookie(res: Response, p: Principal) {
    res.cookie(COOKIE, signSession(`${p.userId}:${p.region}`, this.cfg.sessionSecret), {
      httpOnly: true, sameSite: 'lax', secure: true, maxAge: 7 * 24 * 3600 * 1000, path: '/',
    });
  }
}
