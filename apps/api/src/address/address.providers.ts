// Address lookup providers — per-country, REAL. UK uses postcodes.io (free, keyless); India
// and US use Google Geocoding (needs GOOGLE_MAPS_API_KEY). Runs on the COUNTRY fabric cell
// (region-scoped) — never the common/control plane. Returns structured candidates the capture
// form fills in. Network failures degrade to an empty result (the form stays manual).

import type { RegionCode } from '@anvaya/contracts';

export interface AddressCandidate {
  label: string; // human-readable summary
  line1?: string; line2?: string; city?: string; locality?: string; district?: string;
  county?: string; state?: string; postcode?: string; pinCode?: string; zip?: string;
  country?: string;
}

export function providerInfo(region: RegionCode): { provider: string; configured: boolean } {
  if (region === 'UK') return { provider: 'postcodes.io', configured: true };
  if (region === 'IN' || region === 'US') return { provider: 'google', configured: Boolean(process.env.GOOGLE_MAPS_API_KEY) };
  return { provider: 'none', configured: false };
}

async function getJson(url: string, headers?: Record<string, string>): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, ...(headers ? { headers } : {}) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

const UK_POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

// UK — postcodes.io. A full postcode resolves to its area (district/county/postcode); a
// partial returns matching postcodes to pick from. (House-level needs a paid provider e.g.
// Ideal Postcodes — slot it in here behind IDEAL_POSTCODES_KEY when available.)
async function lookupUK(q: string): Promise<AddressCandidate[]> {
  const term = q.trim();
  if (UK_POSTCODE.test(term)) {
    const data = await getJson(`https://api.postcodes.io/postcodes/${encodeURIComponent(term)}`) as { result?: Record<string, string> } | null;
    const r = data?.result;
    if (!r) return [];
    return [{
      label: [r.admin_ward, r.admin_district, r.postcode].filter(Boolean).join(', '),
      city: r.admin_district || r.parliamentary_constituency, county: r.admin_county || undefined,
      postcode: r.postcode, country: r.country,
    }];
  }
  const data = await getJson(`https://api.postcodes.io/postcodes/${encodeURIComponent(term)}/autocomplete`) as { result?: string[] | null } | null;
  const list = data?.result ?? [];
  return list.slice(0, 10).map((pc) => ({ label: pc, postcode: pc }));
}

// India / US — Google Geocoding. Parses address_components into structured fields.
async function lookupGoogle(q: string, region: RegionCode): Promise<AddressCandidate[]> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return [];
  const cc = region === 'IN' ? 'in' : 'us';
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(q)}&region=${cc}&key=${key}`;
  const data = await getJson(url) as { results?: GoogleResult[] } | null;
  return (data?.results ?? []).slice(0, 8).map((res) => mapGoogle(res, region));
}

interface GoogleResult { formatted_address: string; address_components: { long_name: string; short_name: string; types: string[] }[] }

function mapGoogle(res: GoogleResult, region: RegionCode): AddressCandidate {
  const pick = (type: string) => res.address_components.find((c) => c.types.includes(type))?.long_name;
  const streetNo = pick('street_number');
  const route = pick('route');
  const line1 = [streetNo, route].filter(Boolean).join(' ') || undefined;
  const city = pick('locality') || pick('postal_town');
  const district = pick('administrative_area_level_2');
  const state = pick('administrative_area_level_1');
  const postal = pick('postal_code');
  const base: AddressCandidate = { label: res.formatted_address, line1, city, district, state, country: pick('country') };
  if (region === 'IN') { base.locality = pick('sublocality') || pick('neighborhood'); base.pinCode = postal; }
  else { base.zip = postal; }
  return base;
}

export async function lookupAddress(region: RegionCode, q: string): Promise<AddressCandidate[]> {
  if (!q || !q.trim()) return [];
  if (region === 'UK') return lookupUK(q);
  if (region === 'IN' || region === 'US') return lookupGoogle(q, region);
  return [];
}
