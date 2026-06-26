// Consent state machine for connection requests — pure transition rules, tested. A request the
// other party must confirm before any link/claim happens. Terminal states are final; a pending
// request past its expiry is treated as expired without a write.

import { ConnectionRequestState as St } from '@anvaya/contracts';
import type { ConnectionRequestState } from '@anvaya/contracts';

/** Allowed transitions from each state. Terminal states (accepted/rejected/expired/revoked) → none. */
export const CONNECTION_TRANSITIONS: Readonly<Record<ConnectionRequestState, readonly ConnectionRequestState[]>> = {
  [St.pending]: [St.accepted, St.rejected, St.expired, St.revoked],
  [St.accepted]: [],
  [St.rejected]: [],
  [St.expired]: [],
  [St.revoked]: [],
};

export function isTerminal(state: ConnectionRequestState): boolean {
  return CONNECTION_TRANSITIONS[state].length === 0;
}

export function canTransitionRequest(from: ConnectionRequestState, to: ConnectionRequestState): boolean {
  return CONNECTION_TRANSITIONS[from].includes(to);
}

/** Apply a transition or throw — the single guard every consent write goes through. */
export function transitionRequest(from: ConnectionRequestState, to: ConnectionRequestState): ConnectionRequestState {
  if (!canTransitionRequest(from, to)) {
    throw new Error(`Illegal connection-request transition: ${from} → ${to}`);
  }
  return to;
}

/** Effective state: a pending request whose expiry has passed reads as expired (lazy expiry). */
export function effectiveState(
  req: { state: ConnectionRequestState; expiresAt?: number | null },
  now: number,
): ConnectionRequestState {
  if (req.state === St.pending && req.expiresAt != null && now >= req.expiresAt) return St.expired;
  return req.state;
}

/** Can this request still be acted on (accepted/rejected) right now? */
export function isActionable(
  req: { state: ConnectionRequestState; expiresAt?: number | null },
  now: number,
): boolean {
  return effectiveState(req, now) === St.pending;
}
