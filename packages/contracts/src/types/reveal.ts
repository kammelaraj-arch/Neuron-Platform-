export const RevealMethod = {
  none: 'none',
  tap: 'tap', // one-tap reveal (sensitive tier)
  pin: 'pin', // PIN step-up (restricted tier = secret/sensitive + restricted permission)
  biometric: 'biometric', // mobile (kept in contract, not built in web MVP)
} as const;
export type RevealMethod = (typeof RevealMethod)[keyof typeof RevealMethod];

export const RevealStatus = {
  concealed: 'concealed',
  requesting: 'requesting',
  revealed: 'revealed',
  denied: 'denied',
  expired: 'expired',
} as const;
export type RevealStatus = (typeof RevealStatus)[keyof typeof RevealStatus];

export interface RevealRequest {
  fieldName: string;
  method: RevealMethod;
  circleId: string;
  purpose?: string;
}

export type RevealOutcome =
  | { status: 'revealed'; decryptedValue: string; expiresAt: number }
  | { status: 'denied'; reason: string }
  | { status: 'error'; message: string };
