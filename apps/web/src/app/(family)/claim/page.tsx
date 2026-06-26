'use client';

// Public claim landing — a family member, invited by their guardian/owner, sets a password and
// provisions their OWN login bound to the existing profile (no new person/family is created).
// Reads ?token from the emailed magic link, previews who/which family is being claimed, then
// claims + auto-signs-in. Requires the backend (the invite + provisioning live server-side).

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useOnboarding } from '@/context/onboarding';
import { api, apiEnabled, ApiError } from '@/lib/api';

function ClaimInner() {
  const router = useRouter();
  const params = useSearchParams();
  const token = (params.get('token') ?? '').trim();
  const { hydrate } = useOnboarding();

  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<{ personName: string; email: string | null; familyName: string | null } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!token) { setLoadError('This link is missing its claim token. Please use the link from your invitation email.'); setLoading(false); return; }
    if (!apiEnabled()) { setLoadError('Claiming a profile needs the account server, which isn’t connected here yet.'); setLoading(false); return; }
    api.claimInfo(token)
      .then((r) => { if (active) { setInfo(r); setLoading(false); } })
      .catch((e) => { if (active) { setLoadError(e instanceof ApiError ? e.message : 'This claim link is invalid or has expired.'); setLoading(false); } });
    return () => { active = false; };
  }, [token]);

  const valid = password.length >= 8 && password === confirm;

  const submit = async () => {
    if (!valid || busy) return;
    setError('');
    setBusy(true);
    try {
      await api.claim(token, password);
      await hydrate(); // load the new account into state before landing on the app
      router.push('/app');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not claim your profile. The link may have expired.');
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 8 }}>
      <div className="anv-card" style={{ width: '100%', maxWidth: 460, overflow: 'hidden', padding: 0 }}>
        <div style={{ background: 'linear-gradient(135deg,#4F46E5,#0A84FF)', padding: '26px 28px', color: '#fff' }}>
          <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.85, letterSpacing: '0.02em' }}>You’ve been invited</div>
          <h1 style={{ margin: '6px 0 4px', fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Claim your profile</h1>
          <p style={{ margin: 0, fontSize: 13.5, opacity: 0.9, lineHeight: 1.5 }}>Set a password to manage your own information on Anvaya.</p>
        </div>

        <div style={{ padding: '22px 28px 26px', display: 'flex', flexDirection: 'column', gap: 15 }}>
          {loading && <p style={{ margin: 0, fontSize: 13.5, color: '#667085' }}>Checking your invitation…</p>}

          {!loading && loadError && (
            <>
              <p style={{ margin: 0, fontSize: 13.5, color: '#B42318', fontWeight: 600, lineHeight: 1.5 }}>{loadError}</p>
              <p style={{ margin: 0, fontSize: 12.5, color: '#667085', textAlign: 'center' }}>
                Already have an account? <Link href="/login" style={{ color: '#4F46E5', fontWeight: 700, textDecoration: 'none' }}>Sign in</Link>
              </p>
            </>
          )}

          {!loading && info && (
            <>
              <div style={{ background: '#F4F6FA', borderRadius: 12, padding: '14px 16px', fontSize: 13.5, color: '#344054', lineHeight: 1.55 }}>
                You’re claiming the profile for <b>{info.personName}</b>
                {info.familyName ? <> in <b>{info.familyName}</b></> : null}.
                {info.email ? <><br /><span style={{ color: '#667085', fontSize: 12.5 }}>Your sign-in email: {info.email}</span></> : null}
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: '#344054' }}>Choose a password</span>
                <input data-util className="anv-input" type="password" placeholder="At least 8 characters" value={password}
                  onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="new-password" />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: '#344054' }}>Confirm password</span>
                <input data-util className="anv-input" type="password" placeholder="Re-enter your password" value={confirm}
                  onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password"
                  onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
              </label>
              {password.length > 0 && password.length < 8 && (
                <p style={{ margin: 0, fontSize: 12, color: '#B54708' }}>Use at least 8 characters.</p>
              )}
              {confirm.length > 0 && password !== confirm && (
                <p style={{ margin: 0, fontSize: 12, color: '#B54708' }}>Passwords don’t match.</p>
              )}
              {error && <p style={{ margin: 0, fontSize: 12.5, color: '#B42318', fontWeight: 600, lineHeight: 1.45 }}>{error}</p>}
              <button type="button" className="anv-btn anv-btn-primary" onClick={submit} disabled={!valid || busy}
                style={{ border: 'none', padding: '13px 16px', fontSize: 15, borderRadius: 13, marginTop: 2 }}>
                {busy ? 'Setting up your account…' : 'Claim & sign in →'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ClaimPage() {
  return (
    <Suspense fallback={<div style={{ padding: 24, textAlign: 'center', color: '#667085' }}>Loading…</div>}>
      <ClaimInner />
    </Suspense>
  );
}
