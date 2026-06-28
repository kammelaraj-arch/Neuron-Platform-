'use client';

// Step-up to a higher information-access level. Factor escalation (highest-security model):
//   L1 Personal   → PIN
//   L2 Sensitive  → PIN + authenticator OTP (when enrolled)
//   L3 Restricted → PIN + OTP (when enrolled) + password re-auth
// Verifies each factor server-side (per-user PIN, per-user TOTP, account password). If the PIN
// isn't set yet, it sends the user to Settings → Security. OTP is required at L2+ only when the
// user has an active authenticator (until per-user OTP enrolment ships it's an optional extra).

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@anvaya/ui-web';
import type { AccessLevel } from '@/lib/info-library';
import { api, ApiError } from '@/lib/api';
import { useOnboarding } from '@/context/onboarding';

const LEVEL_NAME: Record<AccessLevel, string> = { 0: 'Open', 1: 'Personal', 2: 'Sensitive', 3: 'Restricted' };

export function StepUpModal({ target, onClose, onGranted }: { target: AccessLevel; onClose: () => void; onGranted: () => void }) {
  const { email } = useOnboarding();
  const [pinConfigured, setPinConfigured] = useState<boolean | null>(null);
  const [otpActive, setOtpActive] = useState(false);
  const [pin, setPin] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const needOtp = target >= 2 && otpActive;
  const needPassword = target >= 3;

  useEffect(() => {
    Promise.all([api.security.pinStatus().catch(() => ({ configured: false })), api.admin.otpStatus().catch(() => ({ enrolled: false, active: false }))])
      .then(([p, o]) => { setPinConfigured(p.configured); setOtpActive(!!o.active); });
  }, []);

  const submit = async () => {
    setErr(''); setBusy(true);
    try {
      const pr = await api.security.verifyPin(pin.trim());
      if (!pr.configured) { setErr('Set a PIN in Settings → Security first.'); setBusy(false); return; }
      if (!pr.ok) { setErr('Incorrect PIN.'); setBusy(false); return; }
      if (needOtp) {
        const or = await api.admin.otpVerify(otp.trim());
        if (!or.ok) { setErr('Incorrect authenticator code.'); setBusy(false); return; }
      }
      if (needPassword) {
        if (!email) { setErr('Could not confirm your password — please sign in again.'); setBusy(false); return; }
        try { await api.login(email, password); } catch { setErr('Incorrect password.'); setBusy(false); return; }
      }
      onGranted();
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not verify — try again.'); setBusy(false); }
  };

  const field = (label: string, val: string, on: (v: string) => void, type: 'password' | 'text', ph: string, numeric?: boolean) => (
    <label style={{ display: 'block' }}>
      <span style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#344054', marginBottom: 5 }}>{label}</span>
      <input data-util className="anv-input" type={type} {...(numeric ? { inputMode: 'numeric' as const } : {})} autoComplete="off" placeholder={ph} value={val}
        onChange={(e) => on(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }} style={{ width: '100%' }} />
    </label>
  );

  return (
    <div role="dialog" aria-label="Unlock level" style={{ position: 'fixed', inset: 0, background: 'rgba(16,24,40,.5)', display: 'grid', placeItems: 'center', zIndex: 80, padding: 16 }} onClick={onClose}>
      <div className="anv-card" style={{ padding: 22, width: 380, maxWidth: '100%' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <span style={{ width: 32, height: 32, borderRadius: 9, display: 'grid', placeItems: 'center', background: target >= 3 ? 'linear-gradient(135deg,#EF4444,#B91C1C)' : target === 2 ? 'linear-gradient(135deg,#F59E0B,#EF4444)' : 'linear-gradient(135deg,#7C3AED,#6366F1)' }}><Icon name="lock" size={16} color="#fff" /></span>
          <div>
            <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 750, color: '#101828' }}>Unlock Level {target} · {LEVEL_NAME[target]}</h3>
            <p style={{ margin: '1px 0 0', fontSize: 11.5, color: '#98A2B3' }}>
              {target === 1 ? 'Enter your PIN.' : target === 2 ? `PIN${needOtp ? ' + authenticator code' : ''}.` : `PIN${needOtp ? ' + authenticator code' : ''} + password.`}
            </p>
          </div>
        </div>

        {pinConfigured === false ? (
          <div style={{ fontSize: 12.5, color: '#7A5700', background: '#FFF8EB', border: '1px solid #F5D9A8', borderRadius: 9, padding: '10px 12px', lineHeight: 1.5 }}>
            You haven’t set a PIN yet. Set one in <Link href="/app/settings" style={{ color: '#9A6700', fontWeight: 700 }}>Settings → Security</Link>, then unlock this level.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 6 }}>
            {field('Security PIN', pin, setPin, 'password', 'Your PIN', true)}
            {needOtp ? field('Authenticator code', otp, setOtp, 'text', '6-digit code', true) : null}
            {needPassword ? field('Account password', password, setPassword, 'password', 'Your password') : null}
            {target >= 2 && !otpActive ? (
              <p style={{ margin: 0, fontSize: 11, color: '#98A2B3', lineHeight: 1.45 }}>Tip: set up an authenticator in Settings to add a second factor at Sensitive/Restricted.</p>
            ) : null}
            {err && <p style={{ margin: 0, fontSize: 12, color: '#B42318', fontWeight: 600 }}>{err}</p>}
            <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
              <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', flex: 1 }} disabled={busy || pinConfigured === null} onClick={() => void submit()}>
                <Icon name="lock" size={14} color="#fff" /> {busy ? 'Checking…' : `Unlock Level ${target}`}
              </button>
              <button type="button" className="anv-btn" onClick={onClose} disabled={busy}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
