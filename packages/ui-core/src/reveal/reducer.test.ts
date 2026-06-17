import { describe, it, expect } from 'vitest';
import { revealReducer, initialRevealState } from './reducer';
import type { RevealState, RevealAction } from './types';

const revealedOutcome = {
  status: 'revealed' as const,
  decryptedValue: 'secret-value-123',
  expiresAt: Date.now() + 60_000,
};

const deniedOutcome = {
  status: 'denied' as const,
  reason: 'Insufficient permissions',
};

const errorOutcome = {
  status: 'error' as const,
  message: 'Network timeout',
};

describe('revealReducer', () => {
  describe('initialRevealState', () => {
    it('should have status concealed', () => {
      expect(initialRevealState.status).toBe('concealed');
    });

    it('should have all null fields', () => {
      expect(initialRevealState.method).toBeNull();
      expect(initialRevealState.decryptedValue).toBeNull();
      expect(initialRevealState.expiresAt).toBeNull();
      expect(initialRevealState.denialReason).toBeNull();
      expect(initialRevealState.error).toBeNull();
    });
  });

  describe('REQUEST_REVEAL', () => {
    it('transitions from concealed to requesting with correct method', () => {
      const action: RevealAction = { type: 'REQUEST_REVEAL', method: 'tap' };
      const next = revealReducer(initialRevealState, action);
      expect(next.status).toBe('requesting');
      expect(next.method).toBe('tap');
    });

    it('transitions from denied to requesting', () => {
      const deniedState: RevealState = {
        ...initialRevealState,
        status: 'denied',
        denialReason: 'previous denial',
      };
      const next = revealReducer(deniedState, { type: 'REQUEST_REVEAL', method: 'pin' });
      expect(next.status).toBe('requesting');
      expect(next.method).toBe('pin');
    });

    it('transitions from expired to requesting', () => {
      const expiredState: RevealState = { ...initialRevealState, status: 'expired' };
      const next = revealReducer(expiredState, { type: 'REQUEST_REVEAL', method: 'tap' });
      expect(next.status).toBe('requesting');
    });

    it('is a no-op when already requesting', () => {
      const requestingState: RevealState = {
        ...initialRevealState,
        status: 'requesting',
        method: 'tap',
      };
      const next = revealReducer(requestingState, { type: 'REQUEST_REVEAL', method: 'pin' });
      expect(next).toBe(requestingState); // same reference
    });

    it('is a no-op when already revealed', () => {
      const revealedState: RevealState = {
        ...initialRevealState,
        status: 'revealed',
        decryptedValue: 'some-value',
        expiresAt: Date.now() + 60_000,
      };
      const next = revealReducer(revealedState, { type: 'REQUEST_REVEAL', method: 'tap' });
      expect(next).toBe(revealedState); // same reference
    });

    it('clears previous error when re-requesting', () => {
      const deniedWithError: RevealState = {
        ...initialRevealState,
        status: 'denied',
        error: 'previous network error',
      };
      const next = revealReducer(deniedWithError, { type: 'REQUEST_REVEAL', method: 'tap' });
      expect(next.error).toBeNull();
    });
  });

  describe('REVEAL_SUCCESS', () => {
    it('transitions from requesting to revealed with decryptedValue and expiresAt', () => {
      const requestingState: RevealState = {
        ...initialRevealState,
        status: 'requesting',
        method: 'tap',
      };
      const next = revealReducer(requestingState, {
        type: 'REVEAL_SUCCESS',
        outcome: revealedOutcome,
      });
      expect(next.status).toBe('revealed');
      expect(next.decryptedValue).toBe('secret-value-123');
      expect(next.expiresAt).toBe(revealedOutcome.expiresAt);
    });

    it('is a no-op from concealed state (invalid transition)', () => {
      const next = revealReducer(initialRevealState, {
        type: 'REVEAL_SUCCESS',
        outcome: revealedOutcome,
      });
      expect(next).toBe(initialRevealState);
    });

    it('is a no-op from denied state (invalid transition)', () => {
      const deniedState: RevealState = { ...initialRevealState, status: 'denied' };
      const next = revealReducer(deniedState, {
        type: 'REVEAL_SUCCESS',
        outcome: revealedOutcome,
      });
      expect(next).toBe(deniedState);
    });

    it('preserves the method from the requesting state', () => {
      const requestingState: RevealState = {
        ...initialRevealState,
        status: 'requesting',
        method: 'pin',
      };
      const next = revealReducer(requestingState, {
        type: 'REVEAL_SUCCESS',
        outcome: revealedOutcome,
      });
      expect(next.method).toBe('pin');
    });
  });

  describe('REVEAL_DENIED', () => {
    it('transitions from requesting to denied with denialReason', () => {
      const requestingState: RevealState = {
        ...initialRevealState,
        status: 'requesting',
        method: 'tap',
      };
      const next = revealReducer(requestingState, {
        type: 'REVEAL_DENIED',
        outcome: deniedOutcome,
      });
      expect(next.status).toBe('denied');
      expect(next.denialReason).toBe('Insufficient permissions');
    });

    it('is a no-op from concealed state', () => {
      const next = revealReducer(initialRevealState, {
        type: 'REVEAL_DENIED',
        outcome: deniedOutcome,
      });
      expect(next).toBe(initialRevealState);
    });

    it('does not carry over decryptedValue', () => {
      const requestingState: RevealState = {
        ...initialRevealState,
        status: 'requesting',
        method: 'tap',
      };
      const next = revealReducer(requestingState, {
        type: 'REVEAL_DENIED',
        outcome: deniedOutcome,
      });
      expect(next.decryptedValue).toBeNull();
      expect(next.expiresAt).toBeNull();
    });
  });

  describe('REVEAL_ERROR', () => {
    it('transitions from requesting to denied status (errors surface as denials)', () => {
      const requestingState: RevealState = {
        ...initialRevealState,
        status: 'requesting',
        method: 'tap',
      };
      const next = revealReducer(requestingState, {
        type: 'REVEAL_ERROR',
        outcome: errorOutcome,
      });
      // Error surfaces as 'denied' — we never leak technical errors into revealed state
      expect(next.status).toBe('denied');
    });

    it('stores the error message internally', () => {
      const requestingState: RevealState = {
        ...initialRevealState,
        status: 'requesting',
        method: 'tap',
      };
      const next = revealReducer(requestingState, {
        type: 'REVEAL_ERROR',
        outcome: errorOutcome,
      });
      expect(next.error).toBe('Network timeout');
    });

    it('does not set decryptedValue on error', () => {
      const requestingState: RevealState = {
        ...initialRevealState,
        status: 'requesting',
        method: 'tap',
      };
      const next = revealReducer(requestingState, {
        type: 'REVEAL_ERROR',
        outcome: errorOutcome,
      });
      expect(next.decryptedValue).toBeNull();
    });

    it('is a no-op from concealed state', () => {
      const next = revealReducer(initialRevealState, {
        type: 'REVEAL_ERROR',
        outcome: errorOutcome,
      });
      expect(next).toBe(initialRevealState);
    });
  });

  describe('EXPIRE', () => {
    it('transitions from revealed to expired', () => {
      const revealedState: RevealState = {
        ...initialRevealState,
        status: 'revealed',
        decryptedValue: 'secret-value-123',
        expiresAt: Date.now() - 1, // already past
      };
      const next = revealReducer(revealedState, { type: 'EXPIRE' });
      expect(next.status).toBe('expired');
    });

    it('clears decryptedValue on expiry (security: never leave plaintext in state)', () => {
      const revealedState: RevealState = {
        ...initialRevealState,
        status: 'revealed',
        decryptedValue: 'super-secret',
        expiresAt: 12345,
      };
      const next = revealReducer(revealedState, { type: 'EXPIRE' });
      expect(next.decryptedValue).toBeNull();
      expect(next.expiresAt).toBeNull();
    });

    it('can expire from any non-terminal state', () => {
      const requestingState: RevealState = { ...initialRevealState, status: 'requesting', method: 'tap' };
      const next = revealReducer(requestingState, { type: 'EXPIRE' });
      expect(next.status).toBe('expired');
      expect(next.decryptedValue).toBeNull();
    });
  });

  describe('RESET', () => {
    it('returns to initialRevealState from revealed', () => {
      const revealedState: RevealState = {
        status: 'revealed',
        method: 'pin',
        decryptedValue: 'some-secret',
        expiresAt: Date.now() + 60_000,
        denialReason: null,
        error: null,
      };
      const next = revealReducer(revealedState, { type: 'RESET' });
      expect(next.status).toBe('concealed');
      expect(next.method).toBeNull();
      expect(next.decryptedValue).toBeNull();
      expect(next.expiresAt).toBeNull();
      expect(next.denialReason).toBeNull();
      expect(next.error).toBeNull();
    });

    it('returns to initialRevealState from denied', () => {
      const deniedState: RevealState = {
        ...initialRevealState,
        status: 'denied',
        denialReason: 'Access revoked',
      };
      const next = revealReducer(deniedState, { type: 'RESET' });
      expect(next.status).toBe('concealed');
      expect(next.denialReason).toBeNull();
    });

    it('returns to initialRevealState from expired', () => {
      const expiredState: RevealState = { ...initialRevealState, status: 'expired' };
      const next = revealReducer(expiredState, { type: 'RESET' });
      expect(next.status).toBe('concealed');
    });
  });

  describe('Immutability', () => {
    it('returns a new object, never mutates input state', () => {
      const original = { ...initialRevealState };
      const originalRef = { ...initialRevealState };
      const next = revealReducer(original, { type: 'REQUEST_REVEAL', method: 'tap' });
      // Original is not mutated
      expect(original.status).toBe(originalRef.status);
      expect(original.method).toBe(originalRef.method);
      // New state is a different object
      expect(next).not.toBe(original);
    });

    it('RESET returns a new object (not the initialRevealState reference)', () => {
      const next = revealReducer(initialRevealState, { type: 'RESET' });
      expect(next).not.toBe(initialRevealState);
    });

    it('EXPIRE from revealed returns new object without decryptedValue', () => {
      const revealedState: RevealState = {
        status: 'revealed',
        method: 'tap',
        decryptedValue: 'plaintext',
        expiresAt: 99999,
        denialReason: null,
        error: null,
      };
      const snapshot = { ...revealedState };
      const next = revealReducer(revealedState, { type: 'EXPIRE' });
      // Original not mutated
      expect(revealedState.decryptedValue).toBe(snapshot.decryptedValue);
      // New state has cleared value
      expect(next.decryptedValue).toBeNull();
    });
  });
});
