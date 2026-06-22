'use client';

// Accident-proof delete confirmation. Deleting is permanent, so we don't rely on a single
// click. Two modes:
//   • If the platform admin has set a SECURITY PIN, the user must enter THAT PIN (verified
//     server-side) — a real, managed gate.
//   • Otherwise we fall back to a one-time random SAFETY CODE shown in the dialog (an
//     accident guard) that must be re-typed.

import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled } from '@/lib/api';

export function ConfirmDelete({ title, detail, confirmLabel = 'Delete', onCancel, onConfirm }: {
  title: string; detail?: string; confirmLabel?: string; onCancel: () => void; onConfirm: () => void | Promise<void>;
}) {
  const code = useMemo(() => String(Math.floor(1000 + Math.random() * 9000)), []);
  const [usePin, setUsePin] = useState(false);
  const [useOtp, setUseOtp] = useState(false);
  const [entered, setEntered] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // Two factors, both server-verified: the managed security PIN (something you know) and, when
  // the user has an authenticator enrolled, a one-time code (something you have).
  useEffect(() => {
    if (!apiEnabled()) return;
    api.admin.securityPinStatus().then((s) => setUsePin(s.configured)).catch(() => undefined);
    api.admin.otpStatus().then((o) => setUseOtp(o.active)).catch(() => undefined);
  }, []);

  // Without a managed PIN, the random code is checked locally; with one, the server verifies.
  const pinReady = usePin ? entered.trim().length >= 4 : entered.trim() === code;
  const otpReady = !useOtp || /^\d{6}$/.test(otpCode);
  const ready = pinReady && otpReady;

  const confirm = async () => {
    setBusy(true); setErr('');
    try {
      if (usePin) {
        const r = await api.admin.verifySecurityPin(entered.trim());
        if (!r.ok) { setErr('Incorrect security PIN.'); setBusy(false); return; }
      }
      if (useOtp) {
        const r = await api.admin.otpVerify(otpCode.trim());
        if (!r.ok) { setErr('Incorrect authenticator code.'); setBusy(false); return; }
      }
      await onConfirm();
    } catch { setErr('Could not delete. Please try again.'); } finally { setBusy(false); }
  };

  return (
    <div className="anv-modal-backdrop" onClick={onCancel}>
      <div className="anv-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
        <div className="anv-modal-head">
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#B42318', textTransform: 'uppercase', letterSpacing: '.05em' }}>Confirm delete</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 16, fontWeight: 760, color: '#101828' }}>{title}</h3>
          </div>
          <button type="button" className="anv-btn" onClick={onCancel} aria-label="Cancel"><Icon name="close" size={16} /></button>
        </div>
        <div className="anv-modal-body">
          {detail && <p style={{ margin: 0, fontSize: 13, color: '#667085' }}>{detail}</p>}
          {usePin ? (
            <p style={{ margin: 0, fontSize: 13, color: '#344054' }}>This can&apos;t be undone. Enter your <b>security PIN</b> to confirm.</p>
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: '#344054' }}>
              This can&apos;t be undone. To confirm, enter the safety code <b style={{ letterSpacing: '3px', fontSize: 15 }}>{code}</b>.
            </p>
          )}
          <input data-util className="anv-input" inputMode="numeric" type={usePin ? 'password' : 'text'} autoFocus
            placeholder={usePin ? 'Security PIN' : 'Enter code'} value={entered}
            onChange={(e) => { setErr(''); setEntered(e.target.value.replace(/\D/g, '').slice(0, 8)); }} />
          {useOtp && (
            <>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#344054' }}>Then your <b>authenticator code</b>:</p>
              <input data-util className="anv-input" inputMode="numeric" type="text"
                placeholder="6-digit code" value={otpCode}
                onChange={(e) => { setErr(''); setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6)); }} />
            </>
          )}
          {err && <p style={{ margin: 0, fontSize: 12.5, color: '#B42318', fontWeight: 600 }}>{err}</p>}
        </div>
        <div className="anv-modal-foot">
          <button type="button" className="anv-btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="anv-btn" disabled={!ready || busy}
            style={{ border: 'none', background: ready ? '#D92D20' : '#E7B7B2', color: '#fff', cursor: ready ? 'pointer' : 'not-allowed' }}
            onClick={confirm}>
            {busy ? 'Deleting…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
