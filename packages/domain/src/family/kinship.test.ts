import { describe, it, expect } from 'vitest';
import { Gender, RelationshipType, type RelationshipEdge } from '@anvaya/contracts';
import { deriveKinship, kinshipLabel } from './kinship';

// A test family, viewed from EGO. Edges stored once; the engine derives reciprocals.
const G: Record<string, Gender> = {
  ego: Gender.male,
  father: Gender.male,
  mother: Gender.female,
  wife: Gender.female,
  son: Gender.male,
  brother: Gender.male,
  ffather: Gender.male, // father's father
  mfather: Gender.male, // mother's father
  fbro: Gender.male, // father's brother
  mbro: Gender.male, // mother's brother
  nephew: Gender.male,
  wfather: Gender.male, // wife's father
  cousin: Gender.female,
  dil: Gender.female, // son's wife
  wbro: Gender.male, // wife's brother
  wnephew: Gender.male, // wife's brother's son
};
const genderOf = (id: string): Gender | undefined => G[id];

let n = 0;
const e = (from: string, to: string, type: RelationshipType, extra: Partial<RelationshipEdge> = {}): RelationshipEdge => ({
  id: `e${n++}`,
  fromPersonId: from,
  toPersonId: to,
  type,
  ...extra,
});

const EDGES: RelationshipEdge[] = [
  e('father', 'ego', RelationshipType.parent_of),
  e('mother', 'ego', RelationshipType.parent_of),
  e('ego', 'wife', RelationshipType.spouse_of, { status: 'married' }),
  e('ego', 'son', RelationshipType.parent_of),
  e('ego', 'brother', RelationshipType.sibling_of),
  e('ffather', 'father', RelationshipType.parent_of),
  e('mfather', 'mother', RelationshipType.parent_of),
  e('father', 'fbro', RelationshipType.sibling_of),
  e('mother', 'mbro', RelationshipType.sibling_of),
  e('brother', 'nephew', RelationshipType.parent_of),
  e('wfather', 'wife', RelationshipType.parent_of),
  e('fbro', 'cousin', RelationshipType.parent_of),
  e('son', 'dil', RelationshipType.spouse_of, { status: 'married' }),
  e('wife', 'wbro', RelationshipType.sibling_of),
  e('wbro', 'wnephew', RelationshipType.parent_of),
];

const label = (target: string) => kinshipLabel(EDGES, genderOf, 'ego', target);

describe('kinship derivation engine', () => {
  it('direct relations, gendered', () => {
    expect(label('father')).toBe('father');
    expect(label('mother')).toBe('mother');
    expect(label('wife')).toBe('wife');
    expect(label('son')).toBe('son');
    expect(label('brother')).toBe('brother');
  });

  it('grandparents distinguish paternal vs maternal (dada/nana)', () => {
    expect(label('ffather')).toBe('grandfather (paternal)');
    expect(label('mfather')).toBe('grandfather (maternal)');
    expect(deriveKinship(EDGES, genderOf, 'ego', 'ffather')!.hindi).toBe('Dada');
    expect(deriveKinship(EDGES, genderOf, 'ego', 'mfather')!.hindi).toBe('Nana');
  });

  it('uncles distinguish side (chacha/mama)', () => {
    expect(label('fbro')).toBe('uncle (paternal)');
    expect(label('mbro')).toBe('uncle (maternal)');
    expect(deriveKinship(EDGES, genderOf, 'ego', 'fbro')!.hindi).toBe('Chacha');
    expect(deriveKinship(EDGES, genderOf, 'ego', 'mbro')!.hindi).toBe('Mama');
  });

  it('nephew via brother (bhatija), in-laws, cousin, daughter-in-law', () => {
    expect(label('nephew')).toBe('nephew');
    expect(deriveKinship(EDGES, genderOf, 'ego', 'nephew')!.hindi).toBe('Bhatija');
    expect(label('wfather')).toBe('father-in-law');
    expect(deriveKinship(EDGES, genderOf, 'ego', 'wfather')!.hindi).toBe('Sasur');
    expect(label('cousin')).toBe('cousin');
    expect(label('dil')).toBe('daughter-in-law');
    expect(deriveKinship(EDGES, genderOf, 'ego', 'dil')!.hindi).toBe('Bahu');
  });

  it('unmapped long chains fall back to a correct compositional label', () => {
    const r = deriveKinship(EDGES, genderOf, 'ego', 'wnephew')!;
    expect(r.generic).toBe("wife's brother's son");
    expect(r.label).toBe("wife's brother's son");
    expect(r.degree).toBe(3);
  });

  it('self and unrelated return undefined', () => {
    expect(deriveKinship(EDGES, genderOf, 'ego', 'ego')).toBeUndefined();
    expect(deriveKinship(EDGES, genderOf, 'ego', 'stranger')).toBeUndefined();
  });

  it('a divorced spouse drops out of kinship (and so do those in-laws)', () => {
    const divorced = EDGES.map((x) =>
      x.type === RelationshipType.spouse_of && x.toPersonId === 'wife'
        ? { ...x, status: 'divorced' as const, validTo: 1000 }
        : x,
    );
    expect(kinshipLabel(divorced, genderOf, 'ego', 'wife', { asOf: 2000 })).toBeUndefined();
    expect(kinshipLabel(divorced, genderOf, 'ego', 'wfather', { asOf: 2000 })).toBeUndefined();
    // includeFormer re-derives the historical tie.
    expect(kinshipLabel(divorced, genderOf, 'ego', 'wife', { asOf: 2000, includeFormer: true })).toBe('wife');
  });

  it('second marriage: a new active spouse edge resolves cleanly', () => {
    const remarried = [
      ...EDGES.map((x) =>
        x.type === RelationshipType.spouse_of && x.toPersonId === 'wife'
          ? { ...x, status: 'divorced' as const, validTo: 1000 }
          : x,
      ),
      e('ego', 'wife2', RelationshipType.spouse_of, { status: 'married', validFrom: 1500 }),
    ];
    const g2 = (id: string) => (id === 'wife2' ? Gender.female : genderOf(id));
    expect(kinshipLabel(remarried, g2, 'ego', 'wife2', { asOf: 2000 })).toBe('wife');
  });
});
