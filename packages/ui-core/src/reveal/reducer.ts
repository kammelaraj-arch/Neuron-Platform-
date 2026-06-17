// PURE FUNCTION — zero React imports, zero DOM, just TypeScript.
import type { RevealState, RevealAction } from './types';

export const initialRevealState: RevealState = {
  status: 'concealed',
  method: null,
  decryptedValue: null,
  expiresAt: null,
  denialReason: null,
  error: null,
};

/**
 * Pure reveal state machine reducer.
 * - Never mutates the input state.
 * - Invalid transitions are no-ops (returns the same state reference).
 */
export function revealReducer(state: RevealState, action: RevealAction): RevealState {
  switch (action.type) {
    case 'REQUEST_REVEAL': {
      // Only allow requesting from concealed, denied, expired, or error states
      if (state.status === 'requesting' || state.status === 'revealed') {
        return state;
      }
      return {
        status: 'requesting',
        method: action.method,
        decryptedValue: null,
        expiresAt: null,
        denialReason: null,
        error: null,
      };
    }

    case 'REVEAL_SUCCESS': {
      // Only valid from 'requesting' state
      if (state.status !== 'requesting') {
        return state;
      }
      return {
        status: 'revealed',
        method: state.method,
        decryptedValue: action.outcome.decryptedValue,
        expiresAt: action.outcome.expiresAt,
        denialReason: null,
        error: null,
      };
    }

    case 'REVEAL_DENIED': {
      // Only valid from 'requesting' state
      if (state.status !== 'requesting') {
        return state;
      }
      return {
        status: 'denied',
        method: state.method,
        decryptedValue: null,
        expiresAt: null,
        denialReason: action.outcome.reason,
        error: null,
      };
    }

    case 'REVEAL_ERROR': {
      // Treat errors as denials — don't leak error details to the UI in a 'revealed' state.
      // Only valid from 'requesting' state.
      if (state.status !== 'requesting') {
        return state;
      }
      return {
        status: 'denied',
        method: state.method,
        decryptedValue: null,
        expiresAt: null,
        denialReason: null,
        // Store error message internally but surface as 'denied' status
        error: action.outcome.message,
      };
    }

    case 'EXPIRE': {
      // Security: clear decryptedValue immediately — never leave plaintext in state after expiry
      return {
        status: 'expired',
        method: state.method,
        decryptedValue: null, // explicitly cleared
        expiresAt: null,
        denialReason: null,
        error: null,
      };
    }

    case 'RESET': {
      return { ...initialRevealState };
    }

    default: {
      // Exhaustive check — TypeScript will error if a case is missed
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}
