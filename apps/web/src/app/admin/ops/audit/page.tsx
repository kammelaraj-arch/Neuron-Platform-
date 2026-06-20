'use client';

// Audit Log — investigate the tamper-evident audit trail per region: who did what, when, to
// which entity, with a live chain-integrity check (recompute + link verification).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeProvider, DataGrid } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { RegionCode } from '@anvaya/contracts';
import { api, apiEnabled, type AuditEntry, type AuditResponse } from '@/lib/api';
import { Pill, type Tone } from '../../../../components/cells';

const REGIONS: RegionCode[] = ['IN', 'UK', 'US'];
const OP_TONE: Record<string, Tone> = { INSERT: 'green', UPDATE: 'blue', DELETE: 'red', LOGIN: 'amber', READ: 'grey', EXECUTE: 'grey' };
const short = (h: string | null) => (h ? `${h.slice(0, 10)}…` : '—');
const when = (t: number) => new Date(t).toISOString().replace('T', ' ').slice(0, 19);

export default function AuditLogPage() {
  const [region, setRegion] = useState<RegionCode>('UK');
  const [data, setData] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    if (!apiEnabled()) { setLoading(false); return; }
    setLoading(true); setErr('');
    try { setData(await api.ops.audit(region)); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not load audit log'); }
    finally { setLoading(false); }
  }, [region]);

  useEffect(() => { void load(); }, [load]);

  const columns: GridDataSource<AuditEntry>['columns'] = [
    { key: 'changedAt', header: 'When', value: (e) => when(e.changedAt) },
    { key: 'operation', header: 'Operation' },
    { key: 'entity', header: 'Entity' },
    { key: 'rowId', header: 'Row' },
    { key: 'changedBy', header: 'Actor' },
    { key: 'entryHash', header: 'Entry hash', value: (e) => short(e.entryHash), sortable: false },
  ];
  const src: GridDataSource<AuditEntry> = useMemo(() => ({ columns, rows: data?.entries ?? [] }), [data]);
  const v = data?.verification;

  const chip = (active: boolean): React.CSSProperties => ({
    fontSize: 12.5, fontWeight: 600, padding: '6px 12px', borderRadius: 9, cursor: 'pointer',
    border: `1px solid ${active ? 'var(--accent)' : 'var(--glass-border)'}`,
    background: active ? 'var(--accent)' : 'var(--glass)', color: active ? '#fff' : 'var(--text-secondary)',
  });

  return (
    <main>
      <h1 className="admin-h1">Audit Log</h1>
      <p className="admin-lead">The tamper-evident, hash-chained audit trail — every state change and login, per region.
        The integrity check recomputes each entry’s hash and verifies it links to its predecessor.</p>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Region</span>
        {REGIONS.map((r) => <button key={r} type="button" style={chip(r === region)} onClick={() => setRegion(r)}>{r}</button>)}
        <button type="button" style={chip(false)} onClick={load}>Refresh</button>
        {v && (
          <span style={{ marginLeft: 'auto', fontWeight: 700, fontSize: 13, color: v.ok ? '#15B371' : '#F0606B' }}>
            {v.ok ? `✓ Chain intact (${v.length} entries)` : `✗ Chain BROKEN at #${v.brokenAt} — ${v.reason}`}
          </span>
        )}
      </div>

      {!apiEnabled() ? (
        <div className="admin-card" style={{ padding: 18 }}>Connect the live backend to view the audit log.</div>
      ) : loading ? (
        <div className="admin-card" style={{ padding: 18 }}>Loading…</div>
      ) : err ? (
        <div className="admin-card" style={{ padding: 18, color: '#F0606B' }}>{err}</div>
      ) : (
        <ThemeProvider>
          <DataGrid
            source={src}
            title={`Audit entries — ${region}`}
            theme="graphite"
            pageSize={20}
            rowKey={(e) => e.id}
            searchPlaceholder="Search actor / entity / row…"
            allowViewToggle={false}
            cellRenderers={{
              operation: (e) => <Pill label={e.operation} tone={OP_TONE[e.operation] ?? 'grey'} />,
              entity: (e) => <code style={{ fontSize: 12.5 }}>{e.entity}</code>,
              rowId: (e) => <code style={{ fontSize: 12 }}>{e.rowId || '—'}</code>,
              entryHash: (e) => <code style={{ fontSize: 11.5, color: 'var(--text-secondary)' }} title={e.entryHash}>{short(e.entryHash)}</code>,
            }}
          />
        </ThemeProvider>
      )}
    </main>
  );
}
