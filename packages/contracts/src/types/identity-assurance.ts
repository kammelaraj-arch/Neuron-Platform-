// Identity Assurance — how sure we are that a Person record names a real, specific human.
// Principle 0: one real human = one canonical Person = at most one Account. Only VERIFIED
// identities are authoritative; an account can never be issued to an unproven claim.
// STRUCTURE only — no business data.

// --- Identity Assurance Level (IAL), lowest → highest. ---
// A managed Person created by a relative starts ASSERTED (an unverified claim). Verifying a
// contact channel raises it to CONTACT_VERIFIED (the floor for issuing a login). Proofing a
// legal identity (document / eID) raises it to IDENTITY_VERIFIED (authoritative).
export const IdentityAssuranceLevel = {
  asserted: 'asserted', // created by a relative; an unverified claim about a real human
  contact_verified: 'contact_verified', // a verified email/phone channel is bound
  identity_verified: 'identity_verified', // legal name + DOB + country proofed (doc / eID)
} as const;
export type IdentityAssuranceLevel =
  (typeof IdentityAssuranceLevel)[keyof typeof IdentityAssuranceLevel];

/** Ascending rank — compare levels without hardcoding the order at call sites. */
export const IAL_RANK: Readonly<Record<IdentityAssuranceLevel, number>> = {
  [IdentityAssuranceLevel.asserted]: 0,
  [IdentityAssuranceLevel.contact_verified]: 1,
  [IdentityAssuranceLevel.identity_verified]: 2,
};

/** How a credential/identity was proven — recorded on the assurance event for audit. */
export const VerificationMethod = {
  email_link: 'email_link', // magic link to a controlled inbox
  phone_otp: 'phone_otp', // one-time code to a controlled number
  idp_google: 'idp_google', // verified Google sign-in
  idp_apple: 'idp_apple', // verified Apple sign-in
  document: 'document', // government document proofing (passport / licence)
  eid: 'eid', // national eID / Aadhaar / equivalent
} as const;
export type VerificationMethod = (typeof VerificationMethod)[keyof typeof VerificationMethod];

/** The assurance state carried by a Person. `level` is the authoritative floor; the verified
 *  channel keys are blind-indexed elsewhere (party_identifiers/identity_claims) for uniqueness. */
export interface IdentityAssurance {
  level: IdentityAssuranceLevel;
  /** Whether any account (login) is bound to this Person. Principle 0: at most one. */
  hasAccount: boolean;
  verifiedAt?: number;
  verifiedMethod?: VerificationMethod;
}
