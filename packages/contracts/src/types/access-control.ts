// OneFabric — access control (server-authority RBAC).
//
// Adapted from the legacy platform's sys_role / sys_function / sys_role_function
// / sys_role_menu / sys_user / sys_user_role tables. The SERVER is the sole
// authority for access decisions; these contracts describe the model the server
// evaluates — the client never grants itself anything (mirrors PermissionDecision).
//
// SECURITY: the legacy `sys_user` table held a `password` column. We deliberately
// DO NOT model credential/secret material in shared contracts — authentication
// and secret storage are server-side-only concerns. UserAccount carries identity
// metadata only.

import type { CatalogRecordBase } from './catalog';

// --- Permissions a grant can confer. ---
export const Permission = {
  view: 'view',
  create: 'create',
  edit: 'edit',
  delete: 'delete',
  export: 'export',
  share: 'share',
  execute: 'execute', // invoke a SystemFunction
} as const;
export type Permission = (typeof Permission)[keyof typeof Permission];

// --- Role (legacy `sys_role`). ---
export interface Role extends CatalogRecordBase {
  name: string;
  displayName?: string;
  description?: string;
}

// --- Server-side function categories/kinds (legacy `sys_function`). ---
export const FunctionCategory = {
  data: 'data',
  security: 'security',
  audit: 'audit',
  integration: 'integration',
} as const;
export type FunctionCategory = (typeof FunctionCategory)[keyof typeof FunctionCategory];

export const FunctionKind = {
  system: 'system',
  api: 'api',
} as const;
export type FunctionKind = (typeof FunctionKind)[keyof typeof FunctionKind];

// --- A governed server-side operation (legacy `sys_function`). ---
export interface SystemFunction extends CatalogRecordBase {
  name: string;
  displayName?: string;
  description?: string;
  category: FunctionCategory;
  kind: FunctionKind;
  inputParams?: string; // legacy input_params (schema/spec ref)
  outputParams?: string; // legacy output_params
  isSensitive: boolean; // legacy is_sensitive — audited + may require step-up
  isPublic: boolean; // legacy is_public
  version?: string;
}

// --- Grant: role -> function permission (legacy `sys_role_function`). ---
export interface RoleFunctionGrant extends CatalogRecordBase {
  roleId: string;
  functionId: string;
  permission: Permission;
}

// --- Grant: role -> menu permissions (legacy `sys_role_menu`). ---
export interface RoleMenuGrant extends CatalogRecordBase {
  roleId: string;
  menuId: string;
  permissions: Permission[]; // legacy permissions (e.g. ['view'])
}

// --- User identity (legacy `sys_user`) — NO secret material by design. ---
export interface UserAccount extends CatalogRecordBase {
  username: string;
  displayName?: string;
  external: boolean; // legacy external — federated/external identity
  mustChangePassword: boolean; // legacy must_change_password (flag only, no secret)
  lastLogin?: number; // epoch ms
}

// --- Assignment: user -> role (legacy `sys_user_role`). ---
export interface UserRoleAssignment extends CatalogRecordBase {
  userId: string;
  roleId: string;
}

// --- The access-control model for a workspace. ---
export interface AccessControlModel {
  roles: Role[];
  functions: SystemFunction[];
  roleFunctionGrants: RoleFunctionGrant[];
  roleMenuGrants: RoleMenuGrant[];
  users: UserAccount[];
  userRoles: UserRoleAssignment[];
}
