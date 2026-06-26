// Consent-based linking & claim — the request that the OTHER party must confirm before two
// records are linked or a managed Person is claimed. You can never unilaterally declare a
// relationship and gain access to someone's data; linking a self-managed person ALWAYS needs
// their consent. STRUCTURE only — no business data.

export const ConnectionRequestKind = {
  /** Link a relative who ALREADY has an Anvaya account to your family (link, never absorb). */
  link_account: 'link_account',
  /** A managed Person (created by a relative) claims their own record via a verified credential. */
  claim_managed: 'claim_managed',
  /** Assert a relationship to a self-managed person who must confirm it. */
  relationship: 'relationship',
} as const;
export type ConnectionRequestKind = (typeof ConnectionRequestKind)[keyof typeof ConnectionRequestKind];

export const ConnectionRequestState = {
  pending: 'pending',
  accepted: 'accepted',
  rejected: 'rejected',
  expired: 'expired',
  revoked: 'revoked',
} as const;
export type ConnectionRequestState =
  (typeof ConnectionRequestState)[keyof typeof ConnectionRequestState];
