import { describe, it, expect } from 'vitest';
import type { ApiKey } from '@anvaya/contracts';
import {
  generateApiKey,
  hashSecret,
  verifySecret,
  safeEqual,
  parseApiKey,
  keyHasScope,
  keyHasAllScopes,
  isKeyUsable,
  canTransition,
  rotateApiKey,
  revokeApiKey,
  keyServesRegion,
} from './api-key';

function makeKey(over: Partial<ApiKey> = {}): ApiKey {
  const g = generateApiKey('test');
  return {
    id: 'key_1',
    name: 'test key',
    prefix: g.prefix,
    hashedSecret: g.hashedSecret,
    scopes: ['query:read'],
    status: 'active',
    region: 'IN',
    createdAt: 1_700_000_000_000,
    createdBy: 'actor_1',
    ...over,
  };
}

describe('generateApiKey / hashing', () => {
  it('generates a prefixed key and never persists plaintext', () => {
    const g = generateApiKey('live');
    expect(g.prefix.startsWith('anv_live_')).toBe(true);
    expect(g.plaintext.startsWith(`${g.prefix}.`)).toBe(true);
    expect(g.hashedSecret.startsWith('sha256:')).toBe(true);
    // the hash must not contain the plaintext
    expect(g.hashedSecret.includes(g.plaintext)).toBe(false);
  });

  it('generates unique secrets each time', () => {
    const a = generateApiKey();
    const b = generateApiKey();
    expect(a.plaintext).not.toBe(b.plaintext);
    expect(a.prefix).not.toBe(b.prefix);
  });

  it('hashSecret is deterministic for the same input', () => {
    expect(hashSecret('s', 'p')).toBe(hashSecret('s', 'p'));
    expect(hashSecret('s', 'p')).not.toBe(hashSecret('s', 'p2')); // salted by prefix
  });

  it('verifySecret accepts the real secret and rejects tampering', () => {
    const g = generateApiKey();
    expect(verifySecret(g.plaintext, g.prefix, g.hashedSecret)).toBe(true);
    expect(verifySecret(g.plaintext + 'x', g.prefix, g.hashedSecret)).toBe(false);
    expect(verifySecret(g.plaintext, 'wrong_prefix', g.hashedSecret)).toBe(false);
  });

  it('safeEqual is correct and length-safe', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });

  it('parseApiKey extracts the prefix for lookup', () => {
    const g = generateApiKey();
    expect(parseApiKey(g.plaintext)?.prefix).toBe(g.prefix);
    expect(parseApiKey('no-dot')).toBeUndefined();
  });
});

describe('scopes (least privilege)', () => {
  it('checks single and multiple scopes', () => {
    const key = makeKey({ scopes: ['query:read', 'catalog:read'] });
    expect(keyHasScope(key, 'query:read')).toBe(true);
    expect(keyHasScope(key, 'command:write')).toBe(false);
    expect(keyHasAllScopes(key, ['query:read', 'catalog:read'])).toBe(true);
    expect(keyHasAllScopes(key, ['query:read', 'command:write'])).toBe(false);
  });

  it('region binding', () => {
    expect(keyServesRegion(makeKey({ region: 'UK' }), 'UK')).toBe(true);
    expect(keyServesRegion(makeKey({ region: 'UK' }), 'IN')).toBe(false);
  });
});

describe('lifecycle', () => {
  const now = 1_700_000_000_000;

  it('usability respects status and expiry', () => {
    expect(isKeyUsable(makeKey({ status: 'active' }), now)).toBe(true);
    expect(isKeyUsable(makeKey({ status: 'rotating' }), now)).toBe(true);
    expect(isKeyUsable(makeKey({ status: 'revoked' }), now)).toBe(false);
    expect(isKeyUsable(makeKey({ status: 'expired' }), now)).toBe(false);
    expect(isKeyUsable(makeKey({ status: 'active', expiresAt: now - 1 }), now)).toBe(false);
    expect(isKeyUsable(makeKey({ status: 'active', expiresAt: now + 1 }), now)).toBe(true);
  });

  it('transition rules', () => {
    expect(canTransition('active', 'rotating')).toBe(true);
    expect(canTransition('active', 'revoked')).toBe(true);
    expect(canTransition('rotating', 'revoked')).toBe(true);
    expect(canTransition('revoked', 'active')).toBe(false); // terminal
    expect(canTransition('expired', 'rotating')).toBe(false); // terminal
  });

  it('rotateApiKey marks predecessor rotating and mints a linked successor', () => {
    const current = makeKey({ scopes: ['query:read', 'catalog:read'] });
    const { previous, next, generated } = rotateApiKey(current, { newId: 'key_2', at: now });
    expect(previous.status).toBe('rotating');
    expect(next.id).toBe('key_2');
    expect(next.status).toBe('active');
    expect(next.rotatedFromId).toBe('key_1');
    expect(next.scopes).toEqual(['query:read', 'catalog:read']); // inherited
    expect(next.region).toBe(current.region);
    // successor secret verifies against successor hash
    expect(verifySecret(generated.plaintext, next.prefix, next.hashedSecret)).toBe(true);
    // purity: original object unchanged
    expect(current.status).toBe('active');
  });

  it('cannot rotate or revoke a terminal key', () => {
    expect(() => rotateApiKey(makeKey({ status: 'revoked' }), { newId: 'k' })).toThrow();
    expect(() => revokeApiKey(makeKey({ status: 'revoked' }))).toThrow();
  });

  it('revokeApiKey disables immediately', () => {
    expect(revokeApiKey(makeKey({ status: 'active' })).status).toBe('revoked');
  });
});
