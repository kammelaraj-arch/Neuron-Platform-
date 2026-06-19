// Delegated-access engine — resolves the EFFECTIVE access one person has over
// another's records. Pure, server-side, fully testable. The two clarified rules:
//
//   1. SELF — you always have full access to your own records.
//   2. GUARDIAN of a MINOR — if the subject is below the jurisdiction's (configurable)
//      age of majority and the grantee holds a parent_of/guardian_of edge to them, the
//      grantee has FULL access by default. This is COMPUTED (relationship + DOB +
//      jurisdiction), not a stored consent, and is NOT revocable by the (minor) owner.
//      It STEPS DOWN automatically: once the child reaches majority, this rule no longer
//      applies and only explicit consent delegations remain.
//   3. CONSENT delegation — an adult explicitly granted scoped, revocable access.
//
// Age of majority is read from the jurisdiction RuleSet (configurable per country),
// never hard-coded here. The SERVER calls these and audits every resolved access.

import type {
  AccessGrant,
  CatalogRelationship,
  EffectiveAccess,
  JurisdictionCode,
  Permission,
} from '@anvaya/contracts';
import { AccessGrantKind, ageOfMajority } from '@anvaya/contracts';
import { activeRelationships } from '../family/temporal';

const MS_PER_YEAR = 365.2425 * 24 * 60 * 60 * 1000;

/** Whole years between `dobMs` and `asOf` (floored). */
export function ageInYears(dobMs: number, asOf: number): number {
  return Math.floor((asOf - dobMs) / MS_PER_YEAR);
}

/**
 * Is the person a minor at `asOf` under their jurisdiction's age of majority?
 * Unknown DOB → treated as adult (a guardian must hold an explicit grant instead),
 * so we never over-grant on missing data.
 */
export function isMinor(
  dobMs: number | undefined,
  asOf: number,
  jurisdiction: JurisdictionCode,
): boolean {
  if (dobMs === undefined) return false;
  return ageInYears(dobMs, asOf) < ageOfMajority(jurisdiction);
}

/** Does `granteeId` hold an active guardian/parent edge to `subjectId` at `asOf`? */
export function isGuardianOf(
  rels: readonly CatalogRelationship[],
  granteeId: string,
  subjectId: string,
  asOf: number,
): boolean {
  // Edges may be stored either direction; check both the directed forms.
  return activeRelationships(rels, subjectId, asOf).some((r) => {
    const t = r.relationshipType;
    // guardian/parent → child: from = guardian, to = subject (child)
    if ((t === 'guardian_of' || t === 'parent_of') && r.fromEntityId === granteeId && r.toEntityId === subjectId)
      return true;
    // child → guardian inverse: ward_of/child_of from subject to grantee
    if ((t === 'ward_of' || t === 'child_of') && r.fromEntityId === subjectId && r.toEntityId === granteeId)
      return true;
    return false;
  });
}

/** Is this consent grant in force at `asOf` (active status + within validity window)? */
export function isGrantActive(grant: AccessGrant, asOf: number): boolean {
  if (grant.grantStatus !== 'active') return false;
  if (asOf < grant.validFrom) return false;
  if (grant.validTo !== undefined && asOf >= grant.validTo) return false;
  return true;
}

export interface ResolveAccessInput {
  granteePersonId: string;
  subject: { personId: string; dateOfBirthMs?: number; jurisdiction: JurisdictionCode };
  relationships: readonly CatalogRelationship[];
  /** Stored explicit consent delegations (kind consent_delegation). */
  grants: readonly AccessGrant[];
  asOf: number;
}

/**
 * Resolve the effective access `granteePersonId` has over the subject's records at
 * `asOf`. Returns `undefined` when there is no access at all. Precedence:
 * self → guardian-of-minor (full) → strongest active consent delegation.
 */
export function resolveEffectiveAccess(input: ResolveAccessInput): EffectiveAccess | undefined {
  const { granteePersonId, subject, relationships, grants, asOf } = input;

  // 1. Self.
  if (granteePersonId === subject.personId) {
    return {
      subjectPersonId: subject.personId,
      granteePersonId,
      kind: AccessGrantKind.self,
      full: true,
      scope: ['*'],
      permissions: ['view', 'create', 'edit', 'delete', 'export', 'share'],
      revocableByOwner: false,
      reason: 'Owner of the records',
    };
  }

  // 2. Guardian of a minor — full, computed, not revocable by the minor.
  const minor = isMinor(subject.dateOfBirthMs, asOf, subject.jurisdiction);
  if (minor && isGuardianOf(relationships, granteePersonId, subject.personId, asOf)) {
    return {
      subjectPersonId: subject.personId,
      granteePersonId,
      kind: AccessGrantKind.guardian_minor,
      full: true,
      scope: ['*'],
      permissions: ['view', 'create', 'edit', 'export', 'share'],
      revocableByOwner: false,
      reason: `Parent/guardian of a minor (under ${ageOfMajority(subject.jurisdiction)})`,
    };
  }

  // 3. Strongest active consent delegation from the subject to this grantee.
  const active = grants.filter(
    (g) =>
      g.subjectPersonId === subject.personId &&
      g.granteePersonId === granteePersonId &&
      isGrantActive(g, asOf),
  );
  if (active.length > 0) {
    const scope = mergeUnique(active.flatMap((g) => g.scope));
    const permissions = mergeUnique(active.flatMap((g) => g.permissions)) as Permission[];
    return {
      subjectPersonId: subject.personId,
      granteePersonId,
      kind: AccessGrantKind.consent_delegation,
      full: false,
      scope: scope.length ? scope : ['*'],
      permissions: permissions.length ? permissions : ['view'],
      revocableByOwner: true,
      reason: 'Access delegated with the owner’s consent',
    };
  }

  return undefined;
}

function mergeUnique(values: string[]): string[] {
  return Array.from(new Set(values));
}
