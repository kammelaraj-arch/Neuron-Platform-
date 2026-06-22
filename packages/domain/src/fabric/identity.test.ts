import { describe, it, expect } from 'vitest';
import {
  accountReference, profileReference, normalizeIdentifier, extractIdentities, nameDobKey,
} from './identity';

describe('identity references', () => {
  it('account reference is prefixed and unique-ish', () => {
    expect(accountReference()).toMatch(/^ANV-[0-9A-F]{10}$/);
    expect(accountReference()).not.toBe(accountReference());
  });
  it('profile reference is country-prefixed', () => {
    expect(profileReference('UK')).toMatch(/^UK-[0-9A-F]{8}$/);
    expect(profileReference('IN')).toMatch(/^IN-/);
  });
});

describe('identity matching', () => {
  it('normalizes identifiers (strip spaces/case/punctuation)', () => {
    expect(normalizeIdentifier(' aaaaa-9999 a ')).toBe('AAAAA9999A');
  });
  it('extracts national IDs by record type', () => {
    expect(extractIdentities('pan', { panNumber: 'AAAAA9999A' })).toEqual([
      { kind: 'pan', label: 'PAN', value: 'AAAAA9999A' },
    ]);
    // India's national_id exposes BOTH Aadhaar and PAN.
    const both = extractIdentities('national_id', { aadhaar: '1234 5678 9012', pan: 'AAAAA9999A' });
    expect(both.map((c) => c.kind).sort()).toEqual(['aadhaar', 'pan']);
  });
  it('ignores too-short / missing identifiers', () => {
    expect(extractIdentities('pan', { panNumber: 'AB' })).toEqual([]);
    expect(extractIdentities('passport', {})).toEqual([]);
  });
  it('name+DOB key needs both, and is order/space stable', () => {
    expect(nameDobKey('Jane  Smith', '1990-01-02')).toBe('JANE SMITH|1990-01-02');
    expect(nameDobKey('Jane Smith', '')).toBeNull();
    expect(nameDobKey('', '1990-01-02')).toBeNull();
  });
});
