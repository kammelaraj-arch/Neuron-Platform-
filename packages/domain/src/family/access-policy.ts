// Family access POLICY — the pure, tested decisions behind "who can see a member's full profile"
// and "who can be invited to self-manage". The API gathers the facts (is it me? does the target
// have an account? are they a minor? am I their guardian?) and calls these so the security rule is
// one tested place, not scattered/duplicated. Server-authoritative; the client only renders it.

export interface ProfileAccessInput {
  /** The viewer is the subject themselves. */
  isSelf: boolean;
  /** The target person has their own login (self-managed) — vs family-managed. */
  targetHasAccount: boolean;
  /** The target is under the age of majority. */
  targetIsMinor: boolean;
  /** The viewer holds an active guardian/parent edge to the target. */
  callerIsGuardian: boolean;
}

/**
 * Full access to another person's record is granted to: the person themselves; any family member
 * for a MANAGED person (no login of their own); or a guardian of a MINOR. Everyone else gets the
 * basic view (sensitive fields withheld). Consent-based sharing for self-managed adults is layered
 * on top by the caller (an explicit grant) — not decided here.
 */
export function canSeeFullProfile(i: ProfileAccessInput): boolean {
  if (i.isSelf) return true;
  if (!i.targetHasAccount) return true;
  if (i.targetIsMinor && i.callerIsGuardian) return true;
  return false;
}

export type InviteBlockReason = 'already-has-account' | 'minor';
export interface InviteEligibility { ok: boolean; reason?: InviteBlockReason }

/**
 * A person can be invited to claim & self-manage their record only if they don't already have an
 * account and are not a minor (a minor is guardian-managed until the age of majority).
 */
export function canInviteToSelfManage(i: { hasAccount: boolean; isMinor: boolean }): InviteEligibility {
  if (i.hasAccount) return { ok: false, reason: 'already-has-account' };
  if (i.isMinor) return { ok: false, reason: 'minor' };
  return { ok: true };
}
