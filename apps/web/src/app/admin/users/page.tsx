'use client';

// Users & Roles — RBAC administration. Roles grant permissions on governed functions;
// users hold roles; the server resolves effective access (never the client). Admins can
// CREATE users and assign a role; the role→function matrix and each user's effective
// access are computed with the real @anvaya/domain resolver. Demonstration
// AccessControlModel in state; production reads/writes it via the server (audited).

import { useMemo, useState } from 'react';
import { ThemeProvider, DataGrid, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { AccessControlModel, UserAccount, Permission } from '@anvaya/contracts';
import { rolesForUser, rolePermissionsOnFunction } from '@anvaya/domain';
import { Pill, Chips, whenStr } from '../../../components/cells';

const T = Date.UTC(2026, 5, 1);
const base = { isActive: true, status: 'active' as const, createdAt: T, updatedAt: T };

const INITIAL_MODEL: AccessControlModel = {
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
    ...(['fn_people', 'fn_docs', 'fn_audit', 'fn_secrets'] as const).flatMap((fn) =>
      (['view', 'create', 'edit', 'delete', 'share', 'export'] as Permission[]).map((p, i) => ({ ...base, id: `go_${fn}_${i}`, roleId: 'r_owner', functionId: fn, permission: p })),
    ),
    ...(['fn_people', 'fn_docs'] as const).flatMap((fn) =>
      (['view', 'create', 'edit', 'delete'] as Permission[]).map((p, i) => ({ ...base, id: `ga_${fn}_${i}`, roleId: 'r_admin', functionId: fn, permission: p })),
    ),
    { ...base, id: 'ga_audit', roleId: 'r_admin', functionId: 'fn_audit', permission: 'view' },
    ...(['fn_people', 'fn_docs'] as const).flatMap((fn) =>
      (['view', 'edit'] as Permission[]).map((p, i) => ({ ...base, id: `gm_${fn}_${i}`, roleId: 'r_member', functionId: fn, permission: p })),
    ),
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

let SEQ = 100;

export default function UsersPage() {
  const [model, setModel] = useState<AccessControlModel>(INITIAL_MODEL);
  const [showForm, setShowForm] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [external, setExternal] = useState(false);
  const [roleId, setRoleId] = useState('r_member');

  const roleName = (id: string) => model.roles.find((r) => r.id === id)?.displayName ?? id;

  const createUser = () => {
    const uname = username.trim();
    if (!uname) return;
    const id = `u_${uname.toLowerCase().replace(/[^a-z0-9]/g, '')}_${++SEQ}`;
    const user: UserAccount = { ...base, id, username: uname, displayName: displayName.trim() || uname, external, mustChangePassword: true, createdAt: Date.now(), updatedAt: Date.now() };
    setModel((m) => ({
      ...m,
      users: [user, ...m.users],
      userRoles: [{ ...base, id: `ur_${id}`, userId: id, roleId }, ...m.userRoles],
    }));
    setShowForm(false);
    setUsername(''); setDisplayName(''); setExternal(false); setRoleId('r_member');
  };

  const changeUserRole = (userId: string, newRoleId: string) =>
    setModel((m) => ({ ...m, userRoles: [{ ...base, id: `ur_${userId}`, userId, roleId: newRoleId }, ...m.userRoles.filter((ur) => ur.userId !== userId)] }));

  const columns: GridDataSource<UserAccount>['columns'] = useMemo(() => [
    { key: 'displayName', header: 'Name' },
    { key: 'username', header: 'Username' },
    { key: 'roles', header: 'Role', value: (u) => rolesForUser(model, u.id).map(roleName).join(', '), sortable: false },
    { key: 'external', header: 'Type', value: (u) => (u.external ? 'External' : 'Internal') },
    { key: 'status', header: 'Status', value: (u) => (u.mustChangePassword ? 'Must reset' : 'Active') },
    { key: 'lastLogin', header: 'Last login', value: (u) => u.lastLogin ?? 0 },
  ], [model]);

  const src: GridDataSource<UserAccount> = useMemo(() => ({ columns, rows: model.users }), [columns, model.users]);

  return (
    <main>
      <h1 className="admin-h1">Users &amp; roles</h1>
      <p className="admin-lead">
        Role-based access control. Create users and assign a role; the <strong>server</strong> resolves
        effective access from roles → function grants — the client never grants itself anything. New
        users are flagged “must reset” until they set credentials. Changes are audited in production.
      </p>

      <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
        <button type="button" className="anv-btn anv-btn-primary" onClick={() => setShowForm((s) => !s)} style={{ border: 'none' }}>
          <Icon name="add" size={15} color="#fff" /> {showForm ? 'Close' : 'Create user'}
        </button>
      </div>

      <ThemeProvider>
        {showForm ? (
          <div className="anv-card" style={{ padding: 16, marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 560 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: '#1F2A3D' }}>Create user</div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472', flex: 1, minWidth: 180 }}>
                Username
                <input className="anv-input" placeholder="e.g. nina" value={username} onChange={(e) => setUsername(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472', flex: 1, minWidth: 180 }}>
                Display name
                <input className="anv-input" placeholder="e.g. Nina Patel" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              </label>
            </div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472' }}>
                Role
                <select className="anv-select" style={{ width: 160 }} value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                  {model.roles.map((r) => <option key={r.id} value={r.id}>{r.displayName}</option>)}
                </select>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#1F2A3D' }}>
                <input type="checkbox" checked={external} onChange={(e) => setExternal(e.target.checked)} /> External / federated identity
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="anv-btn anv-btn-primary" onClick={createUser} disabled={!username.trim()} style={{ border: 'none' }}>Create user</button>
              <button type="button" className="anv-btn" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </div>
        ) : null}

        <DataGrid
          source={src}
          title="Users"
          theme="graphite"
          pageSize={8}
          rowKey={(u) => u.id}
          searchPlaceholder="Search users…"
          cellRenderers={{
            roles: (u) => {
              const current = rolesForUser(model, u.id)[0] ?? '';
              return (
                <select className="anv-select" style={{ width: 120 }} value={current} onChange={(e) => changeUserRole(u.id, e.target.value)} aria-label={`Role for ${u.username}`}>
                  {model.roles.map((r) => <option key={r.id} value={r.id}>{r.displayName}</option>)}
                </select>
              );
            },
            external: (u) => <Pill label={u.external ? 'External' : 'Internal'} tone={u.external ? 'amber' : 'grey'} />,
            status: (u) => (u.mustChangePassword ? <Pill label="Must reset" tone="amber" /> : <Pill label="Active" tone="green" />),
            lastLogin: (u) => (u.lastLogin ? whenStr(u.lastLogin) : 'Never'),
          }}
        />

        <h2 className="admin-section-title">Role → permission matrix</h2>
        <div className="anv-card" style={{ overflowX: 'auto', padding: 4 }}>
          <table className="anv-grid" style={{ minWidth: 560 }}>
            <thead>
              <tr>
                <th style={{ padding: '10px 12px', textAlign: 'left' }}>Role</th>
                {model.functions.map((f) => (
                  <th key={f.id} style={{ padding: '10px 12px', textAlign: 'left' }}>{f.name}{f.isSensitive ? ' 🔒' : ''}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {model.roles.map((role) => (
                <tr key={role.id}>
                  <td style={{ padding: '10px 12px', fontWeight: 600 }}>{role.displayName}</td>
                  {model.functions.map((f) => {
                    const perms = rolePermissionsOnFunction(model, role.id, f.id);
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
