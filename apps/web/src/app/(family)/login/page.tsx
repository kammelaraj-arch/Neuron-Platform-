'use client';

// Sign in — premium card matching registration. When the backend is configured the form
// authenticates against the API (httpOnly session cookie); otherwise it resumes the
// current in-session account if one exists, and points you to register if not.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useOnboarding } from '@/context/onboarding';
import { api, apiEnabled } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const { account, hydrate } = useOnboarding();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const valid = /.+@.+\..+/.test(email) && password.length > 0;

  const submit = async () => {
    if (!valid || busy) return;
    setError('');
    setBusy(true);
    try {
      if (apiEnabled()) {
        await api.login(email.trim(), password);
        await hydrate(); // load the account into state before landing on the app
        router.push('/app');
        return;
      }
      // No backend yet: resume the account created in this session.
      if (account) {
        router.push('/app');
        return;
      }
      setError('Sign-in needs the account server, which isn’t connected yet. Create an account to continue in this session.');
      setBusy(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign you in. Check your details and try again.');
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 8 }}>
      <div className="anv-card" style={{ width: '100%', maxWidth: 440, overflow: 'hidden', padding: 0 }}>
        <div style={{ background: 'linear-gradient(135deg,#4F46E5,#0A84FF)', padding: '26px 28px', color: '#fff' }}>
          <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.85, letterSpacing: '0.02em' }}>Welcome back</div>
          <h1 style={{ margin: '6px 0 4px', fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Sign in to Anvaya</h1>
          <p style={{ margin: 0, fontSize: 13.5, opacity: 0.9, lineHeight: 1.5 }}>Your family’s information, organised and private.</p>
        </div>
        <div style={{ padding: '22px 28px 26px', display: 'flex', flexDirection: 'column', gap: 15 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: '#344054' }}>Email</span>
            <input className="anv-input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus autoComplete="email" />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: '#344054' }}>Password</span>
            <input className="anv-input" type="password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password"
              onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
          </label>
          {error && <p style={{ margin: 0, fontSize: 12.5, color: '#B42318', fontWeight: 600, lineHeight: 1.45 }}>{error}</p>}
          <button type="button" className="anv-btn anv-btn-primary" onClick={submit} disabled={!valid || busy}
            style={{ border: 'none', padding: '13px 16px', fontSize: 15, borderRadius: 13, marginTop: 2 }}>
            {busy ? 'Signing in…' : 'Sign in →'}
          </button>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#667085', textAlign: 'center' }}>
            New to Anvaya? <Link href="/signup" style={{ color: '#4F46E5', fontWeight: 700, textDecoration: 'none' }}>Create an account</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
