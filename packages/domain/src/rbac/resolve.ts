// RBAC resolution — turns the server-held AccessControlModel (roles, function grants,
// user→role assignments) into a user's EFFECTIVE permissions. The server calls this to
// authorize; it never trusts the client. Pure and fully testable.

import type { AccessControlModel, Permission } from '@anvaya/contracts';

/** Role ids assigned to a user. */
export function rolesForUser(model: AccessControlModel, userId: string): string[] {
  return model.userRoles.filter((ur) => ur.userId === userId).map((ur) => ur.roleId);
}

export interface EffectiveAccess {
  userId: string;
  roleIds: string[];
  /** functionId → permissions the user holds on it (union across their roles). */
  functionPermissions: Record<string, Permission[]>;
  /** Union of all permissions the user holds anywhere (coarse capability check). */
  permissions: Permission[];
}

/** Resolve a user's effective access across all their roles. */
export function resolveAccess(model: AccessControlModel, userId: string): EffectiveAccess {
  const roleIds = rolesForUser(model, userId);
  const roleSet = new Set(roleIds);
  const functionPermissions: Record<string, Set<Permission>> = {};
  const all = new Set<Permission>();

  for (const grant of model.roleFunctionGrants) {
    if (!roleSet.has(grant.roleId)) continue;
    (functionPermissions[grant.functionId] ??= new Set()).add(grant.permission);
    all.add(grant.permission);
  }

  return {
    userId,
    roleIds,
    functionPermissions: Object.fromEntries(
      Object.entries(functionPermissions).map(([fn, perms]) => [fn, [...perms]]),
    ),
    permissions: [...all],
  };
}

/** Authorize a specific permission on a specific function for a user. */
export function can(model: AccessControlModel, userId: string, functionId: string, permission: Permission): boolean {
  const roleSet = new Set(rolesForUser(model, userId));
  return model.roleFunctionGrants.some(
    (g) => roleSet.has(g.roleId) && g.functionId === functionId && g.permission === permission,
  );
}

/** Permissions a single role confers on a function (for the role→permission matrix UI). */
export function rolePermissionsOnFunction(model: AccessControlModel, roleId: string, functionId: string): Permission[] {
  return model.roleFunctionGrants
    .filter((g) => g.roleId === roleId && g.functionId === functionId)
    .map((g) => g.permission);
}
