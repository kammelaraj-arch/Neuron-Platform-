// Address lookup — region-routed to the country fabric's configured provider (UK postcodes.io,
// IN/US Google). The gateway proxies /address to the caller's country cell, so the provider +
// any key live in that cell's fabric, never the common plane.

import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { Principal } from '../auth/auth.service';
import { SettingsService } from '../settings/settings.service';
import { lookupAddress, resolveAddress, reverseAddress, providerInfo, probeGoogleStatus, type AddressCandidate, type AddressKeys } from './address.providers';

const REGIONS = ['IN', 'UK', 'US'] as const;
const pickRegion = (region: string | undefined, fallback: Principal['region']): Principal['region'] =>
  (REGIONS as readonly string[]).includes(region ?? '') ? (region as Principal['region']) : fallback;

@Controller('address')
@UseGuards(AuthGuard)
export class AddressController {
  constructor(private readonly settings: SettingsService) {}

  // Provider API keys come from the COUNTRY FABRIC configuration (a google_maps / ideal_postcodes
  // data source added in Platform Admin). The Google Maps key is OPERATIONAL config (not personal
  // data), so it resolves across cells — configure it once and address search + the map picker work
  // for every country (India / UK / US). Ideal Postcodes stays UK-specific.
  private async googleField(region: Principal['region'], field: string): Promise<string | undefined> {
    for (const r of [region, ...REGIONS.filter((x) => x !== region)] as Principal['region'][]) {
      const v = await this.settings.resolveByKind(r, 'google_maps', field);
      if (v) return v;
    }
    return undefined;
  }
  private async keys(region: Principal['region']): Promise<AddressKeys> {
    const googleMapsKey = await this.googleField(region, 'api_key');
    const idealKey = await this.settings.resolveByKind(region, 'ideal_postcodes', 'api_key');
    return { ...(googleMapsKey ? { googleMapsKey } : {}), ...(idealKey ? { idealKey } : {}) };
  }

  /** Which address provider this region's fabric uses, whether it's configured, and — when a Google
   *  key is set — a LIVE probe of that key (so the admin can confirm Places works end-to-end, or see
   *  the exact Google error). Use `?probe=1` to run the live check. */
  @Get('provider')
  async provider(@CurrentUser() p: Principal, @Query('region') region?: string, @Query('probe') probe?: string) {
    const r = pickRegion(region, p.region);
    const keys = await this.keys(r);
    const info = providerInfo(r, keys);
    const google = probe && keys.googleMapsKey ? await probeGoogleStatus(keys.googleMapsKey) : undefined;
    return { region: r, ...info, ...(google ? { google } : {}) };
  }

  /** Search addresses for a region. Defaults to the caller's region, but an explicit `region`
   *  (the country profile being filled, e.g. a UK owner entering their India-resident parent's
   *  address) selects THAT country's provider — so an India lookup never returns UK results. */
  @Get('lookup')
  async lookup(@CurrentUser() p: Principal, @Query('q') q?: string, @Query('region') region?: string): Promise<{ provider: string; configured: boolean; candidates: AddressCandidate[] }> {
    const r = pickRegion(region, p.region);
    const keys = await this.keys(r);
    const info = providerInfo(r, keys);
    const candidates = info.configured ? await lookupAddress(r, q ?? '', keys) : [];
    return { ...info, candidates };
  }

  /** Resolve a Google Places prediction (place id) to its full structured address. */
  @Get('resolve')
  async resolve(@CurrentUser() p: Principal, @Query('placeId') placeId?: string, @Query('region') region?: string): Promise<{ candidate: AddressCandidate | null }> {
    const r = pickRegion(region, p.region);
    return { candidate: placeId ? await resolveAddress(r, placeId, await this.keys(r)) : null };
  }

  /** Reverse-geocode a dropped/dragged map pin to a full structured address. */
  @Get('reverse')
  async reverse(@CurrentUser() p: Principal, @Query('lat') lat?: string, @Query('lng') lng?: string, @Query('region') region?: string): Promise<{ candidate: AddressCandidate | null }> {
    const r = pickRegion(region, p.region);
    return { candidate: await reverseAddress(r, Number(lat), Number(lng), await this.keys(r)) };
  }

  /** Whether an interactive Google map is configured for this region (and the browser key if so).
   *  Powers the OPTIONAL "pick on a map" button — the key is a browser key (restrict it by HTTP
   *  referrer in Google Cloud). Absent ⇒ the control hides the map button. */
  @Get('map-config')
  async mapConfig(@CurrentUser() p: Principal, @Query('region') region?: string): Promise<{ configured: boolean; key?: string }> {
    const r = pickRegion(region, p.region);
    // Prefer the REFERRER-RESTRICTED browser key for the in-page Maps JS map; fall back to the
    // server key when no separate browser key is configured (single-key setups still work). Both
    // resolve across cells, so the map + Street View work for UK/US once configured anywhere.
    const browser = await this.googleField(r, 'browser_key');
    const key = browser || (await this.keys(r)).googleMapsKey;
    return key ? { configured: true, key } : { configured: false };
  }
}
