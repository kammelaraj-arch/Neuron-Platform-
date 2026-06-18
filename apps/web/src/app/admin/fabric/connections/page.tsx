'use client';

// My Connections (FAMILY self-service) — the signup→connect journey. After a user signs
// up (account = org + family circle + owner), they connect THEIR accounts here: pick a
// provider → OAuth consent → a refresh token is stored as a SecretRef in the family's
// region vault → we create a per-circle DataSource + Connection → sync ingests into the
// catalog. Wired to the real domain helpers (draftConnection / isSyncable / nextSyncDueAt).
// The OAuth handshake + real sync are simulated here (M2 does them server-side). Demo state.

import { useMemo, useState } from 'react';
import { ThemeProvider, DataGrid, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { Connection, ConnectorProvider, SyncStatus } from '@anvaya/contracts';
import { connectorLabel, isSyncable, draftConnection } from '@anvaya/domain';
import { Pill, whenStr, type Tone } from '../../../../components/cells';
import { SEED_PROVIDERS, SEED_CONNECTIONS, DEMO_CIRCLE } from '../fabric-demo';

const SYNC_TONE: Record<SyncStatus, Tone> = { idle: 'grey', syncing: 'blue', succeeded: 'green', failed: 'red', stalled: 'amber' };
const REGION = 'IN' as const; // the signed-in family's home region
let SEQ = 100;

export default function ConnectionsPage() {
  const [connections, setConnections] = useState<Connection[]>(SEED_CONNECTIONS);
  const [picking, setPicking] = useState(false);

  // Simulated OAuth consent: mint a credential handle in the family's region vault and
  // create the per-circle DataSource + Connection. (M2 runs the real handshake.)
  const connect = (provider: ConnectorProvider) => {
    const n = ++SEQ;
    const dataSourceId = `ds_${provider.key}_${n}`;
    const draft = draftConnection(provider, { id: `cn_${n}`, circleId: DEMO_CIRCLE, dataSourceId, region: REGION, name: `My ${provider.displayName}`, now: Date.now() });
    const connected: Connection = {
      ...draft,
      status: 'active',
      syncMode: 'near_real_time',
      syncIntervalMinutes: 60,
      lastSyncStatus: 'idle',
      ...(provider.authKind !== 'none' ? { credentialsRef: { handle: `secret://${REGION}/${DEMO_CIRCLE}/${provider.key}_token`, region: REGION } } : {}),
    };
    setConnections((cs) => [connected, ...cs]);
    setPicking(false);
  };

  const setStatus = (id: string, lastSyncStatus: SyncStatus, extra: Partial<Connection> = {}) =>
    setConnections((cs) => cs.map((c) => (c.id === id ? { ...c, lastSyncStatus, ...extra } : c)));

  const test = (c: Connection) =>
    isSyncable(c) ? setStatus(c.id, 'succeeded', { lastError: undefined }) : setStatus(c.id, 'failed', { lastError: 'Not connected — authorise the account first' });
  const syncNow = (c: Connection) => {
    if (!isSyncable(c)) { setStatus(c.id, 'failed', { lastError: 'Not connected — authorise the account first' }); return; }
    setStatus(c.id, 'syncing');
    setTimeout(() => setStatus(c.id, 'succeeded', { lastSyncedAt: Date.now(), lastError: undefined }), 700);
  };

  const columns: GridDataSource<Connection>['columns'] = [
    { key: 'displayName', header: 'Connection' },
    { key: 'kind', header: 'Type', value: (c) => connectorLabel(c.kind) },
    { key: 'syncMode', header: 'Sync' },
    { key: 'lastSyncStatus', header: 'Status', value: (c) => c.lastSyncStatus ?? 'idle' },
    { key: 'credentialsRef', header: 'Credential', value: (c) => c.credentialsRef?.handle ?? '', sortable: false },
    { key: 'lastSyncedAt', header: 'Last synced', value: (c) => c.lastSyncedAt ?? 0 },
  ];
  const src: GridDataSource<Connection> = useMemo(() => ({ columns, rows: connections }), [connections]);

  return (
    <main>
      <h1 className="admin-h1">My Connections</h1>
      <p className="admin-lead">
        Connect your accounts so Anvaya can organise your family’s information. Pick a provider, grant
        access, and your files/email become a catalogued data source — your token is stored in your
        region’s vault (we only keep a <strong>reference</strong>), and nothing leaves your region.
      </p>

      <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
        <button type="button" className="anv-btn anv-btn-primary" onClick={() => setPicking((p) => !p)} style={{ border: 'none' }}>
          <Icon name="add" size={15} color="#fff" /> {picking ? 'Close' : 'Connect an account'}
        </button>
      </div>

      <ThemeProvider>
        {picking ? (
          <div className="anv-card" style={{ padding: 16, marginBottom: 14 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: '#1F2A3D', marginBottom: 10 }}>Choose a provider to connect</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {SEED_PROVIDERS.filter((p) => p.regions.includes(REGION)).map((p) => (
                <button key={p.id} type="button" className="anv-btn" onClick={() => connect(p)} style={{ minWidth: 150, justifyContent: 'flex-start' }}>
                  <Icon name={p.kind === 'gmail' || p.kind === 'outlook_mail' ? 'fact_check' : p.kind === 'rest_api' || p.kind === 'sql_database' ? 'security' : 'folder'} size={16} color="#0A6CE0" /> {p.displayName}
                </button>
              ))}
            </div>
            <p style={{ fontSize: 11.5, color: '#5B6472', marginTop: 10 }}>Clicking simulates the OAuth consent (real handshake is server-side in M2) and creates the data source + connection in your region.</p>
          </div>
        ) : null}

        <DataGrid
          source={src}
          title="Connected accounts"
          theme="graphite"
          pageSize={10}
          rowKey={(c) => c.id}
          searchPlaceholder="Search connections…"
          cellRenderers={{
            kind: (c) => <Pill label={connectorLabel(c.kind)} tone="blue" />,
            lastSyncStatus: (c) => <Pill label={c.lastSyncStatus ?? 'idle'} tone={SYNC_TONE[c.lastSyncStatus ?? 'idle']} />,
            credentialsRef: (c) => (c.credentialsRef ? <code style={{ fontSize: 11.5 }} title={c.credentialsRef.handle}>{c.credentialsRef.handle}</code> : <span style={{ color: '#B11F1F', fontSize: 12 }}>not connected</span>),
            lastSyncedAt: (c) => (c.lastSyncedAt ? whenStr(c.lastSyncedAt) : '—'),
          }}
          rowActions={[
            { label: 'Test', icon: 'fact_check', onClick: test },
            { label: 'Sync now', icon: 'edit', onClick: syncNow },
          ]}
        />
        <p className="admin-note" style={{ marginTop: 10 }}>“Sync now” is blocked until an account is authorised (no credential reference). Credentials are shown as a vault handle — never the secret itself.</p>
      </ThemeProvider>
    </main>
  );
}
