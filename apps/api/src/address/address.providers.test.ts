import { describe, it, expect, vi, afterEach } from 'vitest';
import { lookupAddress, providerInfo } from './address.providers';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

// Mock fetch, dispatching by URL to the right provider's response shape.
function mockFetch(routes: { match: RegExp; body: unknown }[]) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const hit = routes.find((r) => r.match.test(url));
    return new Response(JSON.stringify(hit ? hit.body : {}), { status: hit ? 200 : 404 });
  }));
}

describe('providerInfo — free by default, paid when keyed', () => {
  it('UK: postcodes.io free by default, Ideal Postcodes when keyed', () => {
    expect(providerInfo('UK', {})).toEqual({ provider: 'postcodes.io', configured: true });
    expect(providerInfo('UK', { idealKey: 'k' })).toEqual({ provider: 'ideal-postcodes', configured: true });
  });
  it('IN/US: official free providers by default (India Post / US Census), Google when keyed', () => {
    expect(providerInfo('IN', {})).toEqual({ provider: 'india-post', configured: true });
    expect(providerInfo('US', {})).toEqual({ provider: 'us-census', configured: true });
    expect(providerInfo('IN', { googleMapsKey: 'k' })).toEqual({ provider: 'google', configured: true });
    expect(providerInfo('US', { googleMapsKey: 'k' })).toEqual({ provider: 'google', configured: true });
  });
});

describe('Ideal Postcodes integration (UK, keyed)', () => {
  it('resolves a UK postcode to full premises with the UDPRN as a stable id', async () => {
    mockFetch([{ match: /ideal-postcodes\.co\.uk\/v1\/postcodes\//, body: { result: [
      { line_1: '10 Downing Street', line_2: '', post_town: 'London', postcode: 'SW1A 2AA', county: 'Greater London', country: 'England', udprn: 23747771 },
    ] } }]);
    const out = await lookupAddress('UK', 'SW1A 2AA', { idealKey: 'test-key' });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: 'udprn_23747771', line1: '10 Downing Street', city: 'London', postcode: 'SW1A 2AA' });
    expect(out[0]!.label).toContain('10 Downing Street');
  });

  it('resolves a free-text address via the addresses (hits) endpoint', async () => {
    mockFetch([{ match: /ideal-postcodes\.co\.uk\/v1\/addresses/, body: { result: { hits: [
      { line_1: '221B Baker Street', post_town: 'London', postcode: 'NW1 6XE', udprn: 1 },
    ] } } }]);
    const out = await lookupAddress('UK', '221B Baker Street', { idealKey: 'test-key' });
    expect(out[0]).toMatchObject({ line1: '221B Baker Street', postcode: 'NW1 6XE', id: 'udprn_1' });
  });

  it('falls back to keyless postcodes.io when no Ideal key is set', async () => {
    mockFetch([{ match: /api\.postcodes\.io\/postcodes\//, body: { result: {
      admin_ward: 'St James', admin_district: 'Westminster', admin_county: 'Greater London', postcode: 'SW1A 2AA', country: 'England',
    } } }]);
    const out = await lookupAddress('UK', 'SW1A 2AA', {});
    expect(out[0]).toMatchObject({ postcode: 'SW1A 2AA', city: 'Westminster' });
  });
});

describe('OpenStreetMap free default (IN/US)', () => {
  it('maps a Nominatim result to structured fields (India: locality + pinCode)', async () => {
    mockFetch([{ match: /nominatim\.openstreetmap\.org/, body: [
      { display_name: '24, MG Road, Bengaluru, Karnataka, 560001, India', address: {
        house_number: '24', road: 'MG Road', suburb: 'Ashok Nagar', city: 'Bengaluru', state: 'Karnataka', postcode: '560001', country: 'India' } },
    ] }]);
    const out = await lookupAddress('IN', 'MG Road Bengaluru', {});
    expect(out[0]).toMatchObject({ line1: '24 MG Road', city: 'Bengaluru', state: 'Karnataka', locality: 'Ashok Nagar', pinCode: '560001' });
  });
});

it('returns nothing for an empty query', async () => {
  expect(await lookupAddress('UK', '', {})).toEqual([]);
});
