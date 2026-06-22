'use client';

// Accident-proof delete confirmation. Deleting is permanent, so we don't rely on a single
// click or a native confirm() — the user must re-type a short SAFETY CODE (PIN-style) shown in
// the dialog before the Delete button activates. Reused by every destructive action.

import { useMemo, useState } from 'react';
import { Icon } from '@anvaya/ui-web';

export function ConfirmDelete({ title, detail, confirmLabel = 'Delete', onCancel, onConfirm }: {
  title: string; detail?: string; confirmLabel?: string; onCancel: () => void; onConfirm: () => void | Promise<void>;
}) {
  const code = useMemo(() => String(Math.floor(1000 + Math.random() * 9000)), []);
  const [entered, setEntered] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = entered.trim() === code;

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
          <p style={{ margin: 0, fontSize: 13, color: '#344054' }}>
            This can&apos;t be undone. To confirm, enter the safety code <b style={{ letterSpacing: '3px', fontSize: 15 }}>{code}</b>.
          </p>
          <input data-util className="anv-input" inputMode="numeric" autoFocus placeholder="Enter code" value={entered}
            onChange={(e) => setEntered(e.target.value.replace(/\D/g, '').slice(0, 4))} />
        </div>
        <div className="anv-modal-foot">
          <button type="button" className="anv-btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="anv-btn" disabled={!ok || busy}
            style={{ border: 'none', background: ok ? '#D92D20' : '#E7B7B2', color: '#fff', cursor: ok ? 'pointer' : 'not-allowed' }}
            onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}>
            {busy ? 'Deleting…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
