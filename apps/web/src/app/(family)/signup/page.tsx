'use client';

// Register — modern, minimal: display name, email, country, mobile, password.
// Everything else (legal name, documents, family, accounts) is enriched after sign-in.
// Preferred language is defaulted from the chosen country (selector parked for later);
// provisions the account (domain createAccount) into onboarding state and persists to the
// real API once it's deployed.

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { RegionCode } from '@anvaya/contracts';
import { useOnboarding } from '@/context/onboarding';
import { api, apiEnabled } from '@/lib/api';

const COUNTRIES: { code: RegionCode; flag: string; label: string; dial: string; locale: string }[] = [
  { code: 'IN', flag: '🇮🇳', label: 'India', dial: '+91', locale: 'en-IN' },
  { code: 'UK', flag: '🇬🇧', label: 'United Kingdom', dial: '+44', locale: 'en-GB' },
  { code: 'US', flag: '🇺🇸', label: 'United States', dial: '+1', locale: 'en-US' },
];

// Best-guess home region from the browser locale/timezone — so a UK visitor sees UK,
// not a hard-coded default. The user can still change it.
function detectRegion(): RegionCode {
  if (typeof navigator !== 'undefined') {
    const langs = [navigator.language, ...(navigator.languages ?? [])].map((l) => l.toLowerCase());
    if (langs.some((l) => l.includes('-gb') || l === 'en-uk')) return 'UK';
    if (langs.some((l) => l.includes('-us'))) return 'US';
    if (langs.some((l) => l.includes('-in'))) return 'IN';
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    if (tz.startsWith('Europe/London')) return 'UK';
    if (tz.startsWith('America/')) return 'US';
    if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'IN';
  } catch {
    /* ignore */
  }
  return 'IN';
}

export default function SignupPage() {
  const router = useRouter();
  const { register } = useOnboarding();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [region, setRegion] = useState<RegionCode>('IN');
  const [regionTouched, setRegionTouched] = useState(false);
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [consent, setConsent] = useState(false);

  // On first load, default the country from the browser unless the user picked one.
  useEffect(() => {
    if (!regionTouched) setRegion(detectRegion());
  }, [regionTouched]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const country = COUNTRIES.find((c) => c.code === region)!;
  const passwordOk = password.length >= 8;
  const passwordsMatch = password === confirm;
  const valid = displayName.trim().length >= 2 && /.+@.+\..+/.test(email) && passwordOk && passwordsMatch && consent;

  const submit = async () => {
    if (!valid || busy) return;
    const mob = mobile.trim() ? `${country.dial} ${mobile.trim()}` : undefined;
    setError('');
    setBusy(true);
    try {
      // Persist to the real backend when configured; always seed the in-session store so
      // the journey works the same in both modes.
      if (apiEnabled()) {
        await api.signup({ displayName: displayName.trim(), email: email.trim(), password, region, mobile: mob, preferredLanguage: country.locale });
      }
      register({ displayName: displayName.trim(), email: email.trim(), password, mobile: mob, preferredLanguage: country.locale, region });
      router.push('/app');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create your account. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 8 }}>
      <div className="anv-card" style={{ width: '100%', maxWidth: 460, overflow: 'hidden', padding: 0 }}>
        <div style={{ background: 'linear-gradient(135deg,#0A84FF,#5E5CE6)', padding: '26px 28px', color: '#fff' }}>
          <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.85, letterSpacing: '0.02em' }}>Welcome to Anvaya</div>
          <h1 style={{ margin: '6px 0 4px', fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Create your account</h1>
          <p style={{ margin: 0, fontSize: 13.5, opacity: 0.9, lineHeight: 1.5 }}>Your family’s information, organised and private — in your region.</p>
        </div>

        <div style={{ padding: '22px 28px 26px', display: 'flex', flexDirection: 'column', gap: 15 }}>
          <Field label="Display name">
            <input className="anv-input" placeholder="e.g. Asha" value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoFocus />
          </Field>
          <Field label="Email">
            <input className="anv-input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Country">
            <div style={{ display: 'flex', gap: 8 }}>
              {COUNTRIES.map((c) => (
                <button key={c.code} type="button" onClick={() => { setRegionTouched(true); setRegion(c.code); }}
                  style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 13.5, fontWeight: 600, padding: '10px 8px', borderRadius: 12, cursor: 'pointer',
                    border: `1.5px solid ${region === c.code ? '#0A84FF' : '#E3E6EB'}`, background: region === c.code ? 'rgba(10,132,255,0.08)' : '#fff', color: region === c.code ? '#0A6CE0' : '#475467' }}>
                  <span style={{ fontSize: 16 }}>{c.flag}</span> {c.code}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Mobile">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: '#475467', padding: '0 4px' }}>{country.dial}</span>
              <input className="anv-input" inputMode="tel" placeholder="mobile number" value={mobile} onChange={(e) => setMobile(e.target.value)} style={{ flex: 1 }} />
            </div>
          </Field>
          <Field label="Password">
            <input className="anv-input" type="password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            {password.length > 0 && !passwordOk && <span style={{ fontSize: 11.5, color: '#B11F1F' }}>Use at least 8 characters.</span>}
          </Field>
          <Field label="Confirm password">
            <input className="anv-input" type="password" placeholder="Re-enter your password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
            {confirm.length > 0 && !passwordsMatch && <span style={{ fontSize: 11.5, color: '#B11F1F' }}>Passwords don’t match.</span>}
          </Field>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: 12.5, color: '#475467', lineHeight: 1.45 }}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 2 }} />
            I agree my data is stored securely in my home region, and I can revoke access any time.
          </label>
          {error && <p style={{ margin: 0, fontSize: 12.5, color: '#B42318', fontWeight: 600 }}>{error}</p>}
          <button type="button" className="anv-btn anv-btn-primary" onClick={submit} disabled={!valid || busy}
            style={{ border: 'none', padding: '13px 16px', fontSize: 15, borderRadius: 13, marginTop: 2 }}>
            {busy ? 'Creating your account…' : 'Create account →'}
          </button>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#667085', textAlign: 'center' }}>
            Already have an account? <Link href="/login" style={{ color: '#4F46E5', fontWeight: 700, textDecoration: 'none' }}>Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: '#344054' }}>{label}</span>
      {children}
    </label>
  );
}
