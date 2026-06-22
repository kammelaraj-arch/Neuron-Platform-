import { describe, it, expect, vi, afterEach } from 'vitest';
import { EnvKekProvider, VaultKekProvider, makeKekProvider } from './kek-provider';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('EnvKekProvider', () => {
  it('returns undefined (defers to env/derived KEK)', async () => {
    expect(await new EnvKekProvider().fetchKek('IN')).toBeUndefined();
  });
});

describe('VaultKekProvider', () => {
  it('reads a 32-byte base64 key from Vault KV v2', async () => {
    const kek = Buffer.alloc(32, 7);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { data: { kek: kek.toString('base64') } } }), { status: 200 })));
    const got = await new VaultKekProvider('http://vault:8200', 'tok').fetchKek('IN');
    expect(got?.equals(kek)).toBe(true);
  });

  it('falls back (undefined) on 404 / not-yet-seeded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    expect(await new VaultKekProvider('http://vault:8200', 'tok').fetchKek('UK')).toBeUndefined();
  });

  it('falls back (undefined) when Vault is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ECONNREFUSED'); }));
    expect(await new VaultKekProvider('http://vault:8200', 'tok').fetchKek('US')).toBeUndefined();
  });

  it('rejects a wrong-length key', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { data: { kek: Buffer.alloc(16).toString('base64') } } }), { status: 200 })));
    expect(await new VaultKekProvider('http://vault:8200', 'tok').fetchKek('IN')).toBeUndefined();
  });
});

describe('makeKekProvider', () => {
  it('defaults to env when Vault is not configured', () => {
    expect(makeKekProvider().name).toBe('env');
  });
});
