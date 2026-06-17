// FIXTURES ONLY — never import this in production code.
// A small synthetic family used to exercise the before/after-marriage model:
// two persons, a Family circle with memberships, and a spouse_of edge. Contains
// NO real data — synthetic ids and a synthetic timeline.

import type { CatalogRelationship, Circle, Membership } from '../src/index';

// Synthetic timeline (epoch ms) — not business data.
export const fixtureWeddingAt = 1_600_000_000_000;

// Two stable Person golden-record ids (Persons are never duplicated by life events).
export const fixturePersonAId = 'p_asha';
export const fixturePersonBId = 'p_meera';

// A Family is a Circle (circleType = family), region-pinned.
export const fixtureFamilyCircle: Circle = {
  circleId: 'c_family_1',
  circleType: 'family',
  region: 'IN',
};

export const fixtureMembershipA: Membership = {
  personId: fixturePersonAId,
  circleId: fixtureFamilyCircle.circleId,
  role: 'owner',
  scope: ['family'],
  since: fixtureWeddingAt,
};

export const fixtureMembershipB: Membership = {
  personId: fixturePersonBId,
  circleId: fixtureFamilyCircle.circleId,
  role: 'owner',
  scope: ['family'],
  since: fixtureWeddingAt,
};

// BEFORE marriage: a draft spouse_of edge with no validity window yet.
export const fixtureSpouseEdgeBefore: CatalogRelationship = {
  id: 'rel_spouse_1',
  isActive: true,
  status: 'draft',
  createdAt: fixtureWeddingAt,
  updatedAt: fixtureWeddingAt,
  fromEntityId: fixturePersonAId,
  toEntityId: fixturePersonBId,
  relationshipType: 'spouse_of',
  cardinality: 'one_to_one',
};

// AFTER marriage: the same edge opened on the wedding date (validFrom set).
export const fixtureSpouseEdgeAfter: CatalogRelationship = {
  ...fixtureSpouseEdgeBefore,
  status: 'active',
  validFrom: fixtureWeddingAt,
};
