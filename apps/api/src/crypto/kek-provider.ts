// KEK custody seam — WHERE the region master keys (KEKs) come from. This is the swap point that
// lets key custody evolve without touching the crypto: env today → our own Vault on the same box
// → Vault (or a cloud KMS) on a different server later, all by configuration.
//
//   • EnvKekProvider (default): the KEK is derived/held in the API's environment (DATA_KEK_*).
//   • VaultKekProvider: the KEK is fetched from a HashiCorp Vault over its HTTP API. The key
//     material lives in Vault, not on the API's disk/env — so a leak of the app box yields no key
//     (provided Vault is unsealed by a key held OFF the box).
//
// The provider is consulted at startup to populate EncryptionService's in-memory KEK cache; the
// hot crypto path stays synchronous. If Vault is unreachable or a region key is absent, we fall
// back to the env/derived KEK, so enabling Vault can never lock data out — the cutover is staged.

import type { RegionCode } from '@anvaya/contracts';

export interface KekProvider {
  readonly name: string;
  /** The 32-byte master key for a region, or undefined to use the built-in env/derived KEK. */
  fetchKek(region: RegionCode | '__platform__'): Promise<Buffer | undefined>;
}

/** Default: no external custody — EncryptionService uses its own env/derived KEK logic. */
export class EnvKekProvider implements KekProvider {
  readonly name = 'env';
  async fetchKek(): Promise<Buffer | undefined> {
    return undefined;
  }
}

/**
 * Fetches region KEKs from HashiCorp Vault's KV v2 store at `anvaya/kek/<region>` (value `kek`,
 * base64, 32 bytes). KV is used for a same-box staging cutover (key off the app's disk); a later
 * step can move to Vault's Transit engine, where the key never leaves Vault at all.
 */
export class VaultKekProvider implements KekProvider {
  readonly name = 'vault';
  constructor(
    private readonly addr: string,
    private readonly token: string,
    private readonly mount = 'secret',
    private readonly path = 'anvaya/kek',
  ) {}

  async fetchKek(region: RegionCode | '__platform__'): Promise<Buffer | undefined> {
    const url = `${this.addr.replace(/\/$/, '')}/v1/${this.mount}/data/${this.path}/${region}`;
    try {
      const res = await fetch(url, { headers: { 'X-Vault-Token': this.token }, signal: AbortSignal.timeout(5000) });
      if (!res.ok) return undefined; // 404 = not seeded yet → fall back to env (safe)
      const body = (await res.json()) as { data?: { data?: { kek?: string } } };
      const b64 = body?.data?.data?.kek;
      if (!b64) return undefined;
      const buf = Buffer.from(b64, 'base64');
      return buf.length === 32 ? buf : undefined;
    } catch {
      return undefined; // unreachable/sealed → fall back to env (never lock data out)
    }
  }
}

/** Choose the provider from env. KEK_PROVIDER=vault + VAULT_ADDR + VAULT_TOKEN enables Vault. */
export function makeKekProvider(): KekProvider {
  if ((process.env.KEK_PROVIDER ?? '').toLowerCase() === 'vault' && process.env.VAULT_ADDR && process.env.VAULT_TOKEN) {
    return new VaultKekProvider(
      process.env.VAULT_ADDR,
      process.env.VAULT_TOKEN,
      process.env.VAULT_KV_MOUNT ?? 'secret',
      process.env.VAULT_KEK_PATH ?? 'anvaya/kek',
    );
  }
  return new EnvKekProvider();
}
