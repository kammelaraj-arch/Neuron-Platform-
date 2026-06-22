'use client';

// Platform Admin → Admin Settings. The operator's control panel: who the platform admin is,
// and the managed SECURITY PIN that gates destructive actions (delete record/entity/field/
// pattern). The PIN is stored hashed server-side; it's never shown back.

import { useCallback, useEffect, useState } from 'react';
import { api, apiEnabled, ApiError } from '@/lib/api';

export default function AdminSettingsPage() {
  const [who, setWho] = useState<{ isPlatformAdmin: boolean; adminEmail: string | null } | null>(null);
  const [pinConfigured, setPinConfigured] = useState(false);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!apiEnabled()) return;
    try {
      const [w, s] = await Promise.all([api.admin.whoami(), api.admin.securityPinStatus()]);
      setWho(w); setPinConfigured(s.configured);
    } catch { /* not signed in */ }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const isAdmin = who?.isPlatformAdmin ?? false;

  const savePin = async () => {
    setMsg('');
    if (!/^\d{4,8}$/.test(pin)) { setMsg('PIN must be 4–8 digits.'); return; }
    if (pin !== pin2) { setMsg('PINs do not match.'); return; }
    setBusy(true);
    try { await api.admin.setSecurityPin(pin); setPin(''); setPin2(''); setMsg('Security PIN saved.'); await load(); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not save PIN.'); } finally { setBusy(false); }
  };
  const clearPin = async () => {
    setMsg(''); setBusy(true);
    try { await api.admin.clearSecurityPin(); setMsg('Security PIN removed.'); await load(); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not remove PIN.'); } finally { setBusy(false); }
  };

  const card: React.CSSProperties = { padding: 18, marginBottom: 16 };
  const inp: React.CSSProperties = { width: '100%', maxWidth: 220, padding: '9px 11px', borderRadius: 9, border: '1px solid var(--glass-border)', background: '#fff', color: '#1f2937', fontSize: 14, letterSpacing: '3px' };
  const btnP: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, padding: '9px 15px', borderRadius: 9, border: 'none', cursor: 'pointer', background: 'var(--accent)', color: '#fff' };
  const btnS: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, padding: '8px 13px', borderRadius: 9, cursor: 'pointer', border: '1px solid var(--glass-border)', background: 'var(--glass)', color: 'var(--text-secondary)' };

  return (
    <main>
      <h1 className="admin-h1">Admin Settings</h1>
      <p className="admin-lead">The platform operator&apos;s controls — who administers the fabric, and the security PIN that protects destructive actions.</p>

      {!apiEnabled() ? (
        <div className="admin-card" style={card}>Connect the live API to manage admin settings.</div>
      ) : (
        <>
          {/* Who is the admin + how to sign in */}
          <section className="admin-card" style={card}>
            <h2 style={{ margin: '0 0 8px', fontSize: 15 }}>Platform admin</h2>
            <p style={{ margin: '0 0 6px', fontSize: 13, color: 'var(--text-secondary)' }}>
              Sign in at <code>anvaya.one/login</code> with the admin account, then open the admin console at <code>anvaya.one/admin</code>.
            </p>
            <div style={{ fontSize: 13.5 }}>
              <div>This session: <strong style={{ color: isAdmin ? '#067647' : '#B54708' }}>{isAdmin ? 'You are the platform admin' : 'Not the platform admin'}</strong></div>
              {who?.adminEmail && <div style={{ marginTop: 4, color: 'var(--text-secondary)' }}>Admin account: <code>{who.adminEmail}</code></div>}
            </div>
            <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
              To grant another account admin rights, set <code>PLATFORM_ADMIN_EMAILS</code> (comma-separated) at deploy.
            </p>
          </section>

          {/* Security PIN */}
          <section className="admin-card" style={card}>
            <h2 style={{ margin: '0 0 6px', fontSize: 15 }}>Security PIN</h2>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
              A 4–8 digit code required to confirm <strong>deletes</strong> (records, entities, fields, patterns).
              When set, the delete dialog asks for this PIN instead of a one-time safety code. Stored encrypted; never shown.
            </p>
            <div style={{ fontSize: 13, marginBottom: 12 }}>
              Status: <strong style={{ color: pinConfigured ? '#067647' : '#98A2B3' }}>{pinConfigured ? 'PIN is set' : 'No PIN set (using one-time safety codes)'}</strong>
            </div>
            {isAdmin ? (
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>New PIN</span>
                  <input style={inp} type="password" inputMode="numeric" value={pin} placeholder="••••" onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>Confirm PIN</span>
                  <input style={inp} type="password" inputMode="numeric" value={pin2} placeholder="••••" onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 8))} />
                </label>
                <button type="button" style={btnP} disabled={busy} onClick={savePin}>{pinConfigured ? 'Update PIN' : 'Set PIN'}</button>
                {pinConfigured && <button type="button" style={btnS} disabled={busy} onClick={clearPin}>Remove PIN</button>}
              </div>
            ) : (
              <p style={{ fontSize: 12.5, color: '#9A6700' }}>Only the platform admin can change the security PIN.</p>
            )}
            {msg && <div style={{ marginTop: 12, fontSize: 13, color: msg.includes('Could not') || msg.includes('must') || msg.includes('match') ? '#F97066' : '#067647' }}>{msg}</div>}
          </section>
        </>
      )}
    </main>
  );
}
