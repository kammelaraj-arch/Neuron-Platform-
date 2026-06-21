// Address lookup — region-routed to the country fabric's configured provider (UK postcodes.io,
// IN/US Google). The gateway proxies /address to the caller's country cell, so the provider +
// any key live in that cell's fabric, never the common plane.

import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { Principal } from '../auth/auth.service';
import { lookupAddress, providerInfo, type AddressCandidate } from './address.providers';

@Controller('address')
@UseGuards(AuthGuard)
export class AddressController {
  /** Which address provider this region's fabric uses, and whether it's configured. */
  @Get('provider')
  provider(@CurrentUser() p: Principal) {
    return { region: p.region, ...providerInfo(p.region) };
  }

  /** Search addresses for the caller's region. Empty candidates if the provider needs a key. */
  @Get('lookup')
  async lookup(@CurrentUser() p: Principal, @Query('q') q?: string): Promise<{ provider: string; configured: boolean; candidates: AddressCandidate[] }> {
    const info = providerInfo(p.region);
    const candidates = info.configured ? await lookupAddress(p.region, q ?? '') : [];
    return { ...info, candidates };
  }
}
