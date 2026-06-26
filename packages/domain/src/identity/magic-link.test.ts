import { describe, it, expect } from 'vitest';
import { generateMagicToken, hashToken, verifyToken, expiryFrom, isLinkExpired, MAGIC_LINK_TTL_MS } from './magic-link';

describe('magic-link tokens', () => {
  it('mints a token + hash; only the hash is stored', () => {
    const { token, tokenHash } = generateMagicToken();
    expect(token.length).toBeGreaterThan(20);
    expect(tokenHash).toBe(hashToken(token));
    expect(tokenHash).not.toContain(token);
  });

  it('verifies the right token and rejects a wrong one (constant-time)', () => {
    const { token, tokenHash } = generateMagicToken();
    expect(verifyToken(token, tokenHash)).toBe(true);
    expect(verifyToken('not-the-token', tokenHash)).toBe(false);
  });

  it('expiry math', () => {
    expect(expiryFrom(1000)).toBe(1000 + MAGIC_LINK_TTL_MS);
    expect(isLinkExpired(2000, 1000)).toBe(false);
    expect(isLinkExpired(2000, 3000)).toBe(true);
    expect(isLinkExpired(null, 3000)).toBe(false);
  });
});
