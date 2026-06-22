// Time-based One-Time Password (TOTP, RFC 6238) — a second factor alongside the security PIN.
// Authenticator-app based (Google Authenticator, Authy, 1Password, …): the shared secret is
// provisioned once, then a 6-digit code is derived from the secret + the current 30s time step.
// Authenticator OTP is preferred over SMS/email OTP because the code never travels over a
// network that can be intercepted or SIM-swapped — only the one-time enrolment secret is shared.
//
// Pure node:crypto, server-side, no dependencies. The secret is high-entropy and MUST be sealed
// at rest (envelope-encrypted under the owner key) by the caller — these helpers never store it.

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const B32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; // RFC 4648 base32, no padding

/** Encode bytes as RFC 4648 base32 (uppercase, no padding) — the authenticator secret format. */
export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

/** Decode an RFC 4648 base32 string (case-insensitive, ignores spaces/padding) to bytes. */
export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = B32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Generate a new high-entropy TOTP secret (base32). 20 bytes = 160 bits, the SHA-1 block size. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/** The 8-byte big-endian counter for a given time step (Unix seconds / period). */
function counterBytes(counter: number): Buffer {
  const buf = Buffer.alloc(8);
  // Counter fits in 53-bit safe-integer range for any realistic date; write as two 32-bit halves.
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  return buf;
}

export interface TotpOptions {
  digits?: number; // default 6
  period?: number; // step seconds, default 30
  algorithm?: 'sha1' | 'sha256' | 'sha512'; // default sha1 (authenticator default)
}

/** Derive the OTP for a specific counter (HOTP, RFC 4226 dynamic truncation). */
function hotp(secret: string, counter: number, opts: TotpOptions = {}): string {
  const digits = opts.digits ?? 6;
  const key = base32Decode(secret);
  const hmac = createHmac(opts.algorithm ?? 'sha1', key).update(counterBytes(counter)).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const bin =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);
  return (bin % 10 ** digits).toString().padStart(digits, '0');
}

/** The current TOTP code for a secret at a given time (defaults to now). */
export function generateTotp(secret: string, atMs: number = Date.now(), opts: TotpOptions = {}): string {
  const period = opts.period ?? 30;
  return hotp(secret, Math.floor(atMs / 1000 / period), opts);
}

/**
 * Verify a user-entered code against the secret, allowing ±`window` time steps to tolerate clock
 * skew and the time it takes to type the code (default ±1 step = 30s either side). Constant-time
 * compare against each candidate so a wrong code leaks no timing about how close it was.
 */
export function verifyTotp(
  secret: string,
  token: string,
  atMs: number = Date.now(),
  opts: TotpOptions & { window?: number } = {},
): boolean {
  const code = (token ?? '').replace(/\s/g, '');
  const digits = opts.digits ?? 6;
  if (!new RegExp(`^\\d{${digits}}$`).test(code)) return false;
  const period = opts.period ?? 30;
  const window = opts.window ?? 1;
  const step = Math.floor(atMs / 1000 / period);
  const want = Buffer.from(code);
  for (let i = -window; i <= window; i++) {
    const candidate = Buffer.from(hotp(secret, step + i, opts));
    if (candidate.length === want.length && timingSafeEqual(candidate, want)) return true;
  }
  return false;
}

/** Build the otpauth:// provisioning URI an authenticator app scans as a QR code. */
export function totpAuthUri(secret: string, account: string, issuer = 'Anvaya', opts: TotpOptions = {}): string {
  // The "issuer:account" colon is a literal separator in the otpauth label; encode each side.
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: (opts.algorithm ?? 'sha1').toUpperCase(),
    digits: String(opts.digits ?? 6),
    period: String(opts.period ?? 30),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}
