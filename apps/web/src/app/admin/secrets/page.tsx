'use client';

// Secrets & Keys — API-key lifecycle console, wired to the real @anvaya/domain crypto:
// generateApiKey (plaintext shown ONCE), rotateApiKey, revokeApiKey. No plaintext is
// ever stored — the list holds only prefixes + hashes + status. Demonstration keys held
// in component state; production persists in the region-local vault (server authority).

import { useMemo, useState } from 'react';
import { ThemeProvider, DataGrid, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { ApiKey, ApiKeyStatus } from '@anvaya/contracts';
import { generateApiKey, rotateApiKey, revokeApiKey, hashSecret } from '@anvaya/domain';
import { Pill, Chips, whenStr, type Tone } from '../../../components/cells';

const T = Date.UTC(2026, 4, 1);
let SEQ = 100;
const nextId = () => `key_${++SEQ}`;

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
  { key: 'lastUsedAt', header: 'Last used', value: (r) => r.lastUsedAt ?? 0 },
];

export default function SecretsPage() {
  const [keys, setKeys] = useState<ApiKey[]>(SEED);
  const [reveal, setReveal] = useState<{ name: string; plaintext: string } | null>(null);

  const createKey = () => {
    const g = generateApiKey('live');
    const key: ApiKey = { id: nextId(), name: `new-key ${SEQ}`, prefix: g.prefix, hashedSecret: g.hashedSecret, scopes: ['query:read'], status: 'active', region: 'IN', createdAt: Date.now(), createdBy: 'you' };
    setKeys((k) => [key, ...k]);
    setReveal({ name: key.name, plaintext: g.plaintext });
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
        (explicit scopes), region-bound, and every issue / rotate / revoke is audited.
      </p>

      <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
        <button type="button" className="anv-btn anv-btn-primary" onClick={createKey} style={{ border: 'none' }}>
          <Icon name="add" size={15} color="#fff" /> Create key
        </button>
      </div>

      {reveal ? (
        <div style={{ marginBottom: 14, padding: '12px 14px', borderRadius: 12, background: 'rgba(154,103,0,0.14)', border: '1px solid rgba(154,103,0,0.4)', color: '#7a5200' }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>⚠ Copy “{reveal.name}” now — it won’t be shown again</div>
          <code style={{ display: 'block', wordBreak: 'break-all', fontSize: 13, background: '#fff', padding: '8px 10px', borderRadius: 8, color: '#1C2433' }}>{reveal.plaintext}</code>
          <button type="button" onClick={() => setReveal(null)} style={{ marginTop: 8, background: 'transparent', border: 'none', color: '#7a5200', fontWeight: 600, cursor: 'pointer', fontSize: 12.5 }}>Dismiss</button>
        </div>
      ) : null}

      <ThemeProvider>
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
