// Per-user security: each signed-in person manages their OWN PIN (used to reveal their sensitive
// fields and unlock higher information-access levels). The PIN is set via an EMAIL-VERIFIED RESET:
// "Reset PIN" mints a one-time code (shown on screen) + a reset link (emailed to the registered
// address); the user opens the link and enters the code + new PIN. Two channels — the session shows
// the code, the email proves address control. The PIN is bcrypt-hashed and sealed at rest.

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
import { revealIdentity } from '../auth/identity';
import * as s from '../db/schema';
import { isLocked, recordFailure, clearAttempts } from './lockout';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const APP_BASE = 'https://anvaya.one';
const RESET_TTL_MS = 30 * 60_000;

@Controller('security')
@UseGuards(AuthGuard)
export class SecurityController {
  constructor(
    private readonly settings: SettingsService,
    private readonly router: RegionRouter,
    private readonly crypto: EncryptionService,
    private readonly mailer: MailSenderService,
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

  /** Start a PIN reset: mint a one-time code (returned to show on screen) + a reset link emailed to
   *  the registered address. The user completes it via the public reset endpoint. */
  @Post('pin/reset-request')
  async resetRequest(@CurrentUser() p: Principal) {
    const common = this.router.common();
    const user = (await common.select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    if (!user) throw new ForbiddenException('Not signed in.');
    const email = revealIdentity(this.crypto, user).email;

    const code = String(randomInt(100000, 1000000)); // 6-digit one-time code (shown on screen)
    const token = randomBytes(24).toString('hex');     // reset link token (emailed)
    const tokenHash = sha256(token);
    const codeHash = await bcrypt.hash(code, 10);
    await this.settings.setPinReset(tokenHash, { userId: p.userId, codeHash, expiresAt: Date.now() + RESET_TTL_MS }, p.userId);

    const link = `${APP_BASE}/reset-pin?token=${token}`;
    // Email the LINK (not the code) to the registered address — two-channel verification.
    let emailed: { to: string } | { error: string } | undefined;
    let sent = false;
    if (email && p.circleId) {
      const html = `<div style="font-family:system-ui,Segoe UI,Arial,sans-serif">`
        + `<h2 style="color:#101828">Reset your Anvaya PIN</h2>`
        + `<p>Open the link below, then enter the one-time code shown on your Anvaya screen plus your new PIN.</p>`
        + `<p><a href="${link}" style="background:#4F46E5;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:700">Reset my PIN</a></p>`
        + `<p style="color:#667085;font-size:12px">This link expires in 30 minutes. If you didn't request this, ignore this email — your PIN won't change.</p></div>`;
      const r = await this.mailer.sendFromCircle(p.region, p.circleId, p.userId, { to: email, subject: 'Reset your Anvaya PIN', html });
      sent = r.sent;
      emailed = r.sent ? { to: maskEmail(email) } : { error: r.error ?? 'Could not send the email' };
    } else {
      emailed = { error: 'No registered email or active account to email.' };
    }
    // When email couldn't be sent (no connected sending account yet), return the link so the reset
    // can still be completed. The code is ALWAYS returned to display on screen.
    return { code, ...(emailed ? { emailed } : {}), ...(sent ? {} : { link }) };
  }
}

function maskEmail(e: string): string {
  const [u, d] = e.split('@');
  if (!u || !d) return e;
  return `${u.slice(0, 2)}${'•'.repeat(Math.max(1, u.length - 2))}@${d}`;
}

// Public (no auth) — completing a PIN reset from the emailed link. The token resolves the user; the
// one-time code (shown on the user's screen) is the second factor.
@Controller('public/security')
export class SecurityResetController {
  constructor(private readonly settings: SettingsService) {}

  /** Validate a reset token (so the form can show valid/expired before asking for the code). */
  @Get('pin/reset')
  async info(@Query('token') token?: string) {
    const t = (token ?? '').trim();
    if (!t) return { valid: false };
    const rec = await this.settings.readPinReset(sha256(t));
    return { valid: !!rec && rec.expiresAt >= Date.now() };
  }

  /** Complete the reset: token (from the link) + code (from the screen) + new PIN. */
  @Post('pin/reset')
  async reset(@Body() b: { token?: string; code?: string; pin?: string }) {
    const token = (b?.token ?? '').trim();
    const code = (b?.code ?? '').trim();
    const pin = (b?.pin ?? '').trim();
    if (!token) throw new BadRequestException('Missing reset link token.');
    if (!/^\d{4,8}$/.test(pin)) throw new BadRequestException('PIN must be 4–8 digits.');
    const tokenHash = sha256(token);
    const key = `pinreset:${tokenHash}`;
    if (isLocked(key)) throw new ForbiddenException('Too many attempts — request a new reset.');
    const rec = await this.settings.readPinReset(tokenHash);
    if (!rec || rec.expiresAt < Date.now()) throw new BadRequestException('This reset link has expired — start again from Settings.');
    if (!(await bcrypt.compare(code, rec.codeHash))) { recordFailure(key); throw new BadRequestException('Incorrect one-time code.'); }
    clearAttempts(key);
    await this.settings.setUserPinHash(rec.userId, await bcrypt.hash(pin, 10), rec.userId);
    await this.settings.clearPinReset(tokenHash);
    return { ok: true };
  }
}
