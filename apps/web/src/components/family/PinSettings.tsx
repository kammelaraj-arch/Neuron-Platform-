'use client';

// Per-user security PIN management (Settings → Security). Set, change or remove the PIN that
// gates revealing your sensitive fields (e.g. date of birth). The PIN is bcrypt-hashed and sealed
// server-side; it's never sent back in the clear. 4–8 digits.

import { useEffect, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, ApiError } from '@/lib/api';

export function PinSettings() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [current, setCurrent] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const refresh = () => { if (apiEnabled()) api.security.pinStatus().then((s) => setConfigured(s.configured)).catch(() => setConfigured(false)); else setConfigured(false); };
  useEffect(refresh, []);

  const reset = () => { setCurrent(''); setPin(''); setConfirm(''); setErr(''); };
  const save = async () => {
    setErr('');
    if (!/^\d{4,8}$/.test(pin)) { setErr('PIN must be 4–8 digits.'); return; }
    if (pin !== confirm) { setErr('PINs don’t match.'); return; }
    setBusy(true);
    try {
      await api.security.setPin(pin, configured ? current : undefined);
      setMsg(configured ? 'PIN changed.' : 'PIN set.'); setEditing(false); reset(); setConfigured(true);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not save the PIN.'); } finally { setBusy(false); }
  };
  const remove = async () => {
    setErr(''); setBusy(true);
    try { await api.security.clearPin(current); setMsg('PIN removed.'); setRemoving(false); reset(); setConfigured(false); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not remove the PIN.'); } finally { setBusy(false); }
  };

  const input = (ph: string, val: string, on: (v: string) => void) => (
    <input data-util className="anv-input" type="password" inputMode="numeric" autoComplete="off" placeholder={ph} value={val} onChange={(e) => on(e.target.value)} style={{ width: '100%' }} />
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, borderTop: '1px solid var(--fam-line,#EEF1F5)', paddingTop: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Icon name="lock" size={15} color="#7C3AED" />
        <b style={{ fontSize: 13.5, color: '#101828', flex: 1 }}>Security PIN</b>
        {configured !== null && (
          <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 999, color: configured ? '#067647' : '#9A6700', background: configured ? '#ECFDF3' : '#FFF8EB' }}>
            {configured ? 'Set' : 'Not set'}
          </span>
        )}
      </div>
      <p style={{ margin: 0, fontSize: 12, color: '#667085', lineHeight: 1.5 }}>
        A 4–8 digit PIN that protects your sensitive fields (like date of birth) — you’ll be asked for it to reveal them.
      </p>

      {!editing && !removing && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={() => { reset(); setMsg(''); setEditing(true); }}>
            <Icon name="lock" size={14} color="#fff" /> {configured ? 'Change PIN' : 'Set a PIN'}
          </button>
          {configured && <button type="button" className="anv-btn" onClick={() => { reset(); setMsg(''); setRemoving(true); }} style={{ color: '#B42318' }}>Remove PIN</button>}
          {msg && <span style={{ fontSize: 12.5, fontWeight: 600, color: '#067647', alignSelf: 'center' }}>{msg}</span>}
        </div>
      )}

      {editing && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 280 }}>
          {configured && input('Current PIN', current, setCurrent)}
          {input(configured ? 'New PIN' : 'PIN (4–8 digits)', pin, setPin)}
          {input('Confirm PIN', confirm, setConfirm)}
          {err && <span style={{ fontSize: 11.5, color: '#B42318', fontWeight: 600 }}>{err}</span>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save PIN'}</button>
            <button type="button" className="anv-btn" disabled={busy} onClick={() => { setEditing(false); reset(); }}>Cancel</button>
          </div>
        </div>
      )}

      {removing && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 280 }}>
          {input('Current PIN', current, setCurrent)}
          {err && <span style={{ fontSize: 11.5, color: '#B42318', fontWeight: 600 }}>{err}</span>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="anv-btn" style={{ color: '#B42318', borderColor: '#FDA29B' }} disabled={busy} onClick={() => void remove()}>{busy ? 'Removing…' : 'Remove PIN'}</button>
            <button type="button" className="anv-btn" disabled={busy} onClick={() => { setRemoving(false); reset(); }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
