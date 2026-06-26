// Minor capability policy — metadata-driven (NEVER hardcoded) allow-list of the self-service
// actions a minor with a restricted login may perform. Everything else is guardian-managed.
// Age is derived from DOB against the jurisdiction's age of majority (see guardianship.ts).
// Pure + tested.

/** Self-service actions a minor's restricted login MAY be granted (extensible). */
export const MinorAction = {
  view_own: 'view_own',
  add_school_record: 'add_school_record',
  add_activity_certificate: 'add_activity_certificate',
  add_achievement: 'add_achievement',
  edit_own_contact: 'edit_own_contact',
} as const;
export type MinorAction = (typeof MinorAction)[keyof typeof MinorAction];

/** A configurable policy: which actions are allowed, and the age (per jurisdiction) at which the
 *  person self-manages fully. Stored as metadata so it can vary by family/jurisdiction. */
export interface MinorCapabilityPolicy {
  allow: readonly MinorAction[];
  /** Age (years) at which guardian management ends and full self-management begins. */
  selfManageFromAge: number;
}

/** A safe default: read + a few low-risk self-service writes; full self-management at 18. */
export function defaultMinorPolicy(): MinorCapabilityPolicy {
  return {
    allow: [
      MinorAction.view_own,
      MinorAction.add_school_record,
      MinorAction.add_activity_certificate,
      MinorAction.add_achievement,
      MinorAction.edit_own_contact,
    ],
    selfManageFromAge: 18,
  };
}

/** May a minor perform this action under the policy? */
export function minorCan(policy: MinorCapabilityPolicy, action: MinorAction): boolean {
  return policy.allow.includes(action);
}

/** Has the person reached the policy's self-management age (emancipation due)? */
export function reachedSelfManagement(policy: MinorCapabilityPolicy, ageYears: number): boolean {
  return ageYears >= policy.selfManageFromAge;
}
