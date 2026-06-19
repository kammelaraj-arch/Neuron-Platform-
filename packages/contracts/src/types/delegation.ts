// Delegated access — how one family member gets access to another's records.
//
// A person always has access to their OWN records (self). Access to SOMEONE ELSE's
// records arises in exactly two ways, and never silently:
//   1. CONSENT delegation — an adult explicitly grants another person scoped access to
//      their data (e.g. a father delegates his inbox to a child). Always revocable by
//      the owner, may expire, and is scoped to specific data domains.
//   2. GUARDIAN of a MINOR — for a child below the jurisdiction's age of majority
//      (see JurisdictionRuleSet.ageOfMajority), a parent/guardian holds FULL access by
//      default, derived from the parent_of/guardian_of relationship + the child's date
//      of birth. This is NOT a stored consent grant; it is computed, and it STEPS DOWN
//      to consent-based access when the child comes of age.
//
// The SERVER is the sole authority — these contracts describe the model it evaluates;
// every resolved access is audited. STRUCTURE only, no business data.

import type { CatalogRecordBase } from './catalog';
import type { Permission } from './access-control';

/** How a grantee comes to have access over a subject's records. */
export const AccessGrantKind = {
  /** The person is acting on their own records. */
  self: 'self',
  /** Parent/guardian of a minor — full access, computed, not a stored consent. */
  guardian_minor: 'guardian_minor',
  /** An adult explicitly delegated scoped, revocable access. */
  consent_delegation: 'consent_delegation',
} as const;
export type AccessGrantKind = (typeof AccessGrantKind)[keyof typeof AccessGrantKind];

export const AccessGrantStatus = {
  active: 'active',
  revoked: 'revoked',
  expired: 'expired',
} as const;
export type AccessGrantStatus = (typeof AccessGrantStatus)[keyof typeof AccessGrantStatus];

/**
 * A stored, explicit consent delegation (kind `consent_delegation`). Guardian-of-minor
 * access is NOT stored as a grant — it is computed from relationship + DOB + jurisdiction.
 */
export interface AccessGrant extends CatalogRecordBase {
  /** Whose records this grant is over. */
  subjectPersonId: string;
  /** Who receives the access. */
  granteePersonId: string;
  kind: typeof AccessGrantKind.consent_delegation;
  /** Data domains covered (e.g. ['email','documents']); empty = all the owner chose. */
  scope: string[];
  /** Permissions conferred (default view). The owner can grant more. */
  permissions: Permission[];
  /** Grant lifecycle (distinct from the record's catalog `status`). */
  grantStatus: AccessGrantStatus;
  grantedAt: number; // epoch ms
  /** The subject person who authorised it (the owner). */
  grantedByPersonId: string;
  validFrom: number; // epoch ms
  validTo?: number; // epoch ms — optional expiry
}

/**
 * The resolved, effective access a grantee has over a subject's records right now.
 * Produced server-side by the access engine; the client only renders it.
 */
export interface EffectiveAccess {
  subjectPersonId: string;
  granteePersonId: string;
  kind: AccessGrantKind;
  /** True for self and guardian-of-minor; consent delegations are scoped. */
  full: boolean;
  /** Data domains the grantee may see (['*'] when full). */
  scope: string[];
  permissions: Permission[];
  /** Whether the subject (owner) can revoke this access. Guardian-of-minor: false. */
  revocableByOwner: boolean;
  /** Why this access exists, for the audit log and UI provenance. */
  reason: string;
}
