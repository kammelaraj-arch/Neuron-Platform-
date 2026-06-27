'use client';

// Dedicated PLATFORM ADMIN login — separate from the family-app sign-in. Authenticates, then
// verifies the account is a platform administrator before entering the Admin Console; a non-admin
// account is told it isn't authorised (and isn't taken into the console). Dark, console-branded.

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, apiEnabled, ApiError } from '@/lib/api';

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '11px 13px', fontSize: 14, borderRadius: 10, outline: 'none',
  background: 'rgba(255,255,255,.06)', color: '#fff', border: '1px solid rgba(255,255,255,.16)',
};

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (busy) return;
    if (!apiEnabled()) { setError('Admin sign-in needs the live backend.'); return; }
    if (!/.+@.+\..+/.test(email.trim()) || !password) { setError('Enter your admin email and password.'); return; }
    setBusy(true); setError('');
    try {
      await api.login(email.trim(), password);
      const who = await api.admin.whoami();
      if (who.isPlatformAdmin) { router.push('/admin'); return; }
      setError('This account is not a platform administrator. Use the family app to sign in to your account.');
      setBusy(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not sign in. Check your details and try again.');
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: 'radial-gradient(1200px 600px at 50% -10%, #1B2440, #0B1020 60%)', color: '#E5E9F2' }}>
      <div style={{ width: '100%', maxWidth: 420 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18, justifyContent: 'center' }}>
          <span style={{ width: 38, height: 38, borderRadius: 11, display: 'grid', placeItems: 'center', background: 'linear-gradient(135deg,#6366F1,#0A84FF)' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 4v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V7l8-4zM9 12l2 2 4-4" /></svg>
          </span>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: '-0.01em' }}>Anvaya Admin</div>
            <div style={{ fontSize: 11.5, color: '#8A93A6' }}>OneFabric platform console</div>
          </div>
        </div>

        <div style={{ background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.10)', borderRadius: 18, padding: 24, boxShadow: '0 24px 60px rgba(0,0,0,.45)' }}>
          <h1 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800 }}>Platform sign-in</h1>
          <p style={{ margin: '0 0 18px', fontSize: 12.5, color: '#9AA4B8' }}>Restricted to platform administrators.</p>

          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#B9C2D6', marginBottom: 6 }}>Admin email</label>
          <input type="email" autoComplete="username" placeholder="you@anvaya.one" value={email}
            onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }}
            style={{ ...inputStyle, marginBottom: 14 }} />

          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#B9C2D6', marginBottom: 6 }}>Password</label>
          <input type="password" autoComplete="current-password" placeholder="Your password" value={password}
            onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }}
            style={{ ...inputStyle, marginBottom: 16 }} />

          {error && <p style={{ margin: '0 0 14px', fontSize: 12.5, color: '#FDA29B', fontWeight: 600 }}>{error}</p>}

          <button type="button" onClick={submit} disabled={busy}
            style={{ width: '100%', border: 'none', cursor: 'pointer', color: '#fff', fontSize: 15, fontWeight: 750, padding: '13px 16px', borderRadius: 12, background: busy ? '#3B4252' : 'linear-gradient(135deg,#6366F1,#0A84FF)', boxShadow: '0 8px 22px rgba(10,132,255,.30)' }}>
            {busy ? 'Signing in…' : 'Enter Admin Console →'}
          </button>
        </div>

        <p style={{ margin: '16px 0 0', fontSize: 12, color: '#8A93A6', textAlign: 'center' }}>
          Not an administrator? <Link href="/login" style={{ color: '#9DB6FF', fontWeight: 700, textDecoration: 'none' }}>Family app sign-in</Link>
        </p>
      </div>
    </div>
  );
}
