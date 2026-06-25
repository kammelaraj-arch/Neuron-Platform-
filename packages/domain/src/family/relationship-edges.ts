// Atomic relationship edges — the reciprocity + identity rules for person↔person edges.
// Pure, server-side, tested. Storing ONE directed edge is enough; the reciprocal (a parent's
// child_of, a spouse's symmetric spouse_of) is DERIVED here so the graph is never two
// conflicting truths. The kinship engine (./kinship.ts) reads these to compute labels.

import {
  RelationshipType,
  RELATIONSHIP_INVERSES,
  SYMMETRIC_RELATIONSHIP_TYPES,
  type RelationshipEdge,
} from '@anvaya/contracts';

/** Is this edge type symmetric (means the same read either way)? */
export function isSymmetricType(type: RelationshipType): boolean {
  return SYMMETRIC_RELATIONSHIP_TYPES.includes(type);
}

/** The reciprocal type seen from the OTHER person: parent_of→child_of, child_of→parent_of,
 *  step_parent_of→step_child_of, guardian_of→ward_of; symmetric types map to themselves. */
export function reciprocalType(type: RelationshipType): RelationshipType {
  if (isSymmetricType(type)) return type;
  return RELATIONSHIP_INVERSES[type] ?? type;
}

/** The same relationship read from the other endpoint — used to traverse an edge backwards
 *  without storing a second row. Preserves status/validity (the union is one fact). */
export function reciprocalEdge(edge: RelationshipEdge): RelationshipEdge {
  return {
    ...edge,
    id: `${edge.id}~r`,
    fromPersonId: edge.toPersonId,
    toPersonId: edge.fromPersonId,
    type: reciprocalType(edge.type),
  };
}

/** A direction-independent identity for an edge, so the SAME relationship stored either way
 *  de-duplicates. parent_of(A,B) and child_of(B,A) share a key; spouse_of(A,B)=spouse_of(B,A). */
export function edgeKey(edge: Pick<RelationshipEdge, 'fromPersonId' | 'toPersonId' | 'type'>): string {
  if (isSymmetricType(edge.type)) {
    const [a, b] = [edge.fromPersonId, edge.toPersonId].sort();
    return `${edge.type}:${a}:${b}`;
  }
  // Canonicalise a directed edge to its "forward" form (the non-inverse side) so a stored
  // child_of(B,A) keys identically to parent_of(A,B).
  const inv = RELATIONSHIP_INVERSES[edge.type];
  const forwardTypes: RelationshipType[] = [
    RelationshipType.parent_of,
    RelationshipType.step_parent_of,
    RelationshipType.guardian_of,
  ];
  if (inv && !forwardTypes.includes(edge.type)) {
    return `${inv}:${edge.toPersonId}:${edge.fromPersonId}`;
  }
  return `${edge.type}:${edge.fromPersonId}:${edge.toPersonId}`;
}

/** Both directed views of an edge (the stored one + its reciprocal), for graph traversal. */
export function expandEdge(edge: RelationshipEdge): RelationshipEdge[] {
  return [edge, reciprocalEdge(edge)];
}

/** De-duplicate a set of edges by direction-independent identity (keeps the first seen). */
export function dedupeEdges(edges: readonly RelationshipEdge[]): RelationshipEdge[] {
  const seen = new Set<string>();
  const out: RelationshipEdge[] = [];
  for (const e of edges) {
    const k = edgeKey(e);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
  }
  return out;
}
