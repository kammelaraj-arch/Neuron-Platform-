'use client';

// Secrets & Keys — API-key lifecycle console, wired to the real @anvaya/domain crypto:
// generateApiKey (plaintext shown ONCE), rotateApiKey, revokeApiKey. No plaintext is
// ever stored — the list holds only prefix + hash + status. The create form captures
// the fields API-key management needs: name, least-privilege scopes, home region, and
// an optional expiry. Demonstration keys in state; production persists in the region
// vault (server authority) and audits every issue/rotate/revoke.

import { useMemo, useState } from 'react';
import { ThemeProvider, DataGrid, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { ApiKey, ApiKeyStatus, ApiKeyScope } from '@anvaya/contracts';
import { ApiKeyScope as Scopes } from '@anvaya/contracts';
import { generateApiKey, rotateApiKey, revokeApiKey, hashSecret } from '@anvaya/domain';
import { Pill, Chips, whenStr, type Tone } from '../../../components/cells';

const T = Date.UTC(2026, 4, 1);
let SEQ = 100;
const nextId = () => `key_${++SEQ}`;
const REGIONS = ['IN', 'UK', 'US'] as const;
const SCOPE_LIST = Object.values(Scopes);
const EXPIRY_OPTIONS: { label: string; days: number }[] = [
  { label: 'No expiry', days: 0 }, { label: '30 days', days: 30 }, { label: '90 days', days: 90 }, { label: '1 year', days: 365 },
];

const SEED: ApiKey[] = [
  { id: 'key_1', name: 'ingest-connector (prod)', prefix: 'anv_live_a1b2c3d4', hashedSecret: hashSecret('seed1', 'anv_live_a1b2c3d4'), scopes: ['command:write', 'query:read'], status: 'active', region: 'IN', createdAt: T, createdBy: 'asha', lastUsedAt: T + 86_400_000 },
  { id: 'key_2', name: 'reporting (read-only)', prefix: 'anv_live_9f8e7d6c', hashedSecret: hashSecret('seed2', 'anv_live_9f8e7d6c'), scopes: ['query:read', 'audit:read'], status: 'active', region: 'UK', createdAt: T - 86_400_000, createdBy: 'ravi', lastUsedAt: T },
  { id: 'key_3', name: 'legacy-import', prefix: 'anv_live_0011aabb', hashedSecret: hashSecret('seed3', 'anv_live_0011aabb'), scopes: ['catalog:admin'], status: 'revoked', region: 'IN', createdAt: T - 8 * 86_400_000, createdBy: 'admin' },
];

const STATUS_TONE: Record<ApiKeyStatus, Tone> = { active: 'green', rotating: 'amber', revoked: 'red', expired: 'grey' };

const columns: GridDataSource<ApiKey>['columns'] = [
  { key: 'name', header: 'Name' },
  { key: 'prefix', header: 'Prefix' },
  { key: 'scopes', header: 'Scopes', value: (r) => r.scopes.join(', ') },
  { key: 'status', header: 'Status' },
  { key: 'region', header: 'Region' },
  { key: 'expiresAt', header: 'Expires', value: (r) => r.expiresAt ?? 0 },
  { key: 'lastUsedAt', header: 'Last used', value: (r) => r.lastUsedAt ?? 0 },
];

export default function SecretsPage() {
  const [keys, setKeys] = useState<ApiKey[]>(SEED);
  const [reveal, setReveal] = useState<{ name: string; plaintext: string } | null>(null);
  const [showForm, setShowForm] = useState(false);
  // Create-form fields
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<ApiKeyScope[]>(['query:read']);
  const [region, setRegion] = useState<(typeof REGIONS)[number]>('IN');
  const [expiryDays, setExpiryDays] = useState(0);

  const toggleScope = (s: ApiKeyScope) =>
    setScopes((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  const submitCreate = () => {
    if (!name.trim() || scopes.length === 0) return;
    const g = generateApiKey('live');
    const key: ApiKey = {
      id: nextId(), name: name.trim(), prefix: g.prefix, hashedSecret: g.hashedSecret,
      scopes: [...scopes], status: 'active', region, createdAt: Date.now(), createdBy: 'you',
      ...(expiryDays ? { expiresAt: Date.now() + expiryDays * 86_400_000 } : {}),
    };
    setKeys((k) => [key, ...k]);
    setReveal({ name: key.name, plaintext: g.plaintext });
    setShowForm(false);
    setName(''); setScopes(['query:read']); setRegion('IN'); setExpiryDays(0);
  };

  const rotate = (row: ApiKey) => {
    try {
      const { previous, next, generated } = rotateApiKey(row, { newId: nextId() });
      setKeys((k) => [next, ...k.map((x) => (x.id === row.id ? previous : x))]);
      setReveal({ name: `${next.name} (rotated)`, plaintext: generated.plaintext });
    } catch { /* terminal status — ignore */ }
  };
  const revoke = (row: ApiKey) => {
    try { const r = revokeApiKey(row); setKeys((k) => k.map((x) => (x.id === row.id ? r : x))); } catch { /* terminal */ }
  };

  const src: GridDataSource<ApiKey> = useMemo(() => ({ columns, rows: keys }), [keys]);

  return (
    <main>
      <h1 className="admin-h1">Secrets &amp; keys</h1>
      <p className="admin-lead">
        API keys for machine principals. The secret is shown <strong>once</strong> at issuance and never
        stored — only a non-reversible hash plus a short prefix are kept. Keys are least-privilege
        (explicit scopes), region-bound, optionally expiring, and every issue / rotate / revoke is audited.
      </p>

      <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
        <button type="button" className="anv-btn anv-btn-primary" onClick={() => setShowForm((s) => !s)} style={{ border: 'none' }}>
          <Icon name="add" size={15} color="#fff" /> {showForm ? 'Close' : 'New API key'}
        </button>
      </div>

      <ThemeProvider>
        {showForm ? (
          <div className="anv-card" style={{ padding: 16, marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 620 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: '#1F2A3D' }}>New API key</div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472' }}>
              Name
              <input className="anv-input" placeholder="e.g. ingest-connector (prod)" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div style={{ fontSize: 12.5, color: '#5B6472' }}>
              Scopes (least privilege — pick only what's needed)
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                {SCOPE_LIST.map((s) => {
                  const on = scopes.includes(s);
                  return (
                    <button key={s} type="button" onClick={() => toggleScope(s)}
                      style={{ fontSize: 12, fontWeight: 600, borderRadius: 8, padding: '5px 11px', cursor: 'pointer',
                        border: `1px solid ${on ? '#0A84FF' : '#D4D9E0'}`, background: on ? 'rgba(10,132,255,0.12)' : '#fff', color: on ? '#0A6CE0' : '#5B6472' }}>
                      {on ? '✓ ' : ''}{s}
                    </button>
                  );
                })}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472' }}>
                Home region
                <select className="anv-select" style={{ width: 140 }} value={region} onChange={(e) => setRegion(e.target.value as (typeof REGIONS)[number])}>
                  {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5B6472' }}>
                Expiry
                <select className="anv-select" style={{ width: 160 }} value={expiryDays} onChange={(e) => setExpiryDays(Number(e.target.value))}>
                  {EXPIRY_OPTIONS.map((o) => <option key={o.days} value={o.days}>{o.label}</option>)}
                </select>
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="anv-btn anv-btn-primary" onClick={submitCreate} disabled={!name.trim() || scopes.length === 0} style={{ border: 'none' }}>Generate key</button>
              <button type="button" className="anv-btn" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </div>
        ) : null}

        {reveal ? (
          <div style={{ marginBottom: 14, padding: '12px 14px', borderRadius: 12, background: 'rgba(154,103,0,0.14)', border: '1px solid rgba(154,103,0,0.4)', color: '#7a5200' }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>⚠ Copy “{reveal.name}” now — it won’t be shown again</div>
            <code style={{ display: 'block', wordBreak: 'break-all', fontSize: 13, background: '#fff', padding: '8px 10px', borderRadius: 8, color: '#1C2433' }}>{reveal.plaintext}</code>
            <button type="button" onClick={() => setReveal(null)} style={{ marginTop: 8, background: 'transparent', border: 'none', color: '#7a5200', fontWeight: 600, cursor: 'pointer', fontSize: 12.5 }}>Dismiss</button>
          </div>
        ) : null}

        <DataGrid
          source={src}
          title="API keys"
          theme="graphite"
          pageSize={8}
          rowKey={(r) => r.id}
          searchPlaceholder="Search keys…"
          cellRenderers={{
            prefix: (r) => <code style={{ fontSize: 12.5 }}>{r.prefix}</code>,
            scopes: (r) => <Chips items={r.scopes} tone="blue" />,
            status: (r) => <Pill label={r.status} tone={STATUS_TONE[r.status]} />,
            expiresAt: (r) => (r.expiresAt ? whenStr(r.expiresAt) : 'Never'),
            lastUsedAt: (r) => (r.lastUsedAt ? whenStr(r.lastUsedAt) : '—'),
          }}
          rowActions={[
            { label: 'Rotate', icon: 'edit', onClick: rotate },
            { label: 'Revoke', icon: 'block', onClick: revoke },
          ]}
        />
      </ThemeProvider>
    </main>
  );
}
