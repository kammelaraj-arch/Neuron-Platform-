// Circle (tenant/family) membership helpers — pure resolution over Membership edges.
// A Circle is the top aggregate; people belong via Membership (role + scope). Used by
// the API and the Tenants & Families admin surface.

import type { Membership, CircleRole } from '@anvaya/contracts';

const ROLE_RANK: Record<CircleRole, number> = { owner: 4, admin: 3, guardian: 2, member: 1, viewer: 0 };

/** Memberships of a circle. */
export function membersOf(memberships: Membership[], circleId: string): Membership[] {
  return memberships.filter((m) => m.circleId === circleId);
}

/** Circles a person belongs to. */
export function circlesForPerson(memberships: Membership[], personId: string): string[] {
  return memberships.filter((m) => m.personId === personId).map((m) => m.circleId);
}

/** A person's role in a circle, if any. */
export function roleOf(memberships: Membership[], circleId: string, personId: string): CircleRole | undefined {
  return memberships.find((m) => m.circleId === circleId && m.personId === personId)?.role;
}

/** Owners/admins may manage a circle (add/remove members, change roles). */
export function canManageCircle(memberships: Membership[], circleId: string, personId: string): boolean {
  const role = roleOf(memberships, circleId, personId);
  return role === 'owner' || role === 'admin';
}

/** Highest-ranked role present in a circle (for summaries). */
export function topRole(memberships: Membership[], circleId: string): CircleRole | undefined {
  return membersOf(memberships, circleId)
    .map((m) => m.role)
    .sort((a, b) => ROLE_RANK[b] - ROLE_RANK[a])[0];
}
