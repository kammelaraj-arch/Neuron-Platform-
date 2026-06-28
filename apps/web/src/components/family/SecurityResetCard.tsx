'use client';

// Email-verified reset for a security secret (PIN or password). "Reset" mints a one-time code (shown
// here) and emails a reset link to the registered address; the user opens the link, enters the code +
// new secret. Used in Settings → Security for both the PIN and the account password.

import { useEffect, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, ApiError } from '@/lib/api';

export function SecurityResetCard({ kind }: { kind: 'pin' | 'password' }) {
  const label = kind === 'pin' ? 'PIN' : 'password';
  const [configured, setConfigured] = useState<boolean | null>(kind === 'password' ? true : null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ticket, setTicket] = useState<{ code: string; to?: string; error?: string; link?: string } | null>(null);

  useEffect(() => {
    if (kind !== 'pin') return;
    if (apiEnabled()) api.security.pinStatus().then((s) => setConfigured(s.configured)).catch(() => setConfigured(false));
    else setConfigured(false);
  }, [kind]);

  const reset = async () => {
    setBusy(true); setErr('');
    try {
      const r = kind === 'pin' ? await api.security.resetRequest() : await api.security.passwordResetRequest();
      const to = r.emailed && 'to' in r.emailed ? r.emailed.to : undefined;
      const e = r.emailed && 'error' in r.emailed ? r.emailed.error : undefined;
      setTicket({ code: r.code, ...(to ? { to } : {}), ...(e ? { error: e } : {}), ...(r.link ? { link: r.link } : {}) });
    } catch (ex) { setErr(ex instanceof ApiError ? ex.message : `Could not start the ${label} reset.`); } finally { setBusy(false); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, borderTop: '1px solid var(--fam-line,#EEF1F5)', paddingTop: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Icon name="lock" size={15} color="#7C3AED" />
        <b style={{ fontSize: 13.5, color: '#101828', flex: 1 }}>{kind === 'pin' ? 'Security PIN' : 'Account password'}</b>
        {kind === 'pin' && configured !== null && (
          <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 999, color: configured ? '#067647' : '#9A6700', background: configured ? '#ECFDF3' : '#FFF8EB' }}>
            {configured ? 'Set' : 'Not set'}
          </span>
        )}
      </div>
      <p style={{ margin: 0, fontSize: 12, color: '#667085', lineHeight: 1.5 }}>
        {kind === 'pin'
          ? 'A 4–8 digit PIN that protects your sensitive fields (like date of birth) and unlocks higher access levels.'
          : 'The password you sign in with.'} Reset it by email — we show a one-time code and send a link to your registered address.
      </p>

      {!ticket ? (
        <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', alignSelf: 'flex-start' }} disabled={busy || (kind === 'pin' && configured === null)} onClick={() => void reset()}>
          <Icon name="lock" size={14} color="#fff" /> {busy ? 'Starting…' : kind === 'pin' && configured === false ? 'Set a PIN' : `Reset ${label}`}
        </button>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, border: '1px solid #D6E4FF', background: '#F5F8FF', borderRadius: 12, padding: 14 }}>
          <div style={{ fontSize: 12.5, color: '#3538CD', fontWeight: 700 }}>Your one-time code</div>
          <div style={{ fontSize: 26, fontWeight: 850, letterSpacing: '.14em', color: '#101828' }}>{ticket.code}</div>
          <p style={{ margin: 0, fontSize: 12.5, color: '#475467', lineHeight: 1.5 }}>
            {ticket.to
              ? <>We’ve emailed a reset link to <b>{ticket.to}</b>. Open it, then enter this code with your new {label}.</>
              : <>Couldn’t email the link{ticket.error ? ` (${ticket.error})` : ''}. Use the link below, then enter this code with your new {label}.</>}
          </p>
          {ticket.link && <a href={ticket.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12.5, fontWeight: 700, color: '#0A6CE0', wordBreak: 'break-all' }}>{ticket.link}</a>}
          <button type="button" className="anv-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setTicket(null)}>Done</button>
        </div>
      )}
      {err && <span style={{ fontSize: 12, color: '#B42318', fontWeight: 600 }}>{err}</span>}
    </div>
  );
}
