'use client';

// Per-user security PIN (Settings → Security). The PIN is set/changed via an EMAIL-VERIFIED RESET:
// "Reset PIN" mints a one-time code (shown here) and emails a reset link to your registered address.
// Open the link, enter the code + new PIN, and it's set. Two channels — screen code + email link.

import { useEffect, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, ApiError } from '@/lib/api';

export function PinSettings() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ticket, setTicket] = useState<{ code: string; to?: string; error?: string; link?: string } | null>(null);

  useEffect(() => {
    if (apiEnabled()) api.security.pinStatus().then((s) => setConfigured(s.configured)).catch(() => setConfigured(false));
    else setConfigured(false);
  }, []);

  const reset = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api.security.resetRequest();
      const emailedTo = r.emailed && 'to' in r.emailed ? r.emailed.to : undefined;
      const emailedErr = r.emailed && 'error' in r.emailed ? r.emailed.error : undefined;
      setTicket({ code: r.code, ...(emailedTo ? { to: emailedTo } : {}), ...(emailedErr ? { error: emailedErr } : {}), ...(r.link ? { link: r.link } : {}) });
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not start the PIN reset.'); } finally { setBusy(false); }
  };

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
        A 4–8 digit PIN that protects your sensitive fields (like date of birth) and unlocks higher access levels.
        {configured ? ' Reset it any time — verified by email.' : ' Set it via an email-verified reset.'}
      </p>

      {!ticket ? (
        <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', alignSelf: 'flex-start' }} disabled={busy || configured === null} onClick={() => void reset()}>
          <Icon name="lock" size={14} color="#fff" /> {busy ? 'Starting…' : configured ? 'Reset PIN' : 'Set a PIN'}
        </button>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, border: '1px solid #D6E4FF', background: '#F5F8FF', borderRadius: 12, padding: 14 }}>
          <div style={{ fontSize: 12.5, color: '#3538CD', fontWeight: 700 }}>Your one-time code</div>
          <div style={{ fontSize: 26, fontWeight: 850, letterSpacing: '.14em', color: '#101828' }}>{ticket.code}</div>
          <p style={{ margin: 0, fontSize: 12.5, color: '#475467', lineHeight: 1.5 }}>
            {ticket.to
              ? <>We’ve emailed a reset link to <b>{ticket.to}</b>. Open it, then enter this code with your new PIN.</>
              : <>Couldn’t email the link{ticket.error ? ` (${ticket.error})` : ''}. Use the link below, then enter this code with your new PIN.</>}
          </p>
          {ticket.link && (
            <a href={ticket.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12.5, fontWeight: 700, color: '#0A6CE0', wordBreak: 'break-all' }}>{ticket.link}</a>
          )}
          <button type="button" className="anv-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setTicket(null)}>Done</button>
        </div>
      )}
      {err && <span style={{ fontSize: 12, color: '#B42318', fontWeight: 600 }}>{err}</span>}
    </div>
  );
}
