// Read-only access to the admin-built VIEW templates for the family app: given an entity + the
// caller's region, return the active quick-card layout so a record renders per the admin's
// template. Auth-gated (any signed-in user), served by the gateway which can read each fabric.

import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { Principal } from '../auth/auth.service';
import { SettingsService, isFabric, type Fabric } from './settings.service';

@Controller('templates')
@UseGuards(AuthGuard)
export class TemplatesController {
  constructor(private readonly settings: SettingsService) {}

  /** The active quick-card template for an entity in a fabric (region), or null. */
  @Get('quick-card')
  async quickCard(@CurrentUser() p: Principal, @Query('entity') entity?: string, @Query('region') region?: string) {
    if (!entity) return { template: null };
    const fabric: Fabric = region && isFabric(region) ? region : p.region;
    const template = await this.settings.quickCardTemplate(fabric, entity);
    return { template };
  }
}
