import { describe, it, expect } from 'vitest';
import type { PersonName } from '@anvaya/contracts';
import { currentNames, alsoKnownAs, primaryName, resolveNameFor } from './names';

const T = Date.UTC(2026, 0, 1);

const name = (over: Partial<PersonName> & Pick<PersonName, 'id' | 'kind' | 'value' | 'audienceScope'>): PersonName => ({
  personId: 'p_self',
  temporal: 'current',
  securityLevel: 'personal',
  isPrimary: false,
  isActive: true,
  status: 'active',
  createdAt: T,
  updatedAt: T,
  ...over,
});

// Sree Rama Krishna, known by many names at once.
const names: PersonName[] = [
  name({ id: 'n_legal', kind: 'legal', value: 'Sree Rama Krishna Kammela', audienceScope: 'official', securityLevel: 'sensitive', isPrimary: false }),
  name({ id: 'n_pref', kind: 'preferred', value: 'Raj Kammela', audienceScope: 'everyone', isPrimary: true }),
  name({ id: 'n_work', kind: 'professional', value: 'Raj Kammela', audienceScope: 'work' }),
  name({ id: 'n_fam', kind: 'nickname', value: 'Bujji', audienceScope: 'family' }),
  name({ id: 'n_fri', kind: 'nickname', value: 'Raju', audienceScope: 'friends' }),
  name({ id: 'n_maiden', kind: 'maiden', value: 'Old Name', audienceScope: 'official', temporal: 'historic' }),
];

describe('name selectors', () => {
  it('drops historic names from current', () => {
    expect(currentNames(names).some((n) => n.id === 'n_maiden')).toBe(false);
    expect(currentNames(names)).toHaveLength(5);
  });
  it('finds the primary name', () => {
    expect(primaryName(names)?.value).toBe('Raj Kammela');
  });
  it('lists also-known-as excluding one id', () => {
    const aka = alsoKnownAs(names, 'n_pref');
    expect(aka.some((n) => n.id === 'n_pref')).toBe(false);
    expect(aka.some((n) => n.id === 'n_maiden')).toBe(false); // historic excluded
  });
});

describe('resolveNameFor — the right name per audience', () => {
  it('family sees the family nickname', () => {
    expect(resolveNameFor(names, { audience: 'family' })?.value).toBe('Bujji');
  });
  it('friends see the friends nickname', () => {
    expect(resolveNameFor(names, { audience: 'friends' })?.value).toBe('Raju');
  });
  it('work sees the professional name', () => {
    expect(resolveNameFor(names, { audience: 'work' })?.value).toBe('Raj Kammela');
  });
  it('official/banks see the legal name', () => {
    expect(resolveNameFor(names, { audience: 'official' })?.value).toBe('Sree Rama Krishna Kammela');
  });
  it('everyone falls back to the preferred/primary name', () => {
    expect(resolveNameFor(names, { audience: 'everyone' })?.value).toBe('Raj Kammela');
  });
  it('matches an exact circle scope first', () => {
    const withCircle = [...names, name({ id: 'n_c', kind: 'nickname', value: 'Chinna', audienceScope: 'circle', circleId: 'c_grandparents' })];
    expect(resolveNameFor(withCircle, { audience: 'family', circleId: 'c_grandparents' })?.value).toBe('Chinna');
  });
  it('prefers a name in the viewer’s own script when tied', () => {
    const withScript = [
      name({ id: 'n_en', kind: 'nickname', value: 'Bujji', audienceScope: 'family', locale: 'en-IN' }),
      name({ id: 'n_te', kind: 'nickname', value: 'బుజ్జి', audienceScope: 'family', locale: 'te-IN' }),
    ];
    expect(resolveNameFor(withScript, { audience: 'family', locale: 'te-IN' })?.value).toBe('బుజ్జి');
  });
  it('returns undefined when there are no current names', () => {
    expect(resolveNameFor([name({ id: 'h', kind: 'maiden', value: 'X', audienceScope: 'official', temporal: 'historic' })], { audience: 'family' })).toBeUndefined();
  });
});
