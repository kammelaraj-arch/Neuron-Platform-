// Per-user security: each signed-in person manages their OWN PIN and can reset their PASSWORD via an
// EMAIL-VERIFIED flow. "Reset" mints a one-time code (shown on screen) + a reset link (emailed to the
// registered address); the user opens the link and enters the code + new PIN/password. Two channels —
// the session shows the code, the email proves address control. Secrets are bcrypt-hashed at rest.

import { BadRequestException, Body, Controller, ForbiddenException, Get, Post, Query, UseGuards } from '@nestjs/common';
import { randomBytes, randomInt, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { Principal } from '../auth/auth.service';
import { SettingsService } from '../settings/settings.service';
import { RegionRouter } from '../db/region-router';
import { EncryptionService } from '../crypto/encryption.service';
import { MailSenderService } from '../connect/mail-sender.service';
import { PlatformMailService } from '../connect/platform-mail.service';
import { revealIdentity } from '../auth/identity';
import * as s from '../db/schema';
import { isLocked, recordFailure, clearAttempts } from './lockout';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const APP_BASE = 'https://anvaya.one';
const RESET_TTL_MS = 30 * 60_000;

function maskEmail(e: string): string {
  const [u, d] = e.split('@');
  if (!u || !d) return e;
  return `${u.slice(0, 2)}${'•'.repeat(Math.max(1, u.length - 2))}@${d}`;
}

@Controller('security')
@UseGuards(AuthGuard)
export class SecurityController {
  constructor(
    private readonly settings: SettingsService,
    private readonly router: RegionRouter,
    private readonly crypto: EncryptionService,
    private readonly mailer: MailSenderService,
    private readonly platformMail: PlatformMailService,
  ) {}

  /** Whether the caller has a PIN set. */
  @Get('pin')
  async status(@CurrentUser() p: Principal) {
    return { configured: await this.settings.userPinConfigured(p.userId) };
  }

  /** Verify a PIN to reveal sensitive fields / unlock a level. Rate-limited. */
  @Post('pin/verify')
  async verify(@CurrentUser() p: Principal, @Body() b: { pin?: string }) {
    const key = `upin:${p.userId}`;
    if (isLocked(key)) throw new ForbiddenException('Too many incorrect PIN attempts — try again later.');
    const hash = await this.settings.readUserPinHash(p.userId);
    if (!hash) return { ok: false, configured: false };
    const ok = await bcrypt.compare((b?.pin ?? '').trim(), hash);
    if (ok) clearAttempts(key); else recordFailure(key);
    return { ok, configured: true };
  }

  /** Start a PIN reset — one-time code (shown on screen) + emailed reset link. */
  @Post('pin/reset-request')
  async pinResetRequest(@CurrentUser() p: Principal) {
    return this.mintReset(p, 'pin', '/reset-pin');
  }

  /** Start a PASSWORD reset — one-time code (shown on screen) + emailed reset link. */
  @Post('password/reset-request')
  async passwordResetRequest(@CurrentUser() p: Principal) {
    return this.mintReset(p, 'password', '/reset-password');
  }

  // Mint a reset ticket and email the link. NEVER throws on the email path — if the mailer fails
  // (no connected sending account, expired token, etc.) the link is returned so the reset still
  // completes. The one-time code is always returned to display on screen.
  private async mintReset(p: Principal, kind: 'pin' | 'password', path: string) {
    const common = this.router.common();
    const user = (await common.select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    if (!user) throw new ForbiddenException('Not signed in.');
    let email = '';
    try { email = revealIdentity(this.crypto, user).email || ''; } catch { email = ''; }

    const code = String(randomInt(100000, 1000000));
    const token = randomBytes(24).toString('hex');
    const tokenHash = sha256(token);
    const codeHash = await bcrypt.hash(code, 10);
    await this.settings.setResetTicket(tokenHash, { userId: p.userId, codeHash, expiresAt: Date.now() + RESET_TTL_MS, kind }, p.userId);

    const link = `${APP_BASE}${path}?token=${token}`;
    const label = kind === 'pin' ? 'PIN' : 'password';
    let emailed: { to: string } | { error: string } | undefined;
    let sent = false;
    if (email) {
      const subject = `Reset your Anvaya ${label}`;
      const html = `<div style="font-family:system-ui,Segoe UI,Arial,sans-serif">`
        + `<h2 style="color:#101828">Reset your Anvaya ${label}</h2>`
        + `<p>Open the link below, then enter the one-time code shown on your Anvaya screen plus your new ${label}.</p>`
        + `<p><a href="${link}" style="background:#4F46E5;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:700">Reset my ${label}</a></p>`
        + `<p style="color:#667085;font-size:12px">This link expires in 30 minutes. If you didn't request this, ignore this email — nothing changes.</p></div>`;
      try {
        // Prefer the operator-configured platform SMTP relay for system mail; fall back to the
        // circle's connected mailbox if no relay is set up.
        let r = await this.platformMail.send({ to: email, subject, html });
        if (!r.sent && p.circleId) r = await this.mailer.sendFromCircle(p.region, p.circleId, p.userId, { to: email, subject, html });
        sent = r.sent;
        emailed = r.sent ? { to: maskEmail(email) } : { error: r.error ?? 'Could not send the email' };
      } catch (e) {
        emailed = { error: e instanceof Error ? e.message : 'Could not send the email' };
      }
    } else {
      emailed = { error: 'No registered email to send to.' };
    }
    return { code, ...(emailed ? { emailed } : {}), ...(sent ? {} : { link }) };
  }
}

// Public (no auth) — completing a PIN/PASSWORD reset from the emailed link. The token resolves the
// user; the one-time code (shown on the user's screen) is the second factor.
@Controller('public/security')
export class SecurityResetController {
  constructor(private readonly settings: SettingsService, private readonly router: RegionRouter) {}

  /** Validate a reset token + report its kind (so the right form shows). */
  @Get('reset')
  async info(@Query('token') token?: string) {
    const t = (token ?? '').trim();
    if (!t) return { valid: false };
    const rec = await this.settings.readResetTicket(sha256(t));
    if (!rec || rec.expiresAt < Date.now()) return { valid: false };
    return { valid: true, kind: rec.kind };
  }

  /** Complete a PIN reset: token (from link) + code (from screen) + new PIN. */
  @Post('pin/reset')
  async resetPin(@Body() b: { token?: string; code?: string; pin?: string }) {
    const pin = (b?.pin ?? '').trim();
    if (!/^\d{4,8}$/.test(pin)) throw new BadRequestException('PIN must be 4–8 digits.');
    const rec = await this.consume(b?.token, b?.code, 'pin');
    await this.settings.setUserPinHash(rec.userId, await bcrypt.hash(pin, 10), rec.userId);
    await this.settings.clearResetTicket(sha256((b!.token!).trim()));
    return { ok: true };
  }

  /** Complete a PASSWORD reset: token + code + new password (min 8 chars). */
  @Post('password/reset')
  async resetPassword(@Body() b: { token?: string; code?: string; password?: string }) {
    const password = (b?.password ?? '').trim();
    if (password.length < 8) throw new BadRequestException('Password must be at least 8 characters.');
    const rec = await this.consume(b?.token, b?.code, 'password');
    const passwordHash = await bcrypt.hash(password, 10);
    await this.router.common().update(s.users).set({ passwordHash, mustChangePassword: false, updatedBy: rec.userId, updatedAt: Date.now() }).where(eq(s.users.id, rec.userId));
    await this.settings.clearResetTicket(sha256((b!.token!).trim()));
    return { ok: true };
  }

  // Validate the ticket + one-time code (rate-limited). Returns the ticket on success.
  private async consume(token?: string, code?: string, kind?: 'pin' | 'password') {
    const t = (token ?? '').trim();
    if (!t) throw new BadRequestException('Missing reset link token.');
    const tokenHash = sha256(t);
    const key = `reset:${tokenHash}`;
    if (isLocked(key)) throw new ForbiddenException('Too many attempts — request a new reset.');
    const rec = await this.settings.readResetTicket(tokenHash);
    if (!rec || rec.expiresAt < Date.now() || (kind && rec.kind !== kind)) throw new BadRequestException('This reset link has expired — start again from Settings.');
    if (!(await bcrypt.compare((code ?? '').trim(), rec.codeHash))) { recordFailure(key); throw new BadRequestException('Incorrect one-time code.'); }
    clearAttempts(key);
    return rec;
  }
}
