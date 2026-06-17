import { describe, it, expect } from 'vitest';
import type { CatalogRelationship } from '@anvaya/contracts';
import {
  isActiveAsOf,
  openRelationship,
  closeRelationship,
  activeRelationships,
  resolveSpouseAsOf,
  otherEnd,
  isSymmetric,
} from './temporal';

// Synthetic instants (epoch ms) — NOT business data, just a timeline for tests.
const BEFORE = 1_000_000_000_000;
const WEDDING = 1_600_000_000_000;
const DURING = 1_650_000_000_000;
const DIVORCE = 1_700_000_000_000;
const AFTER = 1_750_000_000_000;

const baseRec = {
  isActive: true,
  status: 'active' as const,
  createdAt: WEDDING,
  updatedAt: WEDDING,
};

function spouseEdge(from: string, to: string, validFrom?: number, validTo?: number): CatalogRelationship {
  return {
    ...baseRec,
    id: `rel_${from}_${to}`,
    fromEntityId: from,
    toEntityId: to,
    relationshipType: 'spouse_of',
    cardinality: 'one_to_one',
    ...(validFrom !== undefined ? { validFrom } : {}),
    ...(validTo !== undefined ? { validTo } : {}),
  };
}

describe('isActiveAsOf', () => {
  it('is active within [validFrom, validTo)', () => {
    const rel = spouseEdge('p1', 'p2', WEDDING, DIVORCE);
    expect(isActiveAsOf(rel, BEFORE)).toBe(false); // before start
    expect(isActiveAsOf(rel, WEDDING)).toBe(true); // start inclusive
    expect(isActiveAsOf(rel, DURING)).toBe(true);
    expect(isActiveAsOf(rel, DIVORCE)).toBe(false); // end exclusive
    expect(isActiveAsOf(rel, AFTER)).toBe(false);
  });

  it('open-ended edge (no validTo) stays active after start', () => {
    const rel = spouseEdge('p1', 'p2', WEDDING);
    expect(isActiveAsOf(rel, BEFORE)).toBe(false);
    expect(isActiveAsOf(rel, AFTER)).toBe(true);
  });

  it('edge with neither bound is always active', () => {
    expect(isActiveAsOf({}, BEFORE)).toBe(true);
  });
});

describe('openRelationship / closeRelationship', () => {
  it('marriage opens a spouse_of edge with validFrom; input untouched', () => {
    const draft = spouseEdge('p1', 'p2');
    const married = openRelationship(draft, WEDDING);
    expect(married.validFrom).toBe(WEDDING);
    expect(draft.validFrom).toBeUndefined(); // purity
  });

  it('divorce closes the edge with validTo without deleting it', () => {
    const married = spouseEdge('p1', 'p2', WEDDING);
    const divorced = closeRelationship(married, DIVORCE);
    expect(divorced.validTo).toBe(DIVORCE);
    expect(married.validTo).toBeUndefined(); // purity
    // history preserved: active before, inactive after
    expect(isActiveAsOf(divorced, DURING)).toBe(true);
    expect(isActiveAsOf(divorced, AFTER)).toBe(false);
  });
});

describe('activeRelationships & resolveSpouseAsOf', () => {
  const rels: CatalogRelationship[] = [
    spouseEdge('p1', 'p2', WEDDING, DIVORCE), // first marriage, ended
    spouseEdge('p1', 'p3', AFTER), // remarriage, current
  ];

  it('returns only edges active at the instant', () => {
    expect(activeRelationships(rels, 'p1', DURING, 'spouse_of')).toHaveLength(1);
    expect(activeRelationships(rels, 'p1', DIVORCE, 'spouse_of')).toHaveLength(0); // between marriages
    expect(activeRelationships(rels, 'p1', AFTER, 'spouse_of')).toHaveLength(1);
  });

  it('resolves the correct spouse over time (no person duplication)', () => {
    expect(resolveSpouseAsOf(rels, 'p1', BEFORE)).toBeUndefined(); // single
    expect(resolveSpouseAsOf(rels, 'p1', DURING)).toBe('p2'); // first spouse
    expect(resolveSpouseAsOf(rels, 'p1', AFTER)).toBe('p3'); // second spouse
    // symmetric: resolvable from the other endpoint too
    expect(resolveSpouseAsOf(rels, 'p2', DURING)).toBe('p1');
  });
});

describe('otherEnd & isSymmetric', () => {
  it('otherEnd returns the opposite endpoint or undefined', () => {
    const rel = spouseEdge('p1', 'p2', WEDDING);
    expect(otherEnd(rel, 'p1')).toBe('p2');
    expect(otherEnd(rel, 'p2')).toBe('p1');
    expect(otherEnd(rel, 'pX')).toBeUndefined();
  });

  it('classifies symmetric vs directed types', () => {
    expect(isSymmetric('spouse_of')).toBe(true);
    expect(isSymmetric('sibling_of')).toBe(true);
    expect(isSymmetric('parent_of')).toBe(false);
  });
});
