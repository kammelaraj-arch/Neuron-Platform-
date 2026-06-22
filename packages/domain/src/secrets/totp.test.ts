import { describe, it, expect } from 'vitest';
import {
  base32Encode,
  base32Decode,
  generateTotpSecret,
  generateTotp,
  verifyTotp,
  totpAuthUri,
} from './totp';

describe('base32', () => {
  it('round-trips bytes', () => {
    const buf = Buffer.from([0, 1, 2, 250, 255, 128, 64]);
    expect(base32Decode(base32Encode(buf)).equals(buf)).toBe(true);
  });
  it('matches the RFC 4648 test vector "foobar"', () => {
    expect(base32Encode(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
  });
});

describe('generateTotpSecret', () => {
  it('produces a 32-char base32 secret (160 bits) and is random', () => {
    const a = generateTotpSecret();
    const b = generateTotpSecret();
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(a).not.toBe(b);
  });
});

describe('generateTotp / verifyTotp', () => {
  // RFC 6238 reference: secret "12345678901234567890" (ASCII) at T=59 → code 287082 (SHA-1).
  const rfcSecret = base32Encode(Buffer.from('12345678901234567890'));

  it('matches the RFC 6238 SHA-1 test vector', () => {
    expect(generateTotp(rfcSecret, 59_000)).toBe('287082');
  });

  it('verifies a freshly generated code', () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    expect(verifyTotp(secret, generateTotp(secret, now), now)).toBe(true);
  });

  it('rejects a wrong code', () => {
    const secret = generateTotpSecret();
    expect(verifyTotp(secret, '000000')).toBe(false);
  });

  it('accepts a code from the previous step (clock skew tolerance)', () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    const prev = generateTotp(secret, now - 30_000);
    expect(verifyTotp(secret, prev, now, { window: 1 })).toBe(true);
  });

  it('rejects a code two steps away (outside the window)', () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    const old = generateTotp(secret, now - 90_000);
    expect(verifyTotp(secret, old, now, { window: 1 })).toBe(false);
  });

  it('ignores spaces and rejects non-numeric input', () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    const code = generateTotp(secret, now);
    expect(verifyTotp(secret, `${code.slice(0, 3)} ${code.slice(3)}`, now)).toBe(true);
    expect(verifyTotp(secret, 'abcdef', now)).toBe(false);
  });
});

describe('totpAuthUri', () => {
  it('builds a scannable otpauth URI with issuer + secret', () => {
    const uri = totpAuthUri('JBSWY3DPEHPK3PXP', 'raj@msn.com', 'Anvaya');
    expect(uri.startsWith('otpauth://totp/Anvaya:raj%40msn.com?')).toBe(true);
    expect(uri).toContain('secret=JBSWY3DPEHPK3PXP');
    expect(uri).toContain('issuer=Anvaya');
  });
});
