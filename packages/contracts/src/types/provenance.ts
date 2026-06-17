export const VerificationState = {
  unverified: 'unverified',
  verified: 'verified',
  disputed: 'disputed',
  expired: 'expired',
} as const;
export type VerificationState = (typeof VerificationState)[keyof typeof VerificationState];

export interface Provenance {
  sourceDocumentId?: string;
  setBy: string; // actor identifier (not raw PII)
  setAt: number; // unix ms
  verificationState: VerificationState;
  assuranceLevel: number; // 0.0–1.0 (from PERORG / evidence)
}
