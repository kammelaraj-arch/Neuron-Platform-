import type { RevealMethod, RevealOutcome, RevealStatus } from '@anvaya/contracts';

export interface RevealState {
  status: RevealStatus;
  method: RevealMethod | null;
  decryptedValue: string | null;
  expiresAt: number | null;
  denialReason: string | null;
  error: string | null;
}

export type RevealAction =
  | { type: 'REQUEST_REVEAL'; method: RevealMethod }
  | { type: 'REVEAL_SUCCESS'; outcome: Extract<RevealOutcome, { status: 'revealed' }> }
  | { type: 'REVEAL_DENIED'; outcome: Extract<RevealOutcome, { status: 'denied' }> }
  | { type: 'REVEAL_ERROR'; outcome: Extract<RevealOutcome, { status: 'error' }> }
  | { type: 'EXPIRE' }
  | { type: 'RESET' };
