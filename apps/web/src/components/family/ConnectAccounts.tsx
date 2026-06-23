'use client';

// Real "connect your accounts" surface for the signed-in app. Lists the OAuth providers from the
// API with their live configured/connected state, starts the real authorization-code flow
// (top-level redirect to Google/Microsoft), and — once connected — offers contact import and the
// mail inbox. No simulation: an unconfigured provider shows an honest "ask admin for keys" state.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, ApiError, type ConnectProvider } from '@/lib/api';

const LABEL: Record<string, string> = { google: 'Google (Gmail)', microsoft: 'Microsoft (Outlook)' };

export function ConnectAccounts() {
  const [providers, setProviders] = useState<ConnectProvider[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    if (!apiEnabled()) { setProviders([]); return; }
    api.connect.providers().then(setProviders).catch(() => setProviders([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  // Returning from the OAuth consent redirect (…?connect=ok:provider | error).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const m = /[?&]connect=(ok:(?:google|microsoft)|error)/.exec(window.location.search);
    if (!m) return;
    window.history.replaceState({}, '', window.location.pathname);
    setMsg(m[1] === 'error' ? 'Connection failed — please try again.' : 'Account connected ✓');
    load();
  }, [load]);

  const connect = async (id: string) => {
    setBusy(id); setMsg('');
    try { const { url } = await api.connect.start(id); window.location.href = url; }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not start sign-in.'); setBusy(null); }
  };
  const importContacts = async (id: string) => {
    setBusy(id); setMsg('');
    try { const r = await api.connect.importContacts(id); setMsg(`Imported ${r.count} contact${r.count === 1 ? '' : 's'} — see your profile.`); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Import failed.'); }
    finally { setBusy(null); }
  };

  if (!apiEnabled()) return <div className="dash-empty">Sign in to connect your accounts.</div>;
  if (providers === null) return <div className="dash-empty">Loading…</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {msg && <div style={{ fontSize: 13, fontWeight: 600, color: msg.includes('failed') || msg.includes('Could not') || msg.includes('Import failed') ? '#B42318' : '#067647' }}>{msg}</div>}
      {providers.map((p) => (
        <div key={p.id} className="anv-card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ width: 38, height: 38, borderRadius: 10, background: '#EEF4FF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon name="fact_check" size={19} color="#0A6CE0" />
          </span>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontWeight: 700, color: '#101828' }}>{LABEL[p.id] ?? p.label}</div>
            <div style={{ fontSize: 12.5, color: '#667085' }}>
              {!p.configured
                ? 'Not set up yet — an admin must add the OAuth keys in Configuration management.'
                : p.connected
                  ? 'Connected — your contacts and recent mail are available.'
                  : 'Read your contacts and recent mail (read-only). You stay in control and can disconnect anytime.'}
            </div>
          </div>
          {p.connected ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <Link href="/app/inbox" className="anv-btn" style={{ textDecoration: 'none' }}><Icon name="mail" size={15} /> View inbox</Link>
              <button type="button" className="anv-btn" disabled={busy !== null} onClick={() => importContacts(p.id)}>{busy === p.id ? 'Importing…' : 'Import contacts'}</button>
            </div>
          ) : (
            <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} disabled={!p.configured || busy !== null} onClick={() => connect(p.id)}>
              {busy === p.id ? 'Starting…' : `Connect ${LABEL[p.id]?.split(' ')[0] ?? ''}`}
            </button>
          )}
        </div>
      ))}
      {providers.length === 0 && <div className="dash-empty">No providers available.</div>}
    </div>
  );
}
