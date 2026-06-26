import { describe, it, expect } from 'vitest';
import { ConnectionRequestState as St } from '@anvaya/contracts';
import { canTransitionRequest, transitionRequest, isTerminal, effectiveState, isActionable } from './connection-request';

describe('connection-request consent state machine', () => {
  it('pending can go to accepted/rejected/expired/revoked; terminals go nowhere', () => {
    expect(canTransitionRequest(St.pending, St.accepted)).toBe(true);
    expect(canTransitionRequest(St.pending, St.revoked)).toBe(true);
    expect(canTransitionRequest(St.accepted, St.rejected)).toBe(false);
    expect(isTerminal(St.accepted)).toBe(true);
    expect(isTerminal(St.pending)).toBe(false);
  });

  it('transition throws on an illegal move', () => {
    expect(transitionRequest(St.pending, St.accepted)).toBe(St.accepted);
    expect(() => transitionRequest(St.rejected, St.accepted)).toThrow();
  });

  it('lazy expiry: a pending request past expiry reads as expired and is not actionable', () => {
    const req = { state: St.pending, expiresAt: 1000 };
    expect(effectiveState(req, 500)).toBe(St.pending);
    expect(effectiveState(req, 2000)).toBe(St.expired);
    expect(isActionable(req, 500)).toBe(true);
    expect(isActionable(req, 2000)).toBe(false);
  });
});
