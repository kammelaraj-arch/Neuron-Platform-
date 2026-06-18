'use client';

// Tenants & Families — family administration. A Circle is the top aggregate (a family,
// for MVP); people join via a Membership (role + data scope). Owners/admins can MANAGE
// their family: add members, change roles, adjust scope, and remove members — all gated
// by the real domain canManageCircle. Each circle is pinned to a home region (residency).
// Demonstration circles/memberships in state; production persists via the server, and
// every membership change is audited.

import { useMemo, useState } from 'react';
import { ThemeProvider, DataGrid, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { Circle, Membership, CircleRole } from '@anvaya/contracts';
import { CircleRole as Roles } from '@anvaya/contracts';
import { membersOf, topRole, canManageCircle } from '@anvaya/domain';
import { Pill, Chips, whenStr, type Tone } from '../../../components/cells';

// The signed-in person, for this demo (owner of the Mehta family → can manage it).
const CURRENT_PERSON = 'p_asha';

const PEOPLE: Record<string, string> = {
  p_asha: 'Asha Mehta', p_ravi: 'Ravi Mehta', p_meera: 'Meera Mehta',
  p_sunil: 'Sunil Rao', p_leela: 'Leela Rao', p_tom: 'Tom Carter', p_nina: 'Nina Patel',
  p_arjun: 'Arjun Shah', p_priya: 'Priya Shah', p_kiran: 'Kiran Bose',
};
const SCOPES = ['identity', 'documents', 'finance', 'health'];

const CIRCLES: Circle[] = [
  { circleId: 'c_mehta', circleType: 'family', region: 'IN' },
  { circleId: 'c_rao', circleType: 'family', region: 'IN' },
  { circleId: 'c_carter', circleType: 'family', region: 'UK' },
];

const T = Date.UTC(2025, 0, 1);
const SEED: Membership[] = [
  { personId: 'p_asha', circleId: 'c_mehta', role: 'owner', scope: ['*'], since: T },
  { personId: 'p_ravi', circleId: 'c_mehta', role: 'admin', scope: ['*'], since: T },
  { personId: 'p_meera', circleId: 'c_mehta', role: 'member', scope: ['identity', 'documents'], since: T + 86_400_000 },
  { personId: 'p_sunil', circleId: 'c_rao', role: 'owner', scope: ['*'], since: T },
  { personId: 'p_asha', circleId: 'c_rao', role: 'viewer', scope: ['identity'], since: T + 5 * 86_400_000 },
  { personId: 'p_tom', circleId: 'c_carter', role: 'owner', scope: ['*'], since: T },
  { personId: 'p_nina', circleId: 'c_carter', role: 'member', scope: ['documents'], since: T },
];

const ROLE_TONE: Record<CircleRole, Tone> = { owner: 'green', admin: 'blue', guardian: 'amber', member: 'grey', viewer: 'grey' };
const ROLE_LIST = Object.values(Roles);

export default function FamiliesPage() {
  const [memberships, setMemberships] = useState<Membership[]>(SEED);
  const [circleId, setCircleId] = useState('c_mehta');
  const [addPerson, setAddPerson] = useState('');
  const [addRole, setAddRole] = useState<CircleRole>('member');

  const canManage = canManageCircle(memberships, circleId, CURRENT_PERSON);
  const members = useMemo(() => membersOf(memberships, circleId), [memberships, circleId]);
  const availableToAdd = Object.keys(PEOPLE).filter((p) => !members.some((m) => m.personId === p));

  const changeRole = (personId: string, role: CircleRole) =>
    setMemberships((ms) => ms.map((m) => (m.circleId === circleId && m.personId === personId ? { ...m, role } : m)));
  const toggleScope = (personId: string, scope: string) =>
    setMemberships((ms) => ms.map((m) => {
      if (!(m.circleId === circleId && m.personId === personId)) return m;
      const has = m.scope.includes(scope) || m.scope.includes('*');
      const base = m.scope.includes('*') ? [...SCOPES] : m.scope;
      return { ...m, scope: has ? base.filter((s) => s !== scope) : [...base, scope] };
    }));
  const removeMember = (personId: string) =>
    setMemberships((ms) => ms.filter((m) => !(m.circleId === circleId && m.personId === personId)));
  const addMember = () => {
    if (!addPerson) return;
    setMemberships((ms) => [...ms, { personId: addPerson, circleId, role: addRole, scope: ['identity'], since: Date.now() }]);
    setAddPerson('');
    setAddRole('member');
  };

  const circleSrc: GridDataSource<Circle> = useMemo(() => ({
    columns: [
      { key: 'circleId', header: 'Circle' },
      { key: 'circleType', header: 'Type' },
      { key: 'region', header: 'Region' },
      { key: 'members', header: 'Members', value: (c) => membersOf(memberships, c.circleId).length, align: 'right' },
    ],
    rows: CIRCLES,
  }), [memberships]);

  return (
    <main>
      <h1 className="admin-h1">Tenants &amp; families</h1>
      <p className="admin-lead">
        Administer a <strong>family</strong> (a Circle): add or remove members, change their role, and
        set which data domains each member can access. Management is gated by the real domain rules —
        only an <strong>owner or admin</strong> may make changes. Each family is pinned to a home region.
      </p>

      <ThemeProvider>
        <DataGrid
          source={circleSrc}
          title="Families"
          theme="graphite"
          pageSize={6}
          rowKey={(c) => c.circleId}
          searchable={false}
          allowViewToggle={false}
          cellRenderers={{
            circleId: (c) => <code style={{ fontSize: 12.5 }}>{c.circleId}{c.circleId === circleId ? ' ◂' : ''}</code>,
            circleType: (c) => <Pill label={c.circleType} tone="blue" />,
            region: (c) => <Pill label={c.region} tone="grey" />,
          }}
          rowActions={[{ label: 'Manage family', icon: 'edit', onClick: (c) => setCircleId(c.circleId) }]}
        />

        <h2 className="admin-section-title" style={{ textTransform: 'capitalize' }}>
          Managing <code>{circleId}</code>
          {canManage
            ? <span style={{ marginLeft: 10 }}><Pill label="You can manage" tone="green" /></span>
            : <span style={{ marginLeft: 10 }}><Pill label="View only — not an owner/admin" tone="amber" /></span>}
        </h2>

        <div className="anv-card" style={{ padding: 4 }}>
          <table className="anv-grid" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th style={{ padding: '10px 12px', textAlign: 'left' }}>Member</th>
                <th style={{ padding: '10px 12px', textAlign: 'left' }}>Role</th>
                <th style={{ padding: '10px 12px', textAlign: 'left' }}>Data scope</th>
                <th style={{ padding: '10px 12px', textAlign: 'left' }}>Since</th>
                <th style={{ padding: '10px 12px' }} />
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.personId}>
                  <td style={{ padding: '10px 12px', fontWeight: 600 }}>{PEOPLE[m.personId] ?? m.personId}</td>
                  <td style={{ padding: '8px 12px' }}>
                    {canManage ? (
                      <select className="anv-select" style={{ width: 130 }} value={m.role} onChange={(e) => changeRole(m.personId, e.target.value as CircleRole)}>
                        {ROLE_LIST.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    ) : <Pill label={m.role} tone={ROLE_TONE[m.role]} />}
                  </td>
                  <td style={{ padding: '8px 12px' }}>
                    {m.scope.includes('*') ? <Chips items={['all data']} tone="green" /> : (
                      <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 5 }}>
                        {SCOPES.map((s) => {
                          const on = m.scope.includes(s);
                          return (
                            <button key={s} type="button" disabled={!canManage} onClick={() => toggleScope(m.personId, s)}
                              style={{ fontSize: 11, fontWeight: 600, borderRadius: 6, padding: '2px 8px', cursor: canManage ? 'pointer' : 'default',
                                border: `1px solid ${on ? '#0A84FF' : 'var(--g-border,#444)'}`, background: on ? 'rgba(10,132,255,0.16)' : 'transparent', color: on ? '#0A6CE0' : '#8A97A8' }}>
                              {s}
                            </button>
                          );
                        })}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '10px 12px', color: '#8A97A8', fontSize: 12.5 }}>{whenStr(m.since)}</td>
                  <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                    {canManage && m.role !== 'owner' ? (
                      <button type="button" className="anv-btn" onClick={() => removeMember(m.personId)} title="Remove member" aria-label="Remove member">
                        <Icon name="delete" size={14} color="#B11F1F" />
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
              {members.length === 0 ? (
                <tr><td colSpan={5} style={{ padding: 16, textAlign: 'center', color: '#8A97A8' }}>No members.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {canManage ? (
          <div className="anv-card" style={{ padding: 14, marginTop: 12, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 13 }}>Add member:</strong>
            <select className="anv-select" style={{ width: 200 }} value={addPerson} onChange={(e) => setAddPerson(e.target.value)} aria-label="Person to add">
              <option value="">Select a person…</option>
              {availableToAdd.map((p) => <option key={p} value={p}>{PEOPLE[p]}</option>)}
            </select>
            <select className="anv-select" style={{ width: 130 }} value={addRole} onChange={(e) => setAddRole(e.target.value as CircleRole)} aria-label="Role">
              {ROLE_LIST.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <button type="button" className="anv-btn anv-btn-primary" onClick={addMember} disabled={!addPerson} style={{ border: 'none' }}>
              <Icon name="add" size={15} color="#fff" /> Add to family
            </button>
          </div>
        ) : null}

        <p className="admin-note" style={{ marginTop: 10 }}>
          Use “Manage family” on a circle above to switch. The owner role can’t be removed here; ownership
          transfer is a separate, audited action. Every change is recorded in the audit log in production.
        </p>
      </ThemeProvider>
    </main>
  );
}
