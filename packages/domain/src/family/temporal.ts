// Temporal relationship helpers — pure functions over `CatalogRelationship`.
//
// The model: a person is a stable golden record (never duplicated). Life events
// (marriage, divorce, adoption, guardianship) OPEN or CLOSE a typed edge by setting
// `validFrom` / `validTo`. Reading the family "as of" any instant is just filtering
// edges by their validity window. This mirrors `FabricQuery.asOf` on the read API.
//
// All functions are pure and side-effect-free (return new objects); no business data.

import type { CatalogRelationship, RelationshipType } from '@anvaya/contracts';
import { SYMMETRIC_RELATIONSHIP_TYPES } from '@anvaya/contracts';

/**
 * Is the relationship active at instant `at` (epoch ms)?
 * Active = `validFrom <= at` (or no start) AND (`validTo` absent OR `at < validTo`).
 * The end is exclusive so an edge closed at T is NOT active exactly at T.
 */
export function isActiveAsOf(rel: Pick<CatalogRelationship, 'validFrom' | 'validTo'>, at: number): boolean {
  if (rel.validFrom !== undefined && at < rel.validFrom) return false;
  if (rel.validTo !== undefined && at >= rel.validTo) return false;
  return true;
}

/** Set the start of an edge (e.g. wedding date). Returns a new object; input untouched. */
export function openRelationship<T extends CatalogRelationship>(rel: T, at: number): T {
  return { ...rel, validFrom: at };
}

/**
 * Close an edge at instant `at` (e.g. divorce/death date). Returns a new object.
 * Closing never deletes: the edge remains queryable for history/audit.
 */
export function closeRelationship<T extends CatalogRelationship>(rel: T, at: number): T {
  return { ...rel, validTo: at };
}

/** Does this edge touch `personId` on either end? */
function involves(rel: CatalogRelationship, personId: string): boolean {
  return rel.fromEntityId === personId || rel.toEntityId === personId;
}

/**
 * All relationships involving `personId` that are active at `asOf`, optionally
 * filtered to a single `relationshipType`.
 */
export function activeRelationships(
  rels: readonly CatalogRelationship[],
  personId: string,
  asOf: number,
  relationshipType?: RelationshipType,
): CatalogRelationship[] {
  return rels.filter(
    (r) =>
      involves(r, personId) &&
      isActiveAsOf(r, asOf) &&
      (relationshipType === undefined || r.relationshipType === relationshipType),
  );
}

/** Given an edge and one endpoint, return the other endpoint's id (or undefined). */
export function otherEnd(rel: CatalogRelationship, personId: string): string | undefined {
  if (rel.fromEntityId === personId) return rel.toEntityId;
  if (rel.toEntityId === personId) return rel.fromEntityId;
  return undefined;
}

/**
 * Resolve the current spouse of `personId` as of `asOf`, if any. Uses the
 * `spouse_of` edge (symmetric), so direction does not matter. Returns the spouse's
 * person id, or `undefined` if unmarried at that instant.
 */
export function resolveSpouseAsOf(
  rels: readonly CatalogRelationship[],
  personId: string,
  asOf: number,
): string | undefined {
  const spouseEdges = activeRelationships(rels, personId, asOf, 'spouse_of');
  const first = spouseEdges[0];
  return first ? otherEnd(first, personId) : undefined;
}

/** True if the given type is symmetric (edge means the same in both directions). */
export function isSymmetric(relationshipType: RelationshipType): boolean {
  return SYMMETRIC_RELATIONSHIP_TYPES.includes(relationshipType);
}
