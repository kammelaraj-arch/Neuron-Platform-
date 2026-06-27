'use client';

// Platform Admin → Accounts. Every registered login across the Common DB (real data), with the
// operator actions a platform admin needs: HOLD (suspend — blocks sign-in), REACTIVATE, and
// DELETE (removes the login + its account links). Platform-admin only (server-enforced); the page
// also gates the view. Responsive, mobile-first: a card list that reflows from phone to wide screen.

import { useCallback, useEffect, useState } from 'react';
import { ThemeProvider, Icon } from '@anvaya/ui-web';
import { api, apiEnabled, ApiError, type PlatformAccount } from '@/lib/api';
import { whenStr } from '@/components/cells';

const initials = (name: string, email: string) => {
  const base = (name || email || '?').trim();
  const p = base.split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? '?') + (p.length > 1 ? p[p.length - 1]![0]! : '')).toUpperCase();
};

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<PlatformAccount[] | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    if (!apiEnabled()) { setIsAdmin(false); return; }
    api.admin.whoami().then((w) => {
      setIsAdmin(w.isPlatformAdmin); setAdminEmail(w.adminEmail);
      if (w.isPlatformAdmin) api.admin.accounts().then(setAccounts).catch(() => setAccounts([]));
    }).catch(() => setIsAdmin(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const setStatus = async (a: PlatformAccount, status: 'active' | 'suspended') => {
    setBusy(a.id); setMsg('');
    try {
      await api.admin.setAccountStatus(a.id, status);
      setAccounts((list) => (list ?? []).map((x) => (x.id === a.id ? { ...x, status } : x)));
      setMsg(`${a.email} ${status === 'suspended' ? 'put on hold' : 'reactivated'}.`);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not update the account.'); } finally { setBusy(''); }
  };
  const resetAll = async () => {
    if (typeof window === 'undefined') return;
    const typed = window.prompt('FACTORY RESET — this permanently deletes ALL accounts, profiles and family data across every region. Catalog/config (incl. the Google key) and the audit log are kept.\n\nType DELETE ALL to confirm:');
    if (typed !== 'DELETE ALL') { if (typed !== null) setMsg('Reset cancelled — confirmation text didn’t match.'); return; }
    setBusy('reset'); setMsg('');
    try {
      await api.admin.resetAll();
      try { await api.logout(); } catch { /* session is gone anyway */ }
      window.location.href = '/signup';
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not reset the platform.'); setBusy(''); }
  };
  const resetPassword = async (a: PlatformAccount) => {
    if (typeof window === 'undefined') return;
    const pw = window.prompt(`Set a new password for ${a.email}.\n\nThey can sign in with it immediately and change it later. Minimum 8 characters.`);
    if (pw === null) return;
    const trimmed = pw.trim();
    if (trimmed.length < 8) { setMsg('Password must be at least 8 characters.'); return; }
    setBusy(a.id); setMsg('');
    try {
      await api.admin.setAccountPassword(a.id, trimmed);
      setMsg(`Password reset for ${a.email}.`);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not reset the password.'); } finally { setBusy(''); }
  };
  const remove = async (a: PlatformAccount) => {
    if (typeof window !== 'undefined' && !window.confirm(`FULL DELETE — ${a.email}\n\nThis permanently erases the account AND all its family data (profiles, documents, addresses, relationships) across every region. For testing. This cannot be undone.\n\nProceed?`)) return;
    setBusy(a.id); setMsg('');
    try {
      await api.admin.deleteAccount(a.id);
      setAccounts((list) => (list ?? []).filter((x) => x.id !== a.id));
      setMsg(`Account for ${a.email} deleted.`);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not delete the account.'); } finally { setBusy(''); }
  };

  const filtered = (accounts ?? []).filter((a) => {
    const t = q.trim().toLowerCase();
    return !t || [a.email, a.displayName, a.accountRef, a.region].filter(Boolean).some((v) => String(v).toLowerCase().includes(t));
  });
  const active = (accounts ?? []).filter((a) => a.status === 'active').length;
  const held = (accounts ?? []).filter((a) => a.status !== 'active').length;

  if (isAdmin === false) {
    return (
      <div>
        <h1 className="admin-h1">Accounts</h1>
        <p className="admin-lead">Platform administrators only.</p>
        <div className="admin-card" style={{ marginTop: 16 }}>
          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
            This page is restricted to the platform admin{adminEmail ? <> — sign in as <b>{adminEmail}</b></> : ''}.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ThemeProvider>
      <div>
        <h1 className="admin-h1">Accounts</h1>
        <p className="admin-note">Every registered Anvaya login. Put an account on hold (blocks sign-in), reactivate it, or <b>fully delete</b> it. <b>Delete permanently erases the account and all its family data across every region</b> (for testing — irreversible). Platform-admin only; actions are audited.</p>

        {/* Summary + search — reflows to one column on mobile */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
          <Stat label="Total" value={accounts?.length ?? '—'} />
          <Stat label="Active" value={active} tone="#1FC16B" />
          <Stat label="On hold" value={held} tone="#F5A524" />
          <div style={{ flex: 1, minWidth: 200 }}>
            <input className="anv-input" placeholder="Search by name, email, region or ref…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%' }} />
          </div>
        </div>

        {msg && <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>{msg}</p>}

        {accounts === null ? (
          <div className="admin-card">Loading accounts…</div>
        ) : filtered.length === 0 ? (
          <div className="admin-card">No accounts{q ? ' match your search' : ' yet'}.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filtered.map((a) => {
              const suspended = a.status !== 'active';
              return (
                <div key={a.id} style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', padding: '14px 16px', borderRadius: 14, background: 'var(--glass)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ width: 42, height: 42, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center', fontWeight: 800, color: '#fff', background: suspended ? 'linear-gradient(135deg,#9AA4B2,#667085)' : 'linear-gradient(135deg,#6366F1,#0A84FF)' }}>
                    {initials(a.displayName ?? '', a.email)}
                  </div>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{a.displayName || a.email}</span>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, color: suspended ? '#7A5700' : '#067647', background: suspended ? '#FEF3CD' : '#D6F6E4' }}>{suspended ? 'On hold' : 'Active'}</span>
                      {a.isSelf && <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, color: '#3538CD', background: '#E0EAFF' }}>You</span>}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>{a.email}</div>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
                      <span>🌐 {a.region}</span>
                      {a.accountRef && <span>{a.accountRef}</span>}
                      <span>{a.accounts} {a.accounts === 1 ? 'profile' : 'profiles'}</span>
                      <span>Joined {whenStr(a.createdAt)}</span>
                      <span>{a.lastLogin ? `Last seen ${whenStr(a.lastLogin)}` : 'Never signed in'}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="anv-btn" disabled={busy === a.id} onClick={() => void resetPassword(a)}><Icon name="lock" size={14} /> Reset password</button>
                    {!a.isSelf && (suspended ? (
                      <button type="button" className="anv-btn" disabled={busy === a.id} onClick={() => void setStatus(a, 'active')}><Icon name="check" size={14} /> Reactivate</button>
                    ) : (
                      <button type="button" className="anv-btn" disabled={busy === a.id} onClick={() => void setStatus(a, 'suspended')} style={{ color: '#9A6700' }}><Icon name="lock" size={14} color="#9A6700" /> Hold</button>
                    ))}
                    {!a.isSelf && (
                      <button type="button" className="anv-btn" disabled={busy === a.id} onClick={() => void remove(a)} style={{ color: '#B42318', borderColor: '#FDA29B' }}><Icon name="delete" size={14} color="#B42318" /> Delete</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Danger zone — factory reset (testing): wipe ALL accounts + data for a clean slate. */}
        <div style={{ marginTop: 28, padding: 18, borderRadius: 14, border: '1px solid rgba(244,63,94,.35)', background: 'rgba(244,63,94,.06)' }}>
          <div style={{ fontSize: 13.5, fontWeight: 800, color: '#FF6B6B', marginBottom: 4 }}>Danger zone — factory reset</div>
          <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Permanently delete <b>all accounts, profiles and family data</b> across every region and start fresh. Catalog/config (incl. the Google key) and the audit log are kept. This cannot be undone — you’ll be signed out and taken to sign-up.
          </p>
          <button type="button" disabled={busy === 'reset'} onClick={() => void resetAll()}
            style={{ border: '1px solid #FDA29B', background: 'transparent', color: '#FF6B6B', fontWeight: 700, fontSize: 13, borderRadius: 10, padding: '9px 14px', cursor: 'pointer' }}>
            {busy === 'reset' ? 'Resetting…' : 'Delete all data & start fresh'}
          </button>
        </div>
      </div>
    </ThemeProvider>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <div style={{ padding: '8px 14px', borderRadius: 12, background: 'var(--glass)', border: '1px solid var(--glass-border)', minWidth: 88 }}>
      <div style={{ fontSize: 19, fontWeight: 800, color: tone ?? 'var(--text-primary)' }}>{value}</div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</div>
    </div>
  );
}
