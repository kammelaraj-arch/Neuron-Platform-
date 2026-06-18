import { describe, it, expect } from 'vitest';
import { createAccount } from './account';

const T = 1_700_000_000_000;

describe('createAccount (signup provisioning)', () => {
  const acct = createAccount({
    organisationId: 'org_1', circleId: 'c_1', ownerPersonId: 'p_1', userId: 'u_1',
    orgName: 'Mehta family', ownerDisplayName: 'Asha Mehta', username: 'asha', region: 'IN', now: T,
  });

  it('pins the organisation + circle to the home region', () => {
    expect(acct.organisation.homeRegion).toBe('IN');
    expect(acct.circle.region).toBe('IN');
    expect(acct.circle.circleType).toBe('family');
  });

  it('makes the signer the owner who must set credentials', () => {
    expect(acct.membership.role).toBe('owner');
    expect(acct.membership.personId).toBe('p_1');
    expect(acct.membership.scope).toEqual(['*']);
    expect(acct.user.mustChangePassword).toBe(true);
    expect(acct.user.external).toBe(false);
  });
});
