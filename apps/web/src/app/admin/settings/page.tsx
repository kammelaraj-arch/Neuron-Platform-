'use client';

// Platform Admin → Admin Settings. The operator's control panel: who the platform admin is,
// and the managed SECURITY PIN that gates destructive actions (delete record/entity/field/
// pattern). The PIN is stored hashed server-side; it's never shown back.

import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api, apiEnabled, ApiError } from '@/lib/api';

export default function AdminSettingsPage() {
  const [who, setWho] = useState<{ isPlatformAdmin: boolean; adminEmail: string | null } | null>(null);
  const [pinConfigured, setPinConfigured] = useState(false);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Authenticator (TOTP) second factor.
  const [otp, setOtp] = useState<{ enrolled: boolean; active: boolean }>({ enrolled: false, active: false });
  const [otpSecret, setOtpSecret] = useState('');
  const [otpQr, setOtpQr] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpMsg, setOtpMsg] = useState('');

  const load = useCallback(async () => {
    if (!apiEnabled()) return;
    try {
      const [w, s, o] = await Promise.all([api.admin.whoami(), api.admin.securityPinStatus(), api.admin.otpStatus()]);
      setWho(w); setPinConfigured(s.configured); setOtp(o);
    } catch { /* not signed in */ }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const startOtp = async () => {
    setOtpMsg(''); setBusy(true);
    try {
      const { secret, otpauthUri } = await api.admin.otpEnroll();
      setOtpSecret(secret);
      // Render the QR entirely in the browser — the secret never leaves the device.
      setOtpQr(await QRCode.toDataURL(otpauthUri, { margin: 1, width: 196 }));
    } catch (e) { setOtpMsg(e instanceof ApiError ? e.message : 'Could not start enrolment.'); } finally { setBusy(false); }
  };
  const activateOtp = async () => {
    setOtpMsg('');
    if (!/^\d{6}$/.test(otpCode)) { setOtpMsg('Enter the 6-digit code from your authenticator.'); return; }
    setBusy(true);
    try { await api.admin.otpActivate(otpCode); setOtpSecret(''); setOtpQr(''); setOtpCode(''); setOtpMsg('Authenticator turned on.'); await load(); }
    catch (e) { setOtpMsg(e instanceof ApiError ? e.message : 'Could not verify the code.'); } finally { setBusy(false); }
  };
  const disableOtp = async () => {
    setOtpMsg('');
    if (otp.active && !/^\d{6}$/.test(otpCode)) { setOtpMsg('Enter a current 6-digit code to turn off OTP.'); return; }
    setBusy(true);
    try { await api.admin.otpDisable(otpCode); setOtpCode(''); setOtpMsg('Authenticator turned off.'); await load(); }
    catch (e) { setOtpMsg(e instanceof ApiError ? e.message : 'Could not turn off OTP.'); } finally { setBusy(false); }
  };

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

          {/* Authenticator (TOTP) — PIN + OTP */}
          <section className="admin-card" style={card}>
            <h2 style={{ margin: '0 0 6px', fontSize: 15 }}>Authenticator app (one-time codes)</h2>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
              Add a second factor for unlocking the Digital Locker and confirming sensitive actions: a
              6-digit code from an authenticator app (Google Authenticator, Authy, 1Password). The PIN is
              something you <em>know</em>; this code is something you <em>have</em>. We don&apos;t use SMS or
              email codes — an authenticator code is never sent over a network that could be intercepted.
            </p>
            <div style={{ fontSize: 13, marginBottom: 12 }}>
              Status: <strong style={{ color: otp.active ? '#067647' : '#98A2B3' }}>{otp.active ? 'Authenticator is on' : 'Not set up'}</strong>
            </div>

            {!otp.active && !otpQr && (
              <button type="button" style={btnP} disabled={busy} onClick={startOtp}>Set up authenticator</button>
            )}

            {otpQr && !otp.active && (
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={otpQr} alt="Authenticator QR code" width={196} height={196} style={{ borderRadius: 10, border: '1px solid var(--glass-border)', background: '#fff' }} />
                <div style={{ flex: 1, minWidth: 220 }}>
                  <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--text-secondary)' }}>
                    Scan the QR with your authenticator app, or enter this key manually:
                  </p>
                  <code style={{ display: 'block', padding: '8px 10px', background: 'var(--glass)', borderRadius: 8, fontSize: 13, letterSpacing: '1px', wordBreak: 'break-all', marginBottom: 12 }}>{otpSecret}</code>
                  <p style={{ margin: '0 0 6px', fontSize: 12, fontWeight: 600 }}>Then enter the 6-digit code to confirm:</p>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input style={{ ...inp, maxWidth: 130 }} inputMode="numeric" value={otpCode} placeholder="000000" onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                    <button type="button" style={btnP} disabled={busy} onClick={activateOtp}>Turn on</button>
                  </div>
                </div>
              </div>
            )}

            {otp.active && (
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>Current code (to turn off)</span>
                  <input style={{ ...inp, maxWidth: 130 }} inputMode="numeric" value={otpCode} placeholder="000000" onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                </label>
                <button type="button" style={btnS} disabled={busy} onClick={disableOtp}>Turn off authenticator</button>
              </div>
            )}
            {otpMsg && <div style={{ marginTop: 12, fontSize: 13, color: /Could not|Enter|not valid/.test(otpMsg) ? '#F97066' : '#067647' }}>{otpMsg}</div>}
          </section>
        </>
      )}
    </main>
  );
}
