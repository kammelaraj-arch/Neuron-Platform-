'use client';

// Cells Health — monitor the live topology: the gateway (Anvaya One Fabric), each country
// fabric SERVICE, each country DB, the Common DB, and each region's audit-chain integrity.

import { useCallback, useEffect, useState } from 'react';
import type { RegionCode } from '@anvaya/contracts';
import { api, apiEnabled, type CellsHealth, type AuditResponse } from '@/lib/api';

const REGIONS: RegionCode[] = ['IN', 'UK', 'US'];

function Dot({ up }: { up: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, color: up ? '#15B371' : '#F0606B' }}>
      <span style={{ width: 9, height: 9, borderRadius: 999, background: up ? '#15B371' : '#F0606B', boxShadow: `0 0 8px ${up ? '#15B371' : '#F0606B'}` }} />
      {up ? 'up' : 'down'}
    </span>
  );
}

export default function CellsHealthPage() {
  const [health, setHealth] = useState<CellsHealth | null>(null);
  const [audit, setAudit] = useState<Record<string, AuditResponse['verification']>>({});
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!apiEnabled()) { setLoading(false); return; }
    setLoading(true); setErr('');
    try {
      const h = await api.ops.cells();
      setHealth(h);
      const checks = await Promise.all(REGIONS.map((r) => api.ops.audit(r).then((a) => [r, a.verification] as const).catch(() => [r, null] as const)));
      setAudit(Object.fromEntries(checks.filter(([, v]) => v).map(([r, v]) => [r, v!])));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not load cell health');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <main>
      <h1 className="admin-h1">Cells Health</h1>
      <p className="admin-lead">Live status of the OneFabric topology — the gateway, each country fabric service, each
        country database, the Common DB, and the integrity of each region’s tamper-evident audit chain.</p>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 16 }}>
        <button type="button" className="admin-btn" onClick={load} style={btn}>Refresh</button>
        {health && <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Process role: <code>{health.role}</code></span>}
      </div>

      {!apiEnabled() ? (
        <div className="admin-card" style={{ padding: 18 }}>Connect the live backend to monitor cells.</div>
      ) : loading ? (
        <div className="admin-card" style={{ padding: 18 }}>Loading…</div>
      ) : err ? (
        <div className="admin-card" style={{ padding: 18, color: '#F0606B' }}>{err}</div>
      ) : health ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
          <div className="admin-card" style={{ padding: 16, borderColor: 'var(--accent)' }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Anvaya One Fabric</h3>
            <p style={{ margin: '4px 0 10px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
              {health.role === 'gateway' ? 'gateway · federation + control plane' : health.role === 'mono' ? 'single process (mono)' : 'main fabric'}
            </p>
            {/* This readout is served BY the main fabric, so reaching it means it's up. */}
            <Dot up={true} />
          </div>
          <div className="admin-card" style={{ padding: 16 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Common DB</h3>
            <p style={{ margin: '4px 0 10px', fontSize: 12.5, color: 'var(--text-secondary)' }}>control plane · identity + routing</p>
            <Dot up={health.common === 'up'} />
          </div>
          {health.cells.map((c) => {
            const v = audit[c.region];
            return (
              <div key={c.region} className="admin-card" style={{ padding: 16 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>One Fabric {c.region}</h3>
                <p style={{ margin: '4px 0 10px', fontSize: 12.5, color: 'var(--text-secondary)' }}>country cell</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13 }}>
                  <Row label="Service"><Dot up={c.service === 'up'} /></Row>
                  <Row label="Database"><Dot up={c.db === 'up'} /></Row>
                  <Row label="Audit chain">
                    {v ? <span style={{ fontWeight: 600, color: v.ok ? '#15B371' : '#F0606B' }}>{v.ok ? `intact (${v.length})` : `BROKEN @${v.brokenAt}`}</span> : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                  </Row>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </main>
  );
}

const btn: React.CSSProperties = { fontSize: 13, fontWeight: 600, padding: '7px 14px', borderRadius: 9, cursor: 'pointer', border: '1px solid var(--accent)', background: 'var(--accent)', color: '#fff' };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span style={{ color: 'var(--text-secondary)' }}>{label}</span>{children}
    </div>
  );
}
