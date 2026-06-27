// Address lookup providers — per-country, REAL. UK uses postcodes.io (free, keyless); India
// and US use Google Geocoding (needs GOOGLE_MAPS_API_KEY). Runs on the COUNTRY fabric cell
// (region-scoped) — never the common/control plane. Returns structured candidates the capture
// form fills in. Network failures degrade to an empty result (the form stays manual).

import type { RegionCode } from '@anvaya/contracts';

export interface AddressCandidate {
  id?: string; // provider's stable unique key (e.g. Ideal Postcodes UDPRN) when available
  label: string; // human-readable summary
  building?: string; // building / apartment / society / establishment name (a first-class field)
  line1?: string; line2?: string; city?: string; locality?: string; district?: string;
  county?: string; state?: string; postcode?: string; pinCode?: string; zip?: string;
  country?: string;
  // Google Places: a lightweight prediction carries only a placeId + label; resolveAddress turns
  // it into a full structured address. Coordinates pinpoint the address on the map picker.
  placeId?: string; latitude?: number; longitude?: number;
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
// Same shape, but matched ANYWHERE in a longer string so we can pull the postcode out of a full
// free-text address ("160 White Lion Road, Amersham, HP7 9NQ") for the keyless postcodes.io path.
const UK_POSTCODE_IN = /[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}/i;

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
  // A full UK postcode, either on its own OR embedded in a longer free-text address, resolves to
  // the area record (ward/district/county) via postcodes.io — house-level needs the Ideal key.
  const embedded = term.match(UK_POSTCODE_IN)?.[0];
  if (UK_POSTCODE.test(term) || embedded) {
    const pc = (UK_POSTCODE.test(term) ? term : embedded) as string;
    const data = await getJson(`https://api.postcodes.io/postcodes/${encodeURIComponent(pc)}`) as { result?: Record<string, string> } | null;
    const r = data?.result;
    if (r) return [{
      label: [r.admin_ward, r.admin_district, r.postcode].filter(Boolean).join(', '),
      city: r.admin_district || r.parliamentary_constituency, county: r.admin_county || undefined,
      postcode: r.postcode, country: r.country,
    }];
    // Embedded postcode didn't resolve — fall through to the autocomplete path below.
  }
  const data = await getJson(`https://api.postcodes.io/postcodes/${encodeURIComponent(term)}/autocomplete`) as { result?: string[] | null } | null;
  const list = data?.result ?? [];
  return list.slice(0, 10).map((pc) => ({ label: pc, postcode: pc }));
}

// India / US — Google PLACES. Typing returns full street addresses (not the area-level results
// the Geocoding API gives for partial text), so the form fills in completely. Two steps:
//   1. Autocomplete — predictions (place id + description) as the user types.
//   2. Place Details — resolve the chosen prediction to a full structured address + coordinates.
interface GooglePrediction { description: string; place_id: string }
const REGION_CC2: Record<string, string> = { IN: 'in', US: 'us', UK: 'gb' };
async function lookupGooglePlaces(q: string, region: RegionCode, key: string): Promise<AddressCandidate[]> {
  const cc = REGION_CC2[region] ?? 'in';
  // No `types` filter: return EVERYTHING (named buildings / apartments / establishments AND street
  // addresses), so a query like "Sri Sumedha, Mothi Nagar" surfaces the building, not just the road.
  // `components` restricts to the country. Place Details (on select) fills the full structured address.
  const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(q)}&components=country:${cc}&key=${key}`;
  const data = await getJson(url) as { predictions?: GooglePrediction[]; status?: string; error_message?: string } | null;
  if (data?.status && data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
    // Surface a key/billing/enablement problem to the cell log instead of failing silently.
    console.warn(`[address] Google Places autocomplete ${data.status}: ${data.error_message ?? ''}`);
  }
  return (data?.predictions ?? []).slice(0, 8).map((p) => ({ label: p.description, placeId: p.place_id }));
}

interface GoogleResult { name?: string; formatted_address: string; address_components: { long_name: string; short_name: string; types: string[] }[]; geometry?: { location?: { lat: number; lng: number } } }

function mapGoogle(res: GoogleResult, region: RegionCode): AddressCandidate {
  const pick = (type: string) => res.address_components.find((c) => c.types.includes(type))?.long_name;
  const streetNo = pick('street_number');
  const route = pick('route');
  const premise = pick('premise') || pick('subpremise');
  let line1 = [premise, streetNo, route].filter(Boolean).join(' ') || undefined;
  const city = pick('locality') || pick('postal_town');
  const district = pick('administrative_area_level_2') || pick('administrative_area_level_3');
  const state = pick('administrative_area_level_1');
  const postal = pick('postal_code');
  const loc = res.geometry?.location;
  // The BUILDING / establishment name (e.g. "Sri Sumedha Apartments") lives in `name`, NOT in
  // address_components — keep it as its own first-class field (not folded into a street line), so
  // the form always shows a labelled "Building" value the user can see and edit.
  const name = res.name?.trim();
  const area = pick('sublocality') || pick('sublocality_level_1') || pick('neighborhood');
  const building = name && !/^\d/.test(name) && (!line1 || !line1.toLowerCase().includes(name.toLowerCase())) ? name : undefined;
  const base: AddressCandidate = { label: res.formatted_address, building, line1, city, district, state, country: pick('country') };
  if (loc) { base.latitude = loc.lat; base.longitude = loc.lng; }
  // Area / locality (Indian colony/sector or US neighborhood): first-class `locality` for India,
  // else folded into line 2.
  if (region === 'IN') { base.locality = area; base.pinCode = postal; }
  else { base.zip = postal; if (area) base.line2 = area; }
  return base;
}

// Live end-to-end probe of the Google key: actually calls Places Autocomplete and reports the real
// status, so the admin can SEE whether address search will work (OK) or exactly why it won't
// (REQUEST_DENIED = API not enabled / referrer-blocked; OVER_QUERY_LIMIT / billing). No guessing.
export async function probeGoogleStatus(key: string): Promise<{ ok: boolean; status: string; message?: string }> {
  const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=hyderabad&key=${key}`;
  const data = await getJson(url) as { status?: string; error_message?: string } | null;
  if (!data) return { ok: false, status: 'NO_RESPONSE', message: 'No response from Google (network/proxy).' };
  const status = data.status ?? 'UNKNOWN';
  const ok = status === 'OK' || status === 'ZERO_RESULTS';
  return { ok, status, ...(data.error_message ? { message: data.error_message } : {}) };
}

// Resolve a Google Places prediction (place id) to its full structured address + coordinates.
async function resolveGooglePlace(placeId: string, region: RegionCode, key: string): Promise<AddressCandidate | null> {
  const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(placeId)}&fields=name,address_component,formatted_address,geometry&key=${key}`;
  const data = await getJson(url) as { result?: GoogleResult; status?: string; error_message?: string } | null;
  if (data?.status && data.status !== 'OK') { console.warn(`[address] Google Place details ${data.status}: ${data.error_message ?? ''}`); return null; }
  if (!data?.result) return null;
  const c = mapGoogle(data.result, region);
  c.placeId = placeId;
  return c;
}

// Reverse-geocode coordinates (from a dropped/dragged map pin) to a full structured address.
async function reverseGoogle(lat: number, lng: number, region: RegionCode, key: string): Promise<AddressCandidate | null> {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${key}`;
  const data = await getJson(url) as { results?: GoogleResult[]; status?: string } | null;
  const res = data?.results?.[0];
  if (!res) return null;
  const c = mapGoogle(res, region);
  c.latitude = lat; c.longitude = lng;
  return c;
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
  // Google Places gives the richest, street-level results WHEN the key is healthy (Places API
  // enabled + referrer/billing ok). It can silently fail (REQUEST_DENIED / zero predictions), so it
  // is NEVER the only path: if it returns nothing we always fall back to the free, keyless official
  // providers (India Post PIN / US Census / postcodes.io) and OpenStreetMap. Address search works
  // regardless of the Google key's state.
  if (region === 'IN') {
    if (keys.googleMapsKey) { const g = await lookupGooglePlaces(q, region, keys.googleMapsKey); if (g.length) return g; }
    const pin = await lookupIndiaPost(q);
    return pin.length ? pin : lookupNominatim(q, region);
  }
  if (region === 'US') {
    if (keys.googleMapsKey) { const g = await lookupGooglePlaces(q, region, keys.googleMapsKey); if (g.length) return g; }
    const census = await lookupUSCensus(q);
    return census.length ? census : lookupNominatim(q, region);
  }
  if (region === 'UK') {
    // UK is postcode-led: Ideal Postcodes (keyed, house-level) → postcodes.io (free, area-level)
    // are the official sources and are PREFERRED over Google so UK addresses render in the proper
    // UK shape (no state/district-from-map). Google is only a last resort if both return nothing.
    const uk = await lookupUK(q, keys.idealKey);
    if (uk.length) return uk;
    if (keys.googleMapsKey) { const g = await lookupGooglePlaces(q, region, keys.googleMapsKey); if (g.length) return g; }
    return lookupNominatim(q, region);
  }
  if (keys.googleMapsKey) { const g = await lookupGooglePlaces(q, region, keys.googleMapsKey); if (g.length) return g; }
  return lookupNominatim(q, region);
}

/** Resolve a Google Places prediction (place id) to a full structured address. Only Google
 *  predictions need this; other providers return complete results from lookupAddress. */
export async function resolveAddress(region: RegionCode, placeId: string, keys: AddressKeys): Promise<AddressCandidate | null> {
  if (!placeId || !keys.googleMapsKey) return null;
  return resolveGooglePlace(placeId, region, keys.googleMapsKey);
}

/** Reverse-geocode a map pin's coordinates to a full structured address (Google). */
export async function reverseAddress(region: RegionCode, lat: number, lng: number, keys: AddressKeys): Promise<AddressCandidate | null> {
  if (!keys.googleMapsKey || Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return reverseGoogle(lat, lng, region, keys.googleMapsKey);
}
