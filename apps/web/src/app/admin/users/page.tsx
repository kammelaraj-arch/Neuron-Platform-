'use client';

// Users & Roles — RBAC. Roles grant permissions on governed functions; users hold
// roles; the server resolves effective access (never the client). The role→function
// matrix and each user's roles are computed with the real @anvaya/domain resolver.
// Demonstration AccessControlModel; production reads it from the server.

import { useMemo } from 'react';
import { ThemeProvider, DataGrid } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { AccessControlModel, UserAccount, Permission } from '@anvaya/contracts';
import { rolesForUser, rolePermissionsOnFunction } from '@anvaya/domain';
import { Pill, Chips, whenStr } from '../../../components/cells';

const T = Date.UTC(2026, 5, 1);
const base = { isActive: true, status: 'active' as const, createdAt: T, updatedAt: T };

const MODEL: AccessControlModel = {
  roles: [
    { ...base, id: 'r_owner', name: 'owner', displayName: 'Owner' },
    { ...base, id: 'r_admin', name: 'admin', displayName: 'Admin' },
    { ...base, id: 'r_member', name: 'member', displayName: 'Member' },
    { ...base, id: 'r_viewer', name: 'viewer', displayName: 'Viewer' },
  ],
  functions: [
    { ...base, id: 'fn_people', name: 'People', category: 'data', kind: 'api', isSensitive: false, isPublic: false },
    { ...base, id: 'fn_docs', name: 'Documents', category: 'data', kind: 'api', isSensitive: false, isPublic: false },
    { ...base, id: 'fn_audit', name: 'Audit log', category: 'audit', kind: 'api', isSensitive: true, isPublic: false },
    { ...base, id: 'fn_secrets', name: 'Secrets', category: 'security', kind: 'api', isSensitive: true, isPublic: false },
  ],
  roleFunctionGrants: [
    // owner: everything
    ...(['fn_people', 'fn_docs', 'fn_audit', 'fn_secrets'] as const).flatMap((fn) =>
      (['view', 'create', 'edit', 'delete', 'share', 'export'] as Permission[]).map((p, i) => ({ ...base, id: `go_${fn}_${i}`, roleId: 'r_owner', functionId: fn, permission: p })),
    ),
    // admin: manage data + read audit
    ...(['fn_people', 'fn_docs'] as const).flatMap((fn) =>
      (['view', 'create', 'edit', 'delete'] as Permission[]).map((p, i) => ({ ...base, id: `ga_${fn}_${i}`, roleId: 'r_admin', functionId: fn, permission: p })),
    ),
    { ...base, id: 'ga_audit', roleId: 'r_admin', functionId: 'fn_audit', permission: 'view' },
    // member: view + edit data
    ...(['fn_people', 'fn_docs'] as const).flatMap((fn) =>
      (['view', 'edit'] as Permission[]).map((p, i) => ({ ...base, id: `gm_${fn}_${i}`, roleId: 'r_member', functionId: fn, permission: p })),
    ),
    // viewer: view data only
    { ...base, id: 'gv_people', roleId: 'r_viewer', functionId: 'fn_people', permission: 'view' },
    { ...base, id: 'gv_docs', roleId: 'r_viewer', functionId: 'fn_docs', permission: 'view' },
  ],
  roleMenuGrants: [],
  users: [
    { ...base, id: 'u_asha', username: 'asha', displayName: 'Asha Mehta', external: false, mustChangePassword: false, lastLogin: T + 3 * 86_400_000 },
    { ...base, id: 'u_ravi', username: 'ravi', displayName: 'Ravi Mehta', external: false, mustChangePassword: false, lastLogin: T + 2 * 86_400_000 },
    { ...base, id: 'u_meera', username: 'meera', displayName: 'Meera Mehta', external: false, mustChangePassword: true },
    { ...base, id: 'u_ext', username: 'advisor', displayName: 'Family Advisor', external: true, mustChangePassword: false, lastLogin: T },
  ],
  userRoles: [
    { ...base, id: 'x1', userId: 'u_asha', roleId: 'r_owner' },
    { ...base, id: 'x2', userId: 'u_ravi', roleId: 'r_admin' },
    { ...base, id: 'x3', userId: 'u_meera', roleId: 'r_member' },
    { ...base, id: 'x4', userId: 'u_ext', roleId: 'r_viewer' },
  ],
};

const roleName = (id: string) => MODEL.roles.find((r) => r.id === id)?.displayName ?? id;

const columns: GridDataSource<UserAccount>['columns'] = [
  { key: 'displayName', header: 'Name' },
  { key: 'username', header: 'Username' },
  { key: 'roles', header: 'Roles', value: (u) => rolesForUser(MODEL, u.id).map(roleName).join(', '), sortable: false },
  { key: 'external', header: 'Type', value: (u) => (u.external ? 'External' : 'Internal') },
  { key: 'status', header: 'Status', value: (u) => (u.mustChangePassword ? 'Must reset' : 'Active') },
  { key: 'lastLogin', header: 'Last login', value: (u) => u.lastLogin ?? 0 },
];

export default function UsersPage() {
  const src: GridDataSource<UserAccount> = useMemo(() => ({ columns, rows: MODEL.users }), []);

  return (
    <main>
      <h1 className="admin-h1">Users &amp; roles</h1>
      <p className="admin-lead">
        Role-based access control. Roles grant permissions on governed functions; users hold roles;
        the <strong>server</strong> resolves effective access — the client never grants itself anything.
        Roles and the matrix below are resolved with the real domain RBAC engine.
      </p>

      <ThemeProvider>
        <DataGrid
          source={src}
          title="Users"
          theme="graphite"
          pageSize={8}
          rowKey={(u) => u.id}
          searchPlaceholder="Search users…"
          cellRenderers={{
            roles: (u) => <Chips items={rolesForUser(MODEL, u.id).map(roleName)} tone="blue" />,
            external: (u) => <Pill label={u.external ? 'External' : 'Internal'} tone={u.external ? 'amber' : 'grey'} />,
            status: (u) => (u.mustChangePassword ? <Pill label="Must reset" tone="amber" /> : <Pill label="Active" tone="green" />),
            lastLogin: (u) => (u.lastLogin ? whenStr(u.lastLogin) : 'Never'),
          }}
          rowActions={[{ label: 'Manage roles', icon: 'edit', onClick: () => {} }]}
        />

        <h2 className="admin-section-title">Role → permission matrix</h2>
        <div className="anv-card" style={{ overflowX: 'auto', padding: 4 }}>
          <table className="anv-grid" style={{ minWidth: 560 }}>
            <thead>
              <tr>
                <th style={{ padding: '10px 12px', textAlign: 'left' }}>Role</th>
                {MODEL.functions.map((f) => (
                  <th key={f.id} style={{ padding: '10px 12px', textAlign: 'left' }}>{f.name}{f.isSensitive ? ' 🔒' : ''}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MODEL.roles.map((role) => (
                <tr key={role.id}>
                  <td style={{ padding: '10px 12px', fontWeight: 600 }}>{role.displayName}</td>
                  {MODEL.functions.map((f) => {
                    const perms = rolePermissionsOnFunction(MODEL, role.id, f.id);
                    return (
                      <td key={f.id} style={{ padding: '8px 12px' }}>
                        {perms.length ? <Chips items={perms} tone="green" /> : <span style={{ color: '#98A2B3' }}>—</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ThemeProvider>
    </main>
  );
}
