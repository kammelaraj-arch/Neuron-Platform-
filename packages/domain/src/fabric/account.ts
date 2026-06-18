// Account provisioning — what happens on signup. Pure + deterministic (ids + clock are
// passed in): creates the tenant Organisation, the family Circle, the owner's UserAccount
// and an owner Membership, all pinned to a home region (data residency). Person records
// are catalog entities (not a typed contract), so the owner is referenced by id.
// Persistence + auth are M2; this assembles the canonical objects the server will store.

import type { CatalogOrganisation, Circle, Membership, UserAccount, RegionCode } from '@anvaya/contracts';

export interface CreateAccountInput {
  organisationId: string;
  circleId: string;
  ownerPersonId: string;
  userId: string;
  orgName: string;
  ownerDisplayName: string;
  username: string;
  region: RegionCode;
  now: number;
}

export interface CreatedAccount {
  organisation: CatalogOrganisation;
  circle: Circle;
  ownerPersonId: string;
  user: UserAccount;
  membership: Membership;
}

export function createAccount(input: CreateAccountInput): CreatedAccount {
  const rec = { isActive: true, status: 'active' as const, createdAt: input.now, updatedAt: input.now };
  return {
    organisation: { ...rec, id: input.organisationId, name: input.orgName, homeRegion: input.region },
    circle: { circleId: input.circleId, circleType: 'family', region: input.region },
    ownerPersonId: input.ownerPersonId,
    user: { ...rec, id: input.userId, username: input.username, displayName: input.ownerDisplayName, external: false, mustChangePassword: true },
    membership: { personId: input.ownerPersonId, circleId: input.circleId, role: 'owner', scope: ['*'], since: input.now },
  };
}
