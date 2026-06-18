import { describe, it, expect } from 'vitest';
import type { AccessControlModel } from '@anvaya/contracts';
import { resolveAccess, can, rolesForUser } from './resolve';

const T = 1_700_000_000_000;
const base = { isActive: true, status: 'active' as const, createdAt: T, updatedAt: T };

const model: AccessControlModel = {
  roles: [
    { ...base, id: 'r_admin', name: 'admin' },
    { ...base, id: 'r_viewer', name: 'viewer' },
  ],
  functions: [
    { ...base, id: 'fn_people', name: 'people', category: 'data', kind: 'api', isSensitive: false, isPublic: false },
  ],
  roleFunctionGrants: [
    { ...base, id: 'g1', roleId: 'r_admin', functionId: 'fn_people', permission: 'view' },
    { ...base, id: 'g2', roleId: 'r_admin', functionId: 'fn_people', permission: 'edit' },
    { ...base, id: 'g3', roleId: 'r_viewer', functionId: 'fn_people', permission: 'view' },
  ],
  roleMenuGrants: [],
  users: [
    { ...base, id: 'u_a', username: 'asha', external: false, mustChangePassword: false },
    { ...base, id: 'u_v', username: 'vik', external: false, mustChangePassword: false },
  ],
  userRoles: [
    { ...base, id: 'ur1', userId: 'u_a', roleId: 'r_admin' },
    { ...base, id: 'ur2', userId: 'u_v', roleId: 'r_viewer' },
  ],
};

describe('rbac resolve', () => {
  it('lists a user roles', () => {
    expect(rolesForUser(model, 'u_a')).toEqual(['r_admin']);
  });

  it('resolves effective permissions (union across roles)', () => {
    const a = resolveAccess(model, 'u_a');
    expect(a.functionPermissions['fn_people']!.sort()).toEqual(['edit', 'view']);
    expect(a.permissions.sort()).toEqual(['edit', 'view']);
    const v = resolveAccess(model, 'u_v');
    expect(v.functionPermissions['fn_people']).toEqual(['view']);
  });

  it('authorizes a specific permission on a function', () => {
    expect(can(model, 'u_a', 'fn_people', 'edit')).toBe(true);
    expect(can(model, 'u_v', 'fn_people', 'edit')).toBe(false);
    expect(can(model, 'u_v', 'fn_people', 'view')).toBe(true);
  });
});
