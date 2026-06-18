'use client';

// Tenants & Families — a Circle is the top aggregate (family for MVP); people belong via
// Membership (role + scope). Each circle is pinned to a home region (data residency).
// Members, roles and management rights are resolved with the real @anvaya/domain helpers.
// Demonstration circles/memberships; production reads them from the server.

import { useMemo, useState } from 'react';
import { ThemeProvider, DataGrid } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { Circle, Membership, CircleRole } from '@anvaya/contracts';
import { membersOf, topRole, canManageCircle } from '@anvaya/domain';
import { Pill, Chips, whenStr, type Tone } from '../../../components/cells';

const T = Date.UTC(2025, 0, 1);
const PEOPLE: Record<string, string> = {
  p_asha: 'Asha Mehta', p_ravi: 'Ravi Mehta', p_meera: 'Meera Mehta',
  p_sunil: 'Sunil Rao', p_leela: 'Leela Rao', p_tom: 'Tom Carter', p_nina: 'Nina Patel',
};

const CIRCLES: Circle[] = [
  { circleId: 'c_mehta', circleType: 'family', region: 'IN' },
  { circleId: 'c_rao', circleType: 'family', region: 'IN' },
  { circleId: 'c_carter', circleType: 'family', region: 'UK' },
];

const MEMBERSHIPS: Membership[] = [
  { personId: 'p_asha', circleId: 'c_mehta', role: 'owner', scope: ['*'], since: T },
  { personId: 'p_ravi', circleId: 'c_mehta', role: 'admin', scope: ['*'], since: T },
  { personId: 'p_meera', circleId: 'c_mehta', role: 'member', scope: ['identity', 'documents'], since: T + 86_400_000 },
  { personId: 'p_sunil', circleId: 'c_rao', role: 'owner', scope: ['*'], since: T },
  { personId: 'p_leela', circleId: 'c_rao', role: 'guardian', scope: ['identity'], since: T },
  { personId: 'p_asha', circleId: 'c_rao', role: 'viewer', scope: ['identity'], since: T + 5 * 86_400_000 },
  { personId: 'p_tom', circleId: 'c_carter', role: 'owner', scope: ['*'], since: T },
  { personId: 'p_nina', circleId: 'c_carter', role: 'member', scope: ['documents'], since: T },
];

const ROLE_TONE: Record<CircleRole, Tone> = { owner: 'green', admin: 'blue', guardian: 'amber', member: 'grey', viewer: 'grey' };

const circleColumns: GridDataSource<Circle>['columns'] = [
  { key: 'circleId', header: 'Circle' },
  { key: 'circleType', header: 'Type' },
  { key: 'region', header: 'Region' },
  { key: 'members', header: 'Members', value: (c) => membersOf(MEMBERSHIPS, c.circleId).length, align: 'right' },
  { key: 'topRole', header: 'Owner role', value: (c) => topRole(MEMBERSHIPS, c.circleId) ?? '' },
];

interface MemberRow { personId: string; name: string; role: CircleRole; scope: string[]; since: number }
const memberColumns: GridDataSource<MemberRow>['columns'] = [
  { key: 'name', header: 'Member' },
  { key: 'role', header: 'Role' },
  { key: 'scope', header: 'Scope', value: (m) => m.scope.join(', '), sortable: false },
  { key: 'since', header: 'Member since', value: (m) => m.since },
];

export default function FamiliesPage() {
  const [circleId, setCircleId] = useState('c_mehta');
  const circleSrc: GridDataSource<Circle> = useMemo(() => ({ columns: circleColumns, rows: CIRCLES }), []);
  const memberRows: MemberRow[] = useMemo(
    () => membersOf(MEMBERSHIPS, circleId).map((m) => ({ personId: m.personId, name: PEOPLE[m.personId] ?? m.personId, role: m.role, scope: m.scope, since: m.since })),
    [circleId],
  );
  const memberSrc: GridDataSource<MemberRow> = useMemo(() => ({ columns: memberColumns, rows: memberRows }), [memberRows]);
  const ashaManages = canManageCircle(MEMBERSHIPS, circleId, 'p_asha');

  return (
    <main>
      <h1 className="admin-h1">Tenants &amp; families</h1>
      <p className="admin-lead">
        A <strong>Circle</strong> is the top aggregate (a family, for now); people join via a
        Membership (role + data scope). Each circle is pinned to a <strong>home region</strong> —
        personal data and keys never leave it. Members and management rights below are resolved with
        the real domain helpers.
      </p>

      <ThemeProvider>
        <DataGrid
          source={circleSrc}
          title="Circles"
          theme="graphite"
          pageSize={8}
          rowKey={(c) => c.circleId}
          searchable={false}
          allowViewToggle={false}
          cellRenderers={{
            circleId: (c) => <code style={{ fontSize: 12.5 }}>{c.circleId}</code>,
            circleType: (c) => <Pill label={c.circleType} tone="blue" />,
            region: (c) => <Pill label={c.region} tone="grey" />,
            topRole: (c) => { const r = topRole(MEMBERSHIPS, c.circleId); return r ? <Pill label={r} tone={ROLE_TONE[r]} /> : <span>—</span>; },
          }}
          rowActions={[{ label: 'View members', icon: 'view_list', onClick: (c) => setCircleId(c.circleId) }]}
        />

        <h2 className="admin-section-title">
          Members of <code>{circleId}</code>{ashaManages ? '' : ''}
        </h2>
        <p className="admin-note" style={{ marginTop: -6 }}>Use “View members” on a circle above to switch. Owners/admins may manage membership.</p>
        <DataGrid
          source={memberSrc}
          title="Members"
          theme="graphite"
          pageSize={8}
          rowKey={(m) => m.personId}
          searchPlaceholder="Search members…"
          allowViewToggle={false}
          cellRenderers={{
            role: (m) => <Pill label={m.role} tone={ROLE_TONE[m.role]} />,
            scope: (m) => <Chips items={m.scope} tone="grey" />,
            since: (m) => whenStr(m.since),
          }}
        />
      </ThemeProvider>
    </main>
  );
}
