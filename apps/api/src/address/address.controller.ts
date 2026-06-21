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

  // Provider API keys come from the caller's COUNTRY FABRIC configuration (a google_maps /
  // ideal_postcodes data source added in Platform Admin). Per-fabric, never env.
  private async keys(region: Principal['region']): Promise<AddressKeys> {
    const googleMapsKey = await this.settings.resolveByKind(region, 'google_maps', 'api_key');
    const idealKey = await this.settings.resolveByKind(region, 'ideal_postcodes', 'api_key');
    return { ...(googleMapsKey ? { googleMapsKey } : {}), ...(idealKey ? { idealKey } : {}) };
  }

  /** Which address provider this region's fabric uses, and whether it's configured. */
  @Get('provider')
  async provider(@CurrentUser() p: Principal) {
    return { region: p.region, ...providerInfo(p.region, await this.keys(p.region)) };
  }

  /** Search addresses for the caller's region. Empty candidates if the provider needs a key. */
  @Get('lookup')
  async lookup(@CurrentUser() p: Principal, @Query('q') q?: string): Promise<{ provider: string; configured: boolean; candidates: AddressCandidate[] }> {
    const keys = await this.keys(p.region);
    const info = providerInfo(p.region, keys);
    const candidates = info.configured ? await lookupAddress(p.region, q ?? '', keys) : [];
    return { ...info, candidates };
  }
}
