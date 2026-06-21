// Platform Admin → Integrations: manage the integration API keys & OAuth secrets that the
// fabrics use (address lookup, contacts import). Values are stored ENCRYPTED in the Common DB
// by SettingsService; this controller NEVER returns a secret value — only whether each is set
// and its source. Restricted to the PLATFORM ADMIN (the first registered user) so an ordinary
// family member can't read or change platform secrets.

import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Param, Put, UseGuards } from '@nestjs/common';
import { asc } from 'drizzle-orm';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { Principal } from '../auth/auth.service';
import { SettingsService, isKnownSetting } from './settings.service';
import * as s from '../db/schema';

@Controller('admin/settings')
@UseGuards(AuthGuard)
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService, private readonly router: RegionRouter) {}

  // The platform admin is the first registered user (earliest by created_at in the Common DB).
  private async assertAdmin(p: Principal): Promise<void> {
    const first = (await this.router.common().select().from(s.users).orderBy(asc(s.users.createdAt)).limit(1))[0];
    if (!first || first.id !== p.userId) throw new ForbiddenException('Platform admin only');
  }

  @Get()
  async list(@CurrentUser() p: Principal) {
    await this.assertAdmin(p);
    return this.settings.status();
  }

  @Put(':key')
  async set(@CurrentUser() p: Principal, @Param('key') key: string, @Body() body: { value?: string }) {
    await this.assertAdmin(p);
    if (!isKnownSetting(key)) throw new BadRequestException('Unknown setting');
    const value = (body?.value ?? '').trim();
    if (value) await this.settings.set(key, value, p.userId);
    else await this.settings.clear(key);
    return { ok: true };
  }

  @Delete(':key')
  async clear(@CurrentUser() p: Principal, @Param('key') key: string) {
    await this.assertAdmin(p);
    if (!isKnownSetting(key)) throw new BadRequestException('Unknown setting');
    await this.settings.clear(key);
    return { ok: true };
  }
}
