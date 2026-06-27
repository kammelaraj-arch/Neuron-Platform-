// Field/category-level CRUD permissions — the pure, tested rules for "who can do what" on a
// person's data within a family circle. The API gathers the facts (is it me? am I the owner/a
// guardian? does the target self-manage? are they a minor, and how old? is this category/field
// sensitive?) and calls resolveCrud so the strict, AUDITABLE permission model lives in one place.
// Server-authoritative; the client only renders the decision (and disables what isn't permitted).

export type CrudAction = 'view' | 'create' | 'edit' | 'delete';

export interface CrudGrant {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

export interface PermissionContext {
  /** The viewer is the subject themselves. */
  isSelf: boolean;
  /** The viewer is the circle owner / a manager (account-level control). */
  isOwner: boolean;
  /** The viewer holds an active guardian/parent edge to the target. */
  callerIsGuardian: boolean;
  /** The target person self-manages (has their own login) — vs family-managed. */
  targetHasAccount: boolean;
  /** The target is under the age of majority. */
  targetIsMinor: boolean;
  /** The target's age in years (for the 12+ self-access rule); null if unknown. */
  targetAgeYears: number | null;
  /** This category/field carries higher-sensitivity data (national IDs, health, legal…). */
  sensitive: boolean;
  /** The category id (e.g. 'education') — drives the school-info exception for 12+ minors. */
  category?: string;
}

const NONE: CrudGrant = { view: false, create: false, edit: false, delete: false };
const VIEW_ONLY: CrudGrant = { view: true, create: false, edit: false, delete: false };
const FULL: CrudGrant = { view: true, create: true, edit: true, delete: true };

/** The age (years) at which a managed minor may log in to VIEW their own profile (read-only) and
 *  maintain school information. Below this they have no self access (guardian-managed). */
export const SELF_VIEW_AGE = 12;
/** Categories a 12+ minor may add to / edit on their own profile (everything else stays read-only). */
export const MINOR_SELF_EDIT_CATEGORIES = new Set(['education']);

/**
 * Resolve the CRUD a viewer may perform on a target's category/field.
 *
 * Rules (strict, in order):
 *  - SELF, adult                → full control of their own data.
 *  - SELF, minor < 12           → no self access (guardian-managed).
 *  - SELF, minor 12–17          → read-only, except they may add/maintain school info.
 *  - GUARDIAN of a minor        → full control of the minor's data.
 *  - OWNER of a MANAGED member  → full control (the family manages them).
 *  - OWNER of a SELF-MANAGED adult → view only; sensitive needs an explicit consent grant (→ none here).
 *  - OTHER family member, managed member  → view only.
 *  - OTHER family member, self-managed adult → sensitive: none; otherwise view only.
 */
export function resolveCrud(c: PermissionContext): CrudGrant {
  if (c.isSelf) {
    if (c.targetIsMinor) {
      const age = c.targetAgeYears ?? 0;
      if (age < SELF_VIEW_AGE) return NONE;
      if (c.category && MINOR_SELF_EDIT_CATEGORIES.has(c.category)) return { view: true, create: true, edit: true, delete: false };
      return VIEW_ONLY;
    }
    return FULL;
  }
  if (c.targetIsMinor && c.callerIsGuardian) return FULL;
  if (c.isOwner) {
    if (!c.targetHasAccount) return FULL;
    return c.sensitive ? NONE : VIEW_ONLY;
  }
  if (!c.targetHasAccount) return VIEW_ONLY;
  return c.sensitive ? NONE : VIEW_ONLY;
}

/** Convenience: may the viewer perform a single action? */
export function canDo(action: CrudAction, c: PermissionContext): boolean {
  return resolveCrud(c)[action];
}
