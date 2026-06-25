// Identity Assurance — pure rules for Principle 0 (one real human = one canonical Person =
// at most one Account). Only a CONTACT_VERIFIED-or-higher Person may be issued a login, and
// never one that already has an account. Verification raises the level monotonically (a level
// is never lowered by a weaker signal). Server-side, tested.

import {
  IAL_RANK,
  IdentityAssuranceLevel,
  VerificationMethod,
  type IdentityAssurance,
} from '@anvaya/contracts';

/** Compare two levels: -1 / 0 / 1 (a below / equal / above b). */
export function compareIAL(a: IdentityAssuranceLevel, b: IdentityAssuranceLevel): number {
  return Math.sign(IAL_RANK[a] - IAL_RANK[b]);
}

/** Is `level` at least `min`? */
export function atLeastIAL(level: IdentityAssuranceLevel, min: IdentityAssuranceLevel): boolean {
  return IAL_RANK[level] >= IAL_RANK[min];
}

/** The level a verification method establishes on its own. */
export function levelForMethod(method: VerificationMethod): IdentityAssuranceLevel {
  switch (method) {
    case VerificationMethod.document:
    case VerificationMethod.eid:
      return IdentityAssuranceLevel.identity_verified;
    case VerificationMethod.email_link:
    case VerificationMethod.phone_otp:
    case VerificationMethod.idp_google:
    case VerificationMethod.idp_apple:
      return IdentityAssuranceLevel.contact_verified;
  }
}

/** Apply a verification — raises the level monotonically (never downgrades). */
export function raiseAssurance(
  current: IdentityAssurance,
  method: VerificationMethod,
  at: number,
): IdentityAssurance {
  const candidate = levelForMethod(method);
  const next = atLeastIAL(current.level, candidate) ? current.level : candidate;
  return { ...current, level: next, verifiedMethod: method, verifiedAt: at };
}

/** Principle 0 gate: a Person may be issued/claim a login only if verified to at least
 *  CONTACT_VERIFIED and not already bound to an account. */
export function canProvisionAccount(a: IdentityAssurance): boolean {
  return !a.hasAccount && atLeastIAL(a.level, IdentityAssuranceLevel.contact_verified);
}

/** A new managed Person created by a relative — an unverified claim, no login. */
export function assertedAssurance(): IdentityAssurance {
  return { level: IdentityAssuranceLevel.asserted, hasAccount: false };
}
