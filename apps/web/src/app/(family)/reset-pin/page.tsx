'use client';

// Public PIN-reset landing — opened from the emailed reset link. The user enters the one-time code
// shown on their Anvaya screen (second channel) plus a new PIN. Reads ?token from the link.

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, apiEnabled, ApiError } from '@/lib/api';

function ResetPinInner() {
  const params = useSearchParams();
  const token = (params.get('token') ?? '').trim();

  const [state, setState] = useState<'loading' | 'ready' | 'invalid' | 'done'>('loading');
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!token) { setState('invalid'); return; }
    if (!apiEnabled()) { setState('invalid'); return; }
    api.security.resetInfo(token).then((r) => setState(r.valid ? 'ready' : 'invalid')).catch(() => setState('invalid'));
  }, [token]);

  const submit = async () => {
    setErr('');
    if (!/^\d{4,8}$/.test(pin)) { setErr('PIN must be 4–8 digits.'); return; }
    if (pin !== confirm) { setErr('PINs don’t match.'); return; }
    if (!code.trim()) { setErr('Enter the one-time code shown on your Anvaya screen.'); return; }
    setBusy(true);
    try { await api.security.resetPin(token, code.trim(), pin); setState('done'); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not set the PIN.'); } finally { setBusy(false); }
  };

  const input = (ph: string, val: string, on: (v: string) => void, numeric = true) => (
    <input data-util className="anv-input" type="password" {...(numeric ? { inputMode: 'numeric' as const } : {})} autoComplete="off" placeholder={ph} value={val}
      onChange={(e) => on(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }} style={{ width: '100%' }} />
  );

  return (
    <div style={{ maxWidth: 420, margin: '0 auto', padding: '24px 8px' }}>
      <div className="anv-card" style={{ padding: 26 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <span style={{ width: 34, height: 34, borderRadius: 10, display: 'grid', placeItems: 'center', background: 'linear-gradient(135deg,#7C3AED,#6366F1)' }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0110 0v4" /></svg>
          </span>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#101828' }}>Set your PIN</h1>
        </div>

        {state === 'loading' && <p style={{ fontSize: 13, color: '#667085' }}>Checking your reset link…</p>}

        {state === 'invalid' && (
          <div>
            <p style={{ fontSize: 13.5, color: '#475467', lineHeight: 1.5 }}>This reset link is invalid or has expired. Start again from <b>Settings → Security → Reset PIN</b> to get a new link and code.</p>
            <Link href="/app/settings" className="anv-btn anv-btn-primary" style={{ border: 'none', display: 'inline-flex', marginTop: 8 }}>Go to Settings</Link>
          </div>
        )}

        {state === 'ready' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 13, color: '#667085', lineHeight: 1.5 }}>Enter the <b>one-time code</b> shown on your Anvaya screen, then choose a new PIN (4–8 digits).</p>
            <label style={{ display: 'block' }}>
              <span style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#344054', marginBottom: 5 }}>One-time code</span>
              <input data-util className="anv-input" inputMode="numeric" autoComplete="off" placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} style={{ width: '100%' }} />
            </label>
            <label style={{ display: 'block' }}><span style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#344054', marginBottom: 5 }}>New PIN</span>{input('4–8 digits', pin, setPin)}</label>
            <label style={{ display: 'block' }}><span style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#344054', marginBottom: 5 }}>Confirm new PIN</span>{input('Re-enter PIN', confirm, setConfirm)}</label>
            {err && <p style={{ margin: 0, fontSize: 12, color: '#B42318', fontWeight: 600 }}>{err}</p>}
            <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} disabled={busy} onClick={() => void submit()}>{busy ? 'Setting…' : 'Set PIN'}</button>
          </div>
        )}

        {state === 'done' && (
          <div>
            <p style={{ fontSize: 14, color: '#067647', fontWeight: 700 }}>✓ Your PIN is set.</p>
            <p style={{ fontSize: 13, color: '#667085', lineHeight: 1.5 }}>You can now use it to reveal sensitive fields and unlock higher access levels.</p>
            <Link href="/app/profile" className="anv-btn anv-btn-primary" style={{ border: 'none', display: 'inline-flex', marginTop: 8 }}>Back to your profile</Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ResetPinPage() {
  return <Suspense fallback={<div style={{ padding: 24, textAlign: 'center', color: '#667085' }}>Loading…</div>}><ResetPinInner /></Suspense>;
}
