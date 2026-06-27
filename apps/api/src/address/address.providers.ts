// Address lookup providers — per-country, REAL. UK uses postcodes.io (free, keyless); India
// and US use Google Geocoding (needs GOOGLE_MAPS_API_KEY). Runs on the COUNTRY fabric cell
// (region-scoped) — never the common/control plane. Returns structured candidates the capture
// form fills in. Network failures degrade to an empty result (the form stays manual).

import type { RegionCode } from '@anvaya/contracts';

export interface AddressCandidate {
  id?: string; // provider's stable unique key (e.g. Ideal Postcodes UDPRN) when available
  label: string; // human-readable summary
  line1?: string; line2?: string; city?: string; locality?: string; district?: string;
  county?: string; state?: string; postcode?: string; pinCode?: string; zip?: string;
  country?: string;
}

// Keys are resolved by the controller from the admin-managed settings store (env is the
// bootstrap fallback there) and passed in — these functions never read env themselves.
export interface AddressKeys { googleMapsKey?: string; idealKey?: string }

export function providerInfo(region: RegionCode, keys: AddressKeys): { provider: string; configured: boolean } {
  if (region === 'UK') {
    // Ideal Postcodes gives house-level addresses when keyed; postcodes.io (keyless) is the
    // area-level fallback so UK lookup always works.
    return keys.idealKey
      ? { provider: 'ideal-postcodes', configured: true }
      : { provider: 'postcodes.io', configured: true };
  }
  if (region === 'IN') {
    // Google when keyed; otherwise the OFFICIAL India Post PIN directory (free, keyless) for
    // PIN-based lookup, with OpenStreetMap for free-text — both real, production data.
    return keys.googleMapsKey ? { provider: 'google', configured: true } : { provider: 'india-post', configured: true };
  }
  if (region === 'US') {
    // Google when keyed; otherwise the OFFICIAL US Census Geocoder (free, keyless), with
    // OpenStreetMap as a fallback — both real, production data.
    return keys.googleMapsKey ? { provider: 'google', configured: true } : { provider: 'us-census', configured: true };
  }
  // Any other region: free OpenStreetMap by default.
  return { provider: 'openstreetmap', configured: true };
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

// UK — house-level via Ideal Postcodes when IDEAL_POSTCODES_KEY is set; otherwise area-level
// via postcodes.io (keyless). Ideal Postcodes returns full premises, each with a UDPRN — the
// stable unique id we store for the address.
interface IdealAddr {
  line_1?: string; line_2?: string; line_3?: string; post_town?: string; postcode?: string;
  county?: string; country?: string; udprn?: number;
}
function mapIdeal(a: IdealAddr): AddressCandidate {
  const line2 = [a.line_2, a.line_3].filter(Boolean).join(', ') || undefined;
  return {
    id: a.udprn ? `udprn_${a.udprn}` : undefined,
    label: [a.line_1, a.post_town, a.postcode].filter(Boolean).join(', '),
    line1: a.line_1 || undefined, line2,
    city: a.post_town || undefined, county: a.county || undefined,
    postcode: a.postcode, country: a.country || 'United Kingdom',
  };
}
async function lookupIdeal(q: string, key: string): Promise<AddressCandidate[]> {
  const term = q.trim();
  if (UK_POSTCODE.test(term)) {
    const data = await getJson(`https://api.ideal-postcodes.co.uk/v1/postcodes/${encodeURIComponent(term)}?api_key=${key}`) as { result?: IdealAddr[] } | null;
    return (data?.result ?? []).map(mapIdeal);
  }
  // Free-text address search → suggestions resolved to full premises.
  const data = await getJson(`https://api.ideal-postcodes.co.uk/v1/addresses?api_key=${key}&query=${encodeURIComponent(term)}&limit=10`) as { result?: { hits?: IdealAddr[] } } | null;
  return (data?.result?.hits ?? []).map(mapIdeal);
}

async function lookupUK(q: string, idealKey?: string): Promise<AddressCandidate[]> {
  if (idealKey) return lookupIdeal(q, idealKey);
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
async function lookupGoogle(q: string, region: RegionCode, key?: string): Promise<AddressCandidate[]> {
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

// Free, keyless worldwide lookup via OpenStreetMap's Nominatim. Their usage policy asks for a
// descriptive User-Agent and modest volume — fine for interactive, user-triggered address search.
interface NominatimResult {
  display_name: string;
  address?: {
    house_number?: string; road?: string; neighbourhood?: string; suburb?: string;
    city?: string; town?: string; village?: string; county?: string; state_district?: string;
    state?: string; postcode?: string; country?: string;
  };
}
function mapNominatim(r: NominatimResult, region: RegionCode): AddressCandidate {
  const a = r.address ?? {};
  const line1 = [a.house_number, a.road].filter(Boolean).join(' ') || undefined;
  const city = a.city || a.town || a.village;
  const district = a.county || a.state_district;
  const base: AddressCandidate = { label: r.display_name, line1, city, district, state: a.state, country: a.country };
  if (region === 'IN') { base.locality = a.suburb || a.neighbourhood; base.pinCode = a.postcode; }
  else if (region === 'US') { base.zip = a.postcode; }
  else { base.postcode = a.postcode; }
  return base;
}
async function lookupNominatim(q: string, region: RegionCode): Promise<AddressCandidate[]> {
  const cc = region === 'IN' ? '&countrycodes=in' : region === 'US' ? '&countrycodes=us' : region === 'UK' ? '&countrycodes=gb' : '';
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8${cc}&q=${encodeURIComponent(q)}`;
  const data = await getJson(url, { 'User-Agent': 'Anvaya/1.0 (https://anvaya.one)', 'Accept-Language': 'en' }) as NominatimResult[] | null;
  return (data ?? []).map((r) => mapNominatim(r, region));
}

// India — the OFFICIAL India Post PIN code directory (free, keyless). A 6-digit PIN returns every
// post office in it with area + district + state — exactly the structured fields Indian addresses
// use. The strongest signal for an Indian address, where the PIN is the key.
const IN_PIN = /\b(\d{6})\b/;
interface IndiaPostOffice { Name?: string; BranchType?: string; Block?: string; District?: string; State?: string; Pincode?: string }
async function lookupIndiaPost(q: string): Promise<AddressCandidate[]> {
  const m = IN_PIN.exec(q.trim());
  if (!m) return [];
  const data = await getJson(`https://api.postalpincode.in/pincode/${m[1]}`) as Array<{ Status?: string; PostOffice?: IndiaPostOffice[] | null }> | null;
  const offices = data?.[0]?.PostOffice ?? [];
  return offices.slice(0, 12).map((o) => ({
    label: [o.Name, o.District, o.State, o.Pincode].filter(Boolean).join(', '),
    locality: o.Name || undefined,
    city: o.Block && o.Block !== 'NA' ? o.Block : o.District || undefined,
    district: o.District || undefined,
    state: o.State || undefined,
    pinCode: o.Pincode || m[1],
    country: 'India',
  }));
}

// US — the OFFICIAL US Census Bureau geocoder (free, keyless). Returns matched street addresses
// with structured components (street, city, state, ZIP).
interface CensusMatch { matchedAddress?: string; addressComponents?: { fromAddress?: string; preDirection?: string; streetName?: string; suffixType?: string; suffixDirection?: string; city?: string; state?: string; zip?: string } }
async function lookupUSCensus(q: string): Promise<AddressCandidate[]> {
  const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(q)}&benchmark=Public_AR_Current&format=json`;
  const data = await getJson(url) as { result?: { addressMatches?: CensusMatch[] } } | null;
  return (data?.result?.addressMatches ?? []).slice(0, 8).map((mm) => {
    const c = mm.addressComponents ?? {};
    const line1 = [c.fromAddress, c.preDirection, c.streetName, c.suffixType, c.suffixDirection].filter(Boolean).join(' ').trim() || undefined;
    return { label: mm.matchedAddress || '', line1, city: c.city, state: c.state, zip: c.zip, country: 'United States' };
  });
}

export async function lookupAddress(region: RegionCode, q: string, keys: AddressKeys): Promise<AddressCandidate[]> {
  if (!q || !q.trim()) return [];
  if (region === 'UK') return lookupUK(q, keys.idealKey);
  // India / US: Google when a key is configured (richest); otherwise the official free providers
  // (India Post PIN directory / US Census), with OpenStreetMap as the free-text backup.
  if (region === 'IN') {
    if (keys.googleMapsKey) return lookupGoogle(q, region, keys.googleMapsKey);
    const pin = await lookupIndiaPost(q);
    return pin.length ? pin : lookupNominatim(q, region);
  }
  if (region === 'US') {
    if (keys.googleMapsKey) return lookupGoogle(q, region, keys.googleMapsKey);
    const census = await lookupUSCensus(q);
    return census.length ? census : lookupNominatim(q, region);
  }
  return lookupNominatim(q, region);
}
