// Address lookup — region-routed to the country fabric's configured provider (UK postcodes.io,
// IN/US Google). The gateway proxies /address to the caller's country cell, so the provider +
// any key live in that cell's fabric, never the common plane.

import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { Principal } from '../auth/auth.service';
import { SettingsService } from '../settings/settings.service';
import { lookupAddress, providerInfo, type AddressCandidate, type AddressKeys } from './address.providers';

@Controller('address')
@UseGuards(AuthGuard)
export class AddressController {
  constructor(private readonly settings: SettingsService) {}

  // Provider API keys come from the admin-managed settings store (env is the bootstrap
  // fallback inside SettingsService.resolve).
  private async keys(): Promise<AddressKeys> {
    const googleMapsKey = await this.settings.resolve('GOOGLE_MAPS_API_KEY');
    const idealKey = await this.settings.resolve('IDEAL_POSTCODES_KEY');
    return { ...(googleMapsKey ? { googleMapsKey } : {}), ...(idealKey ? { idealKey } : {}) };
  }

  /** Which address provider this region's fabric uses, and whether it's configured. */
  @Get('provider')
  async provider(@CurrentUser() p: Principal) {
    return { region: p.region, ...providerInfo(p.region, await this.keys()) };
  }

  /** Search addresses for the caller's region. Empty candidates if the provider needs a key. */
  @Get('lookup')
  async lookup(@CurrentUser() p: Principal, @Query('q') q?: string): Promise<{ provider: string; configured: boolean; candidates: AddressCandidate[] }> {
    const keys = await this.keys();
    const info = providerInfo(p.region, keys);
    const candidates = info.configured ? await lookupAddress(p.region, q ?? '', keys) : [];
    return { ...info, candidates };
  }
}
