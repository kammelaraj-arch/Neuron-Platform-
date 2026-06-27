'use client';

// Register — a modern, stepped wizard CONSISTENT with the add-member flow (same progress bar +
// card + sticky-style nav): 1) You (name + country), 2) Contact (email + mobile), 3) Secure
// (password + consent). One streamlined path — no alternative single-page form. Country drives the
// dial code + locale. Provisions the account via the real API and seeds onboarding state.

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
const STEPS = ['You', 'Contact', 'Secure'] as const;

// Best-guess home region from the browser locale/timezone (the user can still change it).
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
  } catch { /* ignore */ }
  return 'IN';
}

export default function SignupPage() {
  const router = useRouter();
  const { register } = useOnboarding();
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [region, setRegion] = useState<RegionCode>('IN');
  const [regionTouched, setRegionTouched] = useState(false);
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (!regionTouched) setRegion(detectRegion()); }, [regionTouched]);

  const country = COUNTRIES.find((c) => c.code === region)!;
  const passwordOk = password.length >= 8;
  const passwordsMatch = password === confirm;

  const stepError = (): string => {
    if (step === 0 && displayName.trim().length < 2) return 'Enter your name (at least 2 characters).';
    if (step === 1 && !/.+@.+\..+/.test(email.trim())) return 'Enter a valid email address.';
    if (step === 2) {
      if (!passwordOk) return 'Use a password of at least 8 characters.';
      if (!passwordsMatch) return 'Passwords don’t match.';
      if (!consent) return 'Please agree to how your data is stored to continue.';
    }
    return '';
  };

  const submit = async () => {
    const mob = mobile.trim() ? `${country.dial} ${mobile.trim()}` : undefined;
    setError(''); setBusy(true);
    try {
      if (apiEnabled()) await api.signup({ displayName: displayName.trim(), email: email.trim(), password, region, mobile: mob, preferredLanguage: country.locale });
      register({ displayName: displayName.trim(), email: email.trim(), password, mobile: mob, preferredLanguage: country.locale, region });
      router.push('/app');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create your account. Please try again.');
      setBusy(false);
    }
  };

  const next = () => {
    const problem = stepError();
    if (problem) { setError(problem); return; }
    setError('');
    if (step < STEPS.length - 1) setStep(step + 1); else void submit();
  };
  const back = () => { setError(''); if (step > 0) setStep(step - 1); };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 4px 32px' }}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <div className="anv-card" style={{ overflow: 'hidden', padding: 0, borderRadius: 22, boxShadow: '0 24px 60px rgba(16,24,40,.18)', border: '1px solid rgba(99,102,241,.10)' }}>
          {/* Sleek aurora hero */}
          <div style={{ position: 'relative', padding: '30px 30px 26px', color: '#fff', background: 'linear-gradient(135deg,#4F46E5 0%,#6D28D9 45%,#0A84FF 100%)', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: -60, right: -40, width: 200, height: 200, borderRadius: '50%', background: 'radial-gradient(circle,rgba(255,255,255,.28),transparent 70%)' }} />
            <div style={{ position: 'absolute', bottom: -70, left: -30, width: 180, height: 180, borderRadius: '50%', background: 'radial-gradient(circle,rgba(255,255,255,.16),transparent 70%)' }} />
            <div style={{ position: 'relative' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', opacity: 0.92, background: 'rgba(255,255,255,.16)', borderRadius: 999, padding: '4px 11px' }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#7CF5C4' }} /> Welcome to Anvaya
              </div>
              <h1 style={{ margin: '12px 0 5px', fontSize: 26, fontWeight: 850, letterSpacing: '-0.02em' }}>Create your account</h1>
              <p style={{ margin: 0, fontSize: 13.5, opacity: 0.92, lineHeight: 1.5 }}>Your family’s information — organised, private, and stored in your region.</p>
            </div>
          </div>

          <div style={{ padding: '22px 26px 24px' }}>
            {/* Progress — same language as the add-member wizard */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
              {STEPS.map((s, i) => (
                <div key={s} style={{ flex: 1 }}>
                  <div style={{ height: 5, borderRadius: 999, background: i <= step ? 'linear-gradient(90deg,#6366F1,#8B5CF6)' : '#E4E7EC', transition: 'background .2s' }} />
                  <div style={{ marginTop: 6, fontSize: 11.5, fontWeight: i === step ? 750 : 500, color: i === step ? '#4F46E5' : '#98A2B3' }}>{i + 1}. {s}</div>
                </div>
              ))}
            </div>

            <div style={{ minHeight: 196, display: 'flex', flexDirection: 'column', gap: 15 }}>
              {step === 0 && (
                <>
                  <Field label="Your display name">
                    <input className="anv-input" placeholder="e.g. Asha" value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoFocus />
                  </Field>
                  <Field label="Country / region" hint="Sets your phone, address and document formats — and where your data lives.">
                    <div style={{ display: 'flex', gap: 8 }}>
                      {COUNTRIES.map((c) => {
                        const on = region === c.code;
                        return (
                          <button key={c.code} type="button" onClick={() => { setRegionTouched(true); setRegion(c.code); }}
                            style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '12px 6px', borderRadius: 14, cursor: 'pointer',
                              border: `1.5px solid ${on ? '#6366F1' : '#E3E6EB'}`, background: on ? 'rgba(99,102,241,.07)' : '#fff', color: on ? '#4338CA' : '#475467', fontWeight: 700, transition: 'all .15s', boxShadow: on ? '0 2px 8px rgba(99,102,241,.18)' : 'none' }}>
                            <span style={{ fontSize: 22, lineHeight: 1 }}>{c.flag}</span>
                            <span style={{ fontSize: 12.5 }}>{c.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                </>
              )}

              {step === 1 && (
                <>
                  <Field label="Email" hint="You’ll sign in with this. We’ll never share it.">
                    <input className="anv-input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
                  </Field>
                  <Field label="Mobile (optional)">
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: '#475467', background: '#F2F4F7', borderRadius: 10, padding: '10px 12px' }}>{country.dial}</span>
                      <input className="anv-input" inputMode="tel" placeholder="mobile number" value={mobile} onChange={(e) => setMobile(e.target.value)} style={{ flex: 1 }} />
                    </div>
                  </Field>
                </>
              )}

              {step === 2 && (
                <>
                  <Field label="Password">
                    <input className="anv-input" type="password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" autoFocus />
                    {password.length > 0 && !passwordOk && <span style={{ fontSize: 11.5, color: '#B11F1F' }}>Use at least 8 characters.</span>}
                  </Field>
                  <Field label="Confirm password">
                    <input className="anv-input" type="password" placeholder="Re-enter your password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
                    {confirm.length > 0 && !passwordsMatch && <span style={{ fontSize: 11.5, color: '#B11F1F' }}>Passwords don’t match.</span>}
                  </Field>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 12.5, color: '#475467', lineHeight: 1.5, background: '#F8FAFF', border: '1px solid #E0EAFF', borderRadius: 12, padding: '11px 13px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 2, width: 16, height: 16 }} />
                    <span>I agree my data is stored securely in my home region (<b>{country.label}</b>), and I can revoke access any time.</span>
                  </label>
                </>
              )}
            </div>

            {error && <p style={{ margin: '12px 0 0', fontSize: 12.5, color: '#B42318', fontWeight: 600 }}>{error}</p>}

            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 18 }}>
              {step > 0 && <button type="button" className="anv-btn" onClick={back} disabled={busy} style={{ padding: '12px 16px' }}>← Back</button>}
              <button type="button" onClick={next} disabled={busy}
                style={{ flex: 1, border: 'none', cursor: 'pointer', color: '#fff', fontSize: 15, fontWeight: 750, padding: '13px 16px', borderRadius: 13, background: busy ? '#A5B4FC' : 'linear-gradient(135deg,#6366F1,#7C3AED)', boxShadow: '0 8px 20px rgba(99,102,241,.30)' }}>
                {busy ? 'Creating your account…' : step < STEPS.length - 1 ? 'Continue →' : 'Create account →'}
              </button>
            </div>

            <p style={{ margin: '16px 0 0', fontSize: 12.5, color: '#667085', textAlign: 'center' }}>
              Already have an account? <Link href="/login" style={{ color: '#4F46E5', fontWeight: 700, textDecoration: 'none' }}>Sign in</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12.5, fontWeight: 700, color: '#344054' }}>{label}</span>
      {children}
      {hint && <span style={{ fontSize: 11.5, color: '#98A2B3', lineHeight: 1.4 }}>{hint}</span>}
    </label>
  );
}
