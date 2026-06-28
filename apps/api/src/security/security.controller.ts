// Per-user security: each signed-in person manages their OWN PIN (used to reveal their sensitive
// fields, e.g. date of birth). The PIN is bcrypt-hashed and sealed at rest; never returned in the
// clear. Verification is rate-limited. This is the per-user foundation for the L0–L3 access levels
// (backlog SEC-010/SEC-011); the fabric-wide admin PIN stays separate.

import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Post, Put, UseGuards } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { Principal } from '../auth/auth.service';
import { SettingsService } from '../settings/settings.service';
import { isLocked, recordFailure, clearAttempts } from './lockout';

@Controller('security')
@UseGuards(AuthGuard)
export class SecurityController {
  constructor(private readonly settings: SettingsService) {}

  /** Whether the caller has a PIN set. */
  @Get('pin')
  async status(@CurrentUser() p: Principal) {
    return { configured: await this.settings.userPinConfigured(p.userId) };
  }

  /** Set or change the PIN (4–8 digits). Changing requires the current PIN. */
  @Put('pin')
  async setPin(@CurrentUser() p: Principal, @Body() b: { pin?: string; currentPin?: string }) {
    const pin = (b?.pin ?? '').trim();
    if (!/^\d{4,8}$/.test(pin)) throw new BadRequestException('PIN must be 4–8 digits.');
    const existing = await this.settings.readUserPinHash(p.userId);
    if (existing && !(await bcrypt.compare((b?.currentPin ?? '').trim(), existing))) {
      throw new ForbiddenException('Current PIN is incorrect.');
    }
    await this.settings.setUserPinHash(p.userId, await bcrypt.hash(pin, 10), p.userId);
    return { ok: true };
  }

  /** Remove the PIN (requires the current PIN). */
  @Delete('pin')
  async clearPin(@CurrentUser() p: Principal, @Body() b: { currentPin?: string }) {
    const existing = await this.settings.readUserPinHash(p.userId);
    if (existing && !(await bcrypt.compare((b?.currentPin ?? '').trim(), existing))) {
      throw new ForbiddenException('Current PIN is incorrect.');
    }
    await this.settings.clearUserPin(p.userId);
    return { ok: true };
  }

  /** Verify a PIN to reveal sensitive fields. Rate-limited. `configured:false` ⇒ no PIN set yet. */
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
}
