import { describe, it, expect } from 'vitest';
import { canSeeFullProfile, canInviteToSelfManage } from './access-policy';

describe('family access policy', () => {
  it('full profile: self always', () => {
    expect(canSeeFullProfile({ isSelf: true, targetHasAccount: true, targetIsMinor: false, callerIsGuardian: false })).toBe(true);
  });
  it('full profile: a managed person (no own account) is visible to the family', () => {
    expect(canSeeFullProfile({ isSelf: false, targetHasAccount: false, targetIsMinor: false, callerIsGuardian: false })).toBe(true);
  });
  it('full profile: a self-managed adult is private to others', () => {
    expect(canSeeFullProfile({ isSelf: false, targetHasAccount: true, targetIsMinor: false, callerIsGuardian: false })).toBe(false);
  });
  it('full profile: a guardian sees a self-managed minor; a non-guardian does not', () => {
    expect(canSeeFullProfile({ isSelf: false, targetHasAccount: true, targetIsMinor: true, callerIsGuardian: true })).toBe(true);
    expect(canSeeFullProfile({ isSelf: false, targetHasAccount: true, targetIsMinor: true, callerIsGuardian: false })).toBe(false);
  });

  it('invite: blocked for an existing account', () => {
    expect(canInviteToSelfManage({ hasAccount: true, isMinor: false })).toEqual({ ok: false, reason: 'already-has-account' });
  });
  it('invite: blocked for a minor', () => {
    expect(canInviteToSelfManage({ hasAccount: false, isMinor: true })).toEqual({ ok: false, reason: 'minor' });
  });
  it('invite: allowed for a managed adult', () => {
    expect(canInviteToSelfManage({ hasAccount: false, isMinor: false })).toEqual({ ok: true });
  });
});
