// Relationship vocabulary for the family domain — the catalogued `relationshipType`
// values that ride on `CatalogRelationship` (see ./catalog.ts). Legacy relationships
// were free text; OneFabric catalogues the type so the graph model (Neo4j) and
// governance stay consistent.
//
// A life event NEVER duplicates a Person golden record: marriage/divorce/adoption
// OPEN or CLOSE a typed edge via `CatalogRelationship.validFrom`/`validTo`. Name
// changes are versioned attributes (Classification.temporal current/historic).
// This file defines STRUCTURE only — no business data.

// --- Catalogued relationship types (person↔person and person↔record). ---
// Circle-independent: extending to friends/colleagues/carers later = adding members
// here, with no core rework (per the Circle generalisation).
export const RelationshipType = {
  spouse_of: 'spouse_of', // marriage; symmetric. validFrom = wedding, validTo = divorce/death
  partner_of: 'partner_of', // civil/domestic partnership; symmetric
  parent_of: 'parent_of', // directed parent → child (biological/legal)
  child_of: 'child_of', // inverse of parent_of
  guardian_of: 'guardian_of', // legal guardian → ward (e.g. minor/dependent)
  ward_of: 'ward_of', // inverse of guardian_of
  sibling_of: 'sibling_of', // symmetric
  member_of: 'member_of', // person → circle (family/household)
  owns: 'owns', // person → asset/record
} as const;
export type RelationshipType = (typeof RelationshipType)[keyof typeof RelationshipType];

/** Relationship types that are symmetric (the edge means the same both ways). */
export const SYMMETRIC_RELATIONSHIP_TYPES: readonly RelationshipType[] = [
  RelationshipType.spouse_of,
  RelationshipType.partner_of,
  RelationshipType.sibling_of,
];

/** Directed relationship types and their inverse, so an edge can be read either way. */
export const RELATIONSHIP_INVERSES: Readonly<Partial<Record<RelationshipType, RelationshipType>>> =
  {
    [RelationshipType.parent_of]: RelationshipType.child_of,
    [RelationshipType.child_of]: RelationshipType.parent_of,
    [RelationshipType.guardian_of]: RelationshipType.ward_of,
    [RelationshipType.ward_of]: RelationshipType.guardian_of,
  };

// --- Marital status (a versioned attribute on a Person, not an edge). ---
// The authoritative relationship is the spouse_of edge; marital status is the
// derived, displayable summary that changes as edges open/close.
export const MaritalStatus = {
  single: 'single',
  married: 'married',
  divorced: 'divorced',
  widowed: 'widowed',
  separated: 'separated',
} as const;
export type MaritalStatus = (typeof MaritalStatus)[keyof typeof MaritalStatus];
