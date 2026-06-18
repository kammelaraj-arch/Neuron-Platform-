'use client';

// Data Sources — every system OneFabric connects to is a catalogued DataSource (incl.
// Anvaya's own internal store). Region-pinned (residency). The #entities count comes from
// the real catalog snapshot via the domain summariseSource selector. Demo state.

import { useMemo, useState } from 'react';
import { ThemeProvider, DataGrid, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { DataSource, DataSourceKind, RegionCode } from '@anvaya/contracts';
import { summariseSource } from '@anvaya/domain';
import { Pill, whenStr, type Tone } from '../../../../components/cells';
import { SEED_SOURCES, DEMO_SNAPSHOT, DEMO_ORG } from '../fabric-demo';

const KINDS: DataSourceKind[] = ['internal', 'database', 'api', 'file', 'iot', 'mailbox', 'drive'];
const REGIONS: RegionCode[] = ['IN', 'UK', 'US'];
const KIND_TONE: Record<DataSourceKind, Tone> = { internal: 'green', database: 'blue', api: 'blue', file: 'grey', iot: 'amber', mailbox: 'amber', drive: 'amber' };
let SEQ = 100;

export default function SourcesPage() {
  const [sources, setSources] = useState<DataSource[]>(SEED_SOURCES);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<DataSourceKind>('drive');
  const [region, setRegion] = useState<RegionCode>('IN');
  const [location, setLocation] = useState('');

  const addSource = () => {
    if (!name.trim()) return;
    const id = `ds_${++SEQ}`;
    const s: DataSource = {
      id, name: name.trim().toLowerCase().replace(/\s+/g, '_'), displayName: name.trim(), kind, organisationId: DEMO_ORG,
      homeRegion: region, isActive: true, status: 'active', createdAt: Date.now(), updatedAt: Date.now(),
      ...(location.trim() ? { sourceLocation: location.trim() } : {}),
    };
    setSources((ss) => [s, ...ss]);
    setShowForm(false); setName(''); setKind('drive'); setRegion('IN'); setLocation('');
  };

  const columns: GridDataSource<DataSource>['columns'] = [
    { key: 'displayName', header: 'Data source' },
    { key: 'kind', header: 'Kind' },
    { key: 'homeRegion', header: 'Region' },
    { key: 'sourceLocation', header: 'Location', value: (s) => s.sourceLocation ?? '', sortable: false },
    { key: 'entities', header: 'Entities', value: (s) => summariseSource(DEMO_SNAPSHOT, s.id).entities, align: 'right' },
    { key: 'status', header: 'Status' },
  ];
  const src: GridDataSource<DataSource> = useMemo(() => ({ columns, rows: sources }), [sources]);

  return (
    <main>
      <h1 className="admin-h1">Data Sources</h1>
      <p className="admin-lead">
        Every system OneFabric connects to is a catalogued <strong>data source</strong> — a family’s
        OneDrive, a Gmail mailbox, a bank API, and Anvaya’s own internal store, all described the same
        way so governance applies uniformly. Each source is pinned to a home region (residency).
      </p>

      <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
        <button type="button" className="anv-btn anv-btn-primary" onClick={() => setShowForm((s) => !s)} style={{ border: 'none' }}>
          <Icon name="add" size={15} color="#fff" /> {showForm ? 'Close' : 'Add data source'}
        </button>
      </div>

      <ThemeProvider>
        {showForm ? (
          <div className="anv-card" style={{ padding: 16, marginBottom: 14, display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap', maxWidth: 720 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472', minWidth: 180 }}>
              Name
              <input className="anv-input" placeholder="e.g. Ravi's Dropbox" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472' }}>
              Kind
              <select className="anv-select" style={{ width: 130 }} value={kind} onChange={(e) => setKind(e.target.value as DataSourceKind)}>
                {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472' }}>
              Region
              <select className="anv-select" style={{ width: 90 }} value={region} onChange={(e) => setRegion(e.target.value as RegionCode)}>
                {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472', minWidth: 180 }}>
              Location (optional)
              <input className="anv-input" placeholder="host / URL" value={location} onChange={(e) => setLocation(e.target.value)} />
            </label>
            <button type="button" className="anv-btn anv-btn-primary" onClick={addSource} disabled={!name.trim()} style={{ border: 'none' }}>Add</button>
          </div>
        ) : null}

        <DataGrid
          source={src}
          title="Data sources"
          theme="graphite"
          pageSize={10}
          rowKey={(s) => s.id}
          searchPlaceholder="Search sources…"
          cellRenderers={{
            kind: (s) => <Pill label={s.kind} tone={KIND_TONE[s.kind]} />,
            homeRegion: (s) => <Pill label={s.homeRegion} tone="grey" />,
            sourceLocation: (s) => (s.sourceLocation ? <code style={{ fontSize: 12 }}>{s.sourceLocation}</code> : <span style={{ color: '#98A2B3' }}>—</span>),
            status: (s) => <Pill label={s.status} tone="green" />,
          }}
        />
      </ThemeProvider>
    </main>
  );
}
