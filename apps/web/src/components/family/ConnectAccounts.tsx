'use client';

// Real "connect your accounts" surface for the signed-in app. Lists the OAuth providers from the
// API with their live configured/connected state, starts the real authorization-code flow
// (top-level redirect to Google/Microsoft), and — once connected — offers contact import and the
// mail inbox. No simulation: an unconfigured provider shows an honest "ask admin for keys" state.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, ApiError, type ConnectProvider, type ConnectedAccount } from '@/lib/api';

const LABEL: Record<string, string> = { google: 'Google (Gmail)', microsoft: 'Microsoft (Outlook)' };
const STATUS_STYLE: Record<string, { dot: string; bg: string; fg: string; label: string }> = {
  connected: { dot: '#1B7A3D', bg: '#E6F6EC', fg: '#166534', label: 'Sending enabled' },
  read_only: { dot: '#D9A400', bg: '#FEF6E7', fg: '#9A6700', label: 'Read-only' },
  expired: { dot: '#D92D20', bg: '#FEECEC', fg: '#B42318', label: 'Sign-in expired' },
  error: { dot: '#D92D20', bg: '#FEECEC', fg: '#B42318', label: 'Needs attention' },
};

export function ConnectAccounts() {
  const [providers, setProviders] = useState<ConnectProvider[] | null>(null);
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [imapOpen, setImapOpen] = useState(false);
  const [imap, setImap] = useState({ email: '', password: '' });

  const [health, setHealth] = useState<Record<string, { status: string; canSend: boolean; note: string }>>({});
  const [needReconnect, setNeedReconnect] = useState(0);

  const load = useCallback(() => {
    if (!apiEnabled()) { setProviders([]); return; }
    api.connect.providers().then(setProviders).catch(() => setProviders([]));
    api.connect.accounts().then(setAccounts).catch(() => setAccounts([]));
    api.connect.accountsHealth().then((h) => {
      setHealth(Object.fromEntries(h.accounts.map((a) => [a.id, { status: a.status, canSend: a.canSend, note: a.note }])));
      setNeedReconnect(h.needReconnect);
    }).catch(() => { /* status optional */ });
  }, []);
  useEffect(() => { load(); }, [load]);

  // Returning from the OAuth consent redirect (…?connect=ok:provider | error).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const m = /[?&]connect=([^&]+)/.exec(window.location.search);
    if (!m) return;
    window.history.replaceState({}, '', window.location.pathname);
    const v = decodeURIComponent(m[1]);
    setMsg(v.startsWith('error') ? `Connection failed — ${v}` : 'Account connected ✓');
    load();
  }, [load]);

  const connect = async (id: string) => {
    setBusy(id); setMsg('');
    try { const { url } = await api.connect.start(id); window.location.href = url; }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not start sign-in.'); setBusy(null); }
  };
  const disconnect = async (id: string, label: string) => {
    if (typeof window !== 'undefined' && !window.confirm(`Disconnect ${label}? Anvaya will stop reading this mailbox. You can reconnect later.`)) return;
    setBusy(id); setMsg('');
    try { await api.connect.disconnect(id); setMsg('Account disconnected.'); load(); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not disconnect.'); }
    finally { setBusy(null); }
  };
  const importContacts = async (id: string) => {
    setBusy(id); setMsg('');
    try {
      const r = await api.connect.importContacts(id);
      const tail = r.remaining > 0 ? ` (${r.remaining} more — run import again)` : '';
      setMsg(`Imported into Contacts: ${r.added} new, ${r.linked} already known${tail}. Open Contacts → People to see them.`);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Import failed.'); }
    finally { setBusy(null); }
  };
  const addImap = async () => {
    if (!imap.email.trim() || !imap.password) { setMsg('Enter the email and app password.'); return; }
    setBusy('imap'); setMsg('');
    try {
      const r = await api.connect.addImap({ email: imap.email.trim(), password: imap.password });
      setMsg(`Connected ${r.account} ✓`); setImap({ email: '', password: '' }); setImapOpen(false); load();
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not connect — check the email and app password.'); }
    finally { setBusy(null); }
  };
  const imapAccts = accounts.filter((a) => a.provider === 'imap');

  if (!apiEnabled()) return <div className="dash-empty">Sign in to connect your accounts.</div>;
  if (providers === null) return <div className="dash-empty">Loading…</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {msg && <div style={{ fontSize: 13, fontWeight: 600, color: msg.includes('failed') || msg.includes('Could not') || msg.includes('Import failed') ? '#B42318' : '#067647' }}>{msg}</div>}
      {needReconnect > 0 && (
        <div style={{ fontSize: 12.5, color: '#9A6700', background: '#FEF6E7', border: '1px solid #F5D98B', borderRadius: 10, padding: '10px 12px' }}>
          ⚠ {needReconnect} account{needReconnect === 1 ? '' : 's'} need{needReconnect === 1 ? 's' : ''} reconnecting to enable sending (reply / forward / compose). Use the <b>Reconnect</b> button on each below.
        </div>
      )}
      {providers.map((p) => {
        const mine = accounts.filter((a) => a.provider === p.id);
        return (
          <div key={p.id} className="anv-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ width: 38, height: 38, borderRadius: 10, background: '#EEF4FF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name="fact_check" size={19} color="#0A6CE0" />
              </span>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontWeight: 700, color: '#101828' }}>{LABEL[p.id] ?? p.label}</div>
                <div style={{ fontSize: 12.5, color: '#667085' }}>
                  {!p.configured
                    ? 'Not set up yet — an admin must add the OAuth keys in Configuration management.'
                    : mine.length
                      ? `${mine.length} account${mine.length === 1 ? '' : 's'} connected — add more (one per account), or reconnect to enable sending.`
                      : 'Read and send mail and import contacts. You stay in control and can disconnect anytime.'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {mine.length > 0 && <Link href="/app/inbox" className="anv-btn" style={{ textDecoration: 'none' }}><Icon name="mail" size={15} /> Inbox</Link>}
                {mine.length > 0 && <button type="button" className="anv-btn" disabled={busy !== null} onClick={() => importContacts(p.id)} title="Sync contacts into your address book (deduped)">{busy === p.id ? 'Syncing…' : 'Sync contacts'}</button>}
                <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} disabled={!p.configured || busy !== null} onClick={() => connect(p.id)}>
                  {busy === p.id ? 'Starting…' : mine.length ? 'Add account' : `Connect ${LABEL[p.id]?.split(' ')[0] ?? ''}`}
                </button>
              </div>
            </div>
            {mine.length > 0 && (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {mine.map((a) => {
                  const h = health[a.id];
                  const st = STATUS_STYLE[h?.status ?? 'connected'] ?? STATUS_STYLE.connected!;
                  return (
                    <div key={a.id} style={{ padding: '8px 0', borderTop: '1px solid var(--fam-line,#EEF0F4)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#344054' }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: st.dot }} />
                        <span style={{ fontWeight: 600 }}>{a.account ?? 'Connected account'}</span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: st.fg, background: st.bg, borderRadius: 999, padding: '2px 9px' }}>{st.label}</span>
                        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                          <button type="button" className="anv-btn" disabled={busy !== null} onClick={() => connect(p.id)} title="Re-authorise to enable sending">Reconnect</button>
                          <button type="button" className="anv-btn" disabled={busy !== null} onClick={() => disconnect(a.id, a.account ?? 'this account')} style={{ color: '#B42318' }}>Disconnect</button>
                        </span>
                      </div>
                      {h?.note && <div style={{ fontSize: 11.5, color: '#667085', marginLeft: 16, marginTop: 2 }}>{h.note}</div>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
      {providers.length === 0 && <div className="dash-empty">No providers available.</div>}

      {/* IMAP + app password — the "username & password" route (needs an app password). */}
      <div className="anv-card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ width: 38, height: 38, borderRadius: 10, background: '#F2F0FF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon name="mail" size={19} color="#6D28D9" />
          </span>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontWeight: 700, color: '#101828' }}>Email via app password (IMAP)</div>
            <div style={{ fontSize: 12.5, color: '#667085' }}>
              {imapAccts.length ? `${imapAccts.length} account${imapAccts.length === 1 ? '' : 's'} connected.` : 'Add an inbox with an app password — needs 2-step verification on the account. Read-only.'}
            </div>
          </div>
          <button type="button" className="anv-btn" onClick={() => setImapOpen((o) => !o)}>{imapOpen ? 'Cancel' : 'Add email'}</button>
        </div>
        {imapOpen && (
          <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <input data-util className="anv-input" placeholder="you@gmail.com" value={imap.email} onChange={(e) => setImap((s) => ({ ...s, email: e.target.value }))} style={{ minWidth: 220 }} />
            <input data-util className="anv-input" type="password" placeholder="app password" value={imap.password} onChange={(e) => setImap((s) => ({ ...s, password: e.target.value }))} style={{ minWidth: 180 }} />
            <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} disabled={busy !== null} onClick={addImap}>{busy === 'imap' ? 'Connecting…' : 'Add'}</button>
          </div>
        )}
        {imapAccts.length > 0 && (
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {imapAccts.map((a) => (
              <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#344054', padding: '6px 0', borderTop: '1px solid var(--fam-line,#EEF0F4)' }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#1B7A3D' }} />
                <span style={{ fontWeight: 600 }}>{a.account ?? 'Connected mailbox'}</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: STATUS_STYLE.read_only!.fg, background: STATUS_STYLE.read_only!.bg, borderRadius: 999, padding: '2px 9px' }}>Read-only</span>
                <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                  <Link href="/app/inbox" className="anv-btn" style={{ textDecoration: 'none' }}><Icon name="mail" size={14} /> Inbox</Link>
                  <button type="button" className="anv-btn" disabled={busy !== null} onClick={() => disconnect(a.id, a.account ?? 'this mailbox')} style={{ color: '#B42318' }}>Disconnect</button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
