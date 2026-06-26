import { describe, it, expect } from 'vitest';
import { IdentityAssuranceLevel as IAL } from '@anvaya/contracts';
import { mergePlan, chooseSurvivor } from './merge';

const party = (over: Partial<Parameters<typeof mergePlan>[0]> = {}) => ({
  id: 'a', personKind: 'external', hasAccount: false, assuranceLevel: IAL.asserted, emails: [], phones: [], ...over,
});

describe('duplicate merge survivorship', () => {
  it('the record with an account survives', () => {
    const r = mergePlan(party({ id: 'a' }), party({ id: 'b', hasAccount: true }));
    expect(r.survivorId).toBe('b');
    expect(r.mergedId).toBe('a');
  });

  it('refuses to merge two accounts (Principle 0)', () => {
    expect(() => mergePlan(party({ id: 'a', hasAccount: true }), party({ id: 'b', hasAccount: true }))).toThrow(/two accounts/);
  });

  it('higher assurance wins when account status is equal', () => {
    const r = mergePlan(party({ id: 'a' }), party({ id: 'b', assuranceLevel: IAL.identity_verified }));
    expect(r.survivorId).toBe('b');
  });

  it('member identity wins over external when assurance equal', () => {
    const r = chooseSurvivor(party({ id: 'a', personKind: 'external' }), party({ id: 'b', personKind: 'member' }));
    expect(r.survivor.id).toBe('b');
    expect(r.reason).toBe('member identity');
  });

  it('unions contact points onto the survivor', () => {
    const r = mergePlan(
      party({ id: 'a', personKind: 'member', emails: ['x@a.com'] }),
      party({ id: 'b', emails: ['y@b.com'], phones: ['+44 1'] }),
    );
    expect(r.survivorId).toBe('a');
    expect(r.emails.sort()).toEqual(['x@a.com', 'y@b.com']);
    expect(r.phones).toEqual(['+44 1']);
  });

  it('cannot merge a record into itself', () => {
    expect(() => mergePlan(party({ id: 'a' }), party({ id: 'a' }))).toThrow(/itself/);
  });
});
