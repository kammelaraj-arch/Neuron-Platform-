import { describe, it, expect } from 'vitest';
import { phoneticCode, normalizeName } from './phonetic';

describe('phonetic encoding (fuzzy name blind-index input)', () => {
  it('normalises case, spaces and diacritics', () => {
    expect(normalizeName('  Krïshná ')).toBe('krishna');
    expect(normalizeName(null)).toBe('');
  });

  it('similar-sounding names collapse to the same code', () => {
    const same: Array<[string, string]> = [
      ['Kumar', 'Koomar'],
      ['Agarwal', 'Aggarwal'],
      ['Krishna', 'Krishnaa'],
      ['Smith', 'Smyth'],
      ['Sanjay', 'Sanjai'],
      ['Vinod', 'Winod'],
    ];
    for (const [a, b] of same) expect(phoneticCode(a)).toBe(phoneticCode(b));
  });

  it('clearly different names do not collide', () => {
    expect(phoneticCode('Rajesh')).not.toBe(phoneticCode('Priya'));
    expect(phoneticCode('Kammela')).not.toBe(phoneticCode('Sharma'));
  });

  it('empty/non-alpha input yields empty code', () => {
    expect(phoneticCode('   ')).toBe('');
    expect(phoneticCode('123')).toBe('');
  });
});
