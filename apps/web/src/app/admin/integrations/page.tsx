'use client';

// Platform Admin → Integrations & Keys. Enter the integration API keys and OAuth secrets here
// (address lookup, contacts import). Values are stored ENCRYPTED on the server (Common DB,
// envelope encryption) and read by the fabrics at request time — NOT environment variables.
// Secret values are never returned to the browser: each row shows only whether it is set and
// its source; entering a new value replaces it. Platform-admin only (the API enforces it).

import { useCallback, useEffect, useState } from 'react';
import { api, apiEnabled, ApiError, type IntegrationSetting } from '@/lib/api';

export default function IntegrationsPage() {
  const [items, setItems] = useState<IntegrationSetting[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingKey, setSavingKey] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    if (!apiEnabled()) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      setItems(await api.admin.settings());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load settings.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async (key: string) => {
    const value = (drafts[key] ?? '').trim();
    setSavingKey(key); setMsg('');
    try {
      await api.admin.setSetting(key, value);
      setDrafts((d) => ({ ...d, [key]: '' }));
      setMsg(value ? `${key} saved.` : `${key} cleared.`);
      await load();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : 'Could not save.');
    } finally { setSavingKey(''); }
  };

  const groups = Array.from(new Set(items.map((i) => i.group)));
  const badge = (it: IntegrationSetting) => {
    const map: Record<string, { t: string; c: string }> = {
      admin: { t: 'Configured (admin)', c: '#067647' },
      env: { t: 'Configured (env fallback)', c: '#9A6700' },
      none: { t: 'Not set', c: '#B42318' },
    };
    const b = map[it.source];
    return <span style={{ fontSize: 12, fontWeight: 600, color: b.c }}>{b.t}</span>;
  };

  return (
    <main>
      <h1 className="admin-h1">Integrations &amp; Keys</h1>
      <p className="admin-lead">
        API keys and OAuth secrets for the platform integrations. Stored <strong>encrypted on the
        server</strong> and read by the fabrics at request time — not environment variables.
        Values are write-only: a saved secret is never shown again; enter a new value to replace it.
      </p>

      {!apiEnabled() ? (
        <div className="admin-card" style={{ padding: 18 }}>Connect the live API to manage integration settings.</div>
      ) : loading ? (
        <div className="admin-card" style={{ padding: 18 }}>Loading…</div>
      ) : error ? (
        <div className="admin-card" style={{ padding: 18, color: '#B42318' }}>{error}</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {groups.map((g) => (
            <section key={g} className="admin-card" style={{ padding: 18 }}>
              <h2 style={{ margin: '0 0 12px', fontSize: 15 }}>{g}</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {items.filter((i) => i.group === g).map((it) => (
                  <div key={it.key} style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 280px', minWidth: 240 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>{it.label}</div>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 2 }}>
                        <code style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{it.key}</code>
                        {badge(it)}
                      </div>
                    </div>
                    <input
                      type={it.secret ? 'password' : 'text'}
                      className="admin-input"
                      autoComplete="off"
                      placeholder={it.set ? '•••••••• (enter a new value to replace)' : 'Enter value'}
                      value={drafts[it.key] ?? ''}
                      onChange={(e) => setDrafts((d) => ({ ...d, [it.key]: e.target.value }))}
                      style={{ flex: '1 1 260px', minWidth: 220, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--glass-border)', background: '#fff', color: '#1f2937' }}
                    />
                    <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} disabled={savingKey === it.key} onClick={() => save(it.key)}>
                      {savingKey === it.key ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))}
          {msg && <div style={{ fontSize: 13, color: msg.includes('saved') || msg.includes('cleared') ? '#067647' : '#B42318' }}>{msg}</div>}

          <section className="admin-card" style={{ padding: 18 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 15 }}>How to obtain these</h2>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7, color: 'var(--text-secondary)' }}>
              <li><strong>Ideal Postcodes key</strong> (UK house-level): ideal-postcodes.co.uk → API key. Without it, UK uses keyless postcodes.io (area-level).</li>
              <li><strong>Google Maps API key</strong> (India / US address): Google Cloud → enable Geocoding API → create an API key.</li>
              <li><strong>Google OAuth</strong> (Gmail contacts): Google Cloud → enable People API → OAuth client (Web). Redirect URI: <code>{`<API URL>/connect/google/callback`}</code>.</li>
              <li><strong>Microsoft OAuth</strong> (Outlook contacts): Microsoft Entra → App registration → API permission Contacts.Read. Redirect URI: <code>{`<API URL>/connect/microsoft/callback`}</code>.</li>
              <li><strong>OAuth redirect base</strong> = your API URL (e.g. https://api.anvaya.one); <strong>App base</strong> = your web URL (e.g. https://anvaya.one).</li>
            </ul>
          </section>
        </div>
      )}
    </main>
  );
}
