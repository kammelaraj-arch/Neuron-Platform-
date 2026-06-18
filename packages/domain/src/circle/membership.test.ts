import { describe, it, expect } from 'vitest';
import type { Membership } from '@anvaya/contracts';
import { membersOf, circlesForPerson, roleOf, canManageCircle, topRole } from './membership';

const T = 1_700_000_000_000;
const m = (personId: string, circleId: string, role: Membership['role']): Membership => ({ personId, circleId, role, scope: ['*'], since: T });

const ms: Membership[] = [
  m('p_asha', 'c_mehta', 'owner'),
  m('p_ravi', 'c_mehta', 'admin'),
  m('p_meera', 'c_mehta', 'member'),
  m('p_asha', 'c_rao', 'viewer'),
];

describe('circle membership', () => {
  it('lists members of a circle', () => {
    expect(membersOf(ms, 'c_mehta')).toHaveLength(3);
  });
  it('lists circles for a person', () => {
    expect(circlesForPerson(ms, 'p_asha').sort()).toEqual(['c_mehta', 'c_rao']);
  });
  it('resolves a role and management rights', () => {
    expect(roleOf(ms, 'c_mehta', 'p_ravi')).toBe('admin');
    expect(canManageCircle(ms, 'c_mehta', 'p_asha')).toBe(true);
    expect(canManageCircle(ms, 'c_mehta', 'p_meera')).toBe(false);
  });
  it('finds the top role in a circle', () => {
    expect(topRole(ms, 'c_mehta')).toBe('owner');
  });
});
