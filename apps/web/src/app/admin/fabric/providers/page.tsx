'use client';

// Connector Providers (operator FabricAdmin) — the platform-managed catalogue of
// integration TYPES families can connect (OneDrive, Gmail, REST API, …). Each provider
// carries its OAuth app config; the client secret is a SecretRef handle, never inline.
// Defined once by the operator; families instantiate them as Connections. Demo state.

import { useMemo, useState } from 'react';
import { ThemeProvider, DataGrid, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { ConnectorProvider, ConnectorKind } from '@anvaya/contracts';
import { connectorLabel, defaultAuthForKind, oauthScopesFor } from '@anvaya/domain';
import { Pill, Chips } from '../../../../components/cells';
import { SEED_PROVIDERS } from '../fabric-demo';

const KINDS: ConnectorKind[] = ['onedrive', 'gdrive', 'gmail', 'outlook_mail', 'imap_email', 'rest_api', 'sql_database', 'internal'];
let SEQ = 100;

export default function ProvidersPage() {
  const [providers, setProviders] = useState<ConnectorProvider[]>(SEED_PROVIDERS);
  const [showForm, setShowForm] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [kind, setKind] = useState<ConnectorKind>('onedrive');

  const addProvider = () => {
    const name = displayName.trim();
    if (!name) return;
    const id = `cp_${kind}_${++SEQ}`;
    const authKind = defaultAuthForKind(kind);
    const p: ConnectorProvider = {
      id, key: `${kind}_${SEQ}`, displayName: name, kind, authKind, regions: ['IN', 'UK', 'US'],
      isActive: true, status: 'active', createdAt: Date.now(), updatedAt: Date.now(),
      ...(authKind === 'oauth2' ? { oauth: { clientId: `anv-${kind}-client`, clientSecretRef: { handle: `secret://global/providers/${kind}_client`, region: 'IN' }, scopes: oauthScopesFor(kind), redirectUri: `https://anvaya.one/connect/${kind}/callback` } } : {}),
    };
    setProviders((ps) => [p, ...ps]);
    setShowForm(false); setDisplayName(''); setKind('onedrive');
  };

  const columns: GridDataSource<ConnectorProvider>['columns'] = [
    { key: 'displayName', header: 'Provider' },
    { key: 'kind', header: 'Kind', value: (p) => connectorLabel(p.kind) },
    { key: 'authKind', header: 'Auth' },
    { key: 'scopes', header: 'OAuth scopes', value: (p) => (p.oauth?.scopes.length ?? 0), sortable: false },
    { key: 'regions', header: 'Regions', value: (p) => p.regions.join(', '), sortable: false },
    { key: 'status', header: 'Status' },
  ];
  const src: GridDataSource<ConnectorProvider> = useMemo(() => ({ columns, rows: providers }), [providers]);

  return (
    <main>
      <h1 className="admin-h1">Connector Providers</h1>
      <p className="admin-lead">
        The platform catalogue of integration <strong>types</strong> a family can connect — defined
        once by the operator. Each provider carries its OAuth app config; the client secret is held
        by <strong>reference</strong> (a vault handle), never inline. Families turn these into live
        Connections on the “My Connections” screen.
      </p>

      <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
        <button type="button" className="anv-btn anv-btn-primary" onClick={() => setShowForm((s) => !s)} style={{ border: 'none' }}>
          <Icon name="add" size={15} color="#fff" /> {showForm ? 'Close' : 'Add provider'}
        </button>
      </div>

      <ThemeProvider>
        {showForm ? (
          <div className="anv-card" style={{ padding: 16, marginBottom: 14, display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap', maxWidth: 620 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472', flex: 1, minWidth: 200 }}>
              Display name
              <input className="anv-input" placeholder="e.g. Dropbox" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472' }}>
              Kind
              <select className="anv-select" style={{ width: 170 }} value={kind} onChange={(e) => setKind(e.target.value as ConnectorKind)}>
                {KINDS.map((k) => <option key={k} value={k}>{connectorLabel(k)}</option>)}
              </select>
            </label>
            <span style={{ fontSize: 12, color: '#5B6472' }}>Auth: <strong>{defaultAuthForKind(kind)}</strong></span>
            <button type="button" className="anv-btn anv-btn-primary" onClick={addProvider} disabled={!displayName.trim()} style={{ border: 'none' }}>Add</button>
          </div>
        ) : null}

        <DataGrid
          source={src}
          title="Providers"
          theme="graphite"
          pageSize={10}
          rowKey={(p) => p.id}
          searchPlaceholder="Search providers…"
          cellRenderers={{
            kind: (p) => <Pill label={connectorLabel(p.kind)} tone="blue" />,
            authKind: (p) => <Pill label={p.authKind} tone={p.authKind === 'oauth2' ? 'green' : p.authKind === 'none' ? 'grey' : 'amber'} />,
            scopes: (p) => (p.oauth?.scopes.length ? <Chips items={[`${p.oauth.scopes.length} scope${p.oauth.scopes.length > 1 ? 's' : ''}`]} tone="grey" /> : <span style={{ color: '#98A2B3' }}>—</span>),
            regions: (p) => <Chips items={p.regions} tone="grey" />,
            status: (p) => <Pill label={p.status} tone="green" />,
          }}
        />
        <p className="admin-note" style={{ marginTop: 10 }}>The OAuth handshake itself runs server-side (M2); the operator only registers the app credentials here, by reference.</p>
      </ThemeProvider>
    </main>
  );
}
