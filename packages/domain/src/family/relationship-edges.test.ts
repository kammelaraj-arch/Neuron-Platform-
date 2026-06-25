import { describe, it, expect } from 'vitest';
import { RelationshipType, type RelationshipEdge } from '@anvaya/contracts';
import { reciprocalType, reciprocalEdge, edgeKey, dedupeEdges } from './relationship-edges';

const edge = (from: string, to: string, type: RelationshipType): RelationshipEdge => ({ id: `${from}-${to}`, fromPersonId: from, toPersonId: to, type });

describe('relationship edges', () => {
  it('reciprocal type flips directed, keeps symmetric', () => {
    expect(reciprocalType(RelationshipType.parent_of)).toBe(RelationshipType.child_of);
    expect(reciprocalType(RelationshipType.step_parent_of)).toBe(RelationshipType.step_child_of);
    expect(reciprocalType(RelationshipType.guardian_of)).toBe(RelationshipType.ward_of);
    expect(reciprocalType(RelationshipType.spouse_of)).toBe(RelationshipType.spouse_of);
    expect(reciprocalType(RelationshipType.sibling_of)).toBe(RelationshipType.sibling_of);
  });

  it('reciprocal edge swaps endpoints and flips type', () => {
    const r = reciprocalEdge(edge('a', 'b', RelationshipType.parent_of));
    expect(r.fromPersonId).toBe('b');
    expect(r.toPersonId).toBe('a');
    expect(r.type).toBe(RelationshipType.child_of);
  });

  it('edgeKey is direction-independent: parent_of(A,B) === child_of(B,A)', () => {
    expect(edgeKey(edge('a', 'b', RelationshipType.parent_of))).toBe(edgeKey(edge('b', 'a', RelationshipType.child_of)));
  });

  it('edgeKey for symmetric is unordered: spouse_of(A,B) === spouse_of(B,A)', () => {
    expect(edgeKey(edge('a', 'b', RelationshipType.spouse_of))).toBe(edgeKey(edge('b', 'a', RelationshipType.spouse_of)));
  });

  it('dedupeEdges collapses the same relationship stored both ways', () => {
    const out = dedupeEdges([edge('a', 'b', RelationshipType.parent_of), edge('b', 'a', RelationshipType.child_of), edge('a', 'c', RelationshipType.sibling_of)]);
    expect(out).toHaveLength(2);
  });
});
