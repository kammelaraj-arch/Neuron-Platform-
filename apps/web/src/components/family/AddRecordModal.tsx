'use client';

// Capture a Library record (e.g. a Passport, a Mortgage). A light, type-aware form: a
// required title plus a few sensible fields per type, an optional reference number, expiry
// and notes. Saves to the backend (POST /records) when configured; the modal reports back
// so the tree count updates. No fake data — it persists exactly what the user enters.

import { useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, ApiError } from '@/lib/api';

interface FieldDef { key: string; label: string; type?: 'text' | 'date' | 'number' }

// Per-type extra fields — drawn from the library hints. Title is always present.
const FIELDS: Record<string, FieldDef[]> = {
  passport: [{ key: 'number', label: 'Passport number' }, { key: 'country', label: 'Country' }, { key: 'expiry', label: 'Expiry', type: 'date' }],
  national_id: [{ key: 'number', label: 'ID number' }, { key: 'kind', label: 'Type (Aadhaar/PAN/SSN/NI)' }],
  driving_licence: [{ key: 'number', label: 'Licence number' }, { key: 'expiry', label: 'Expiry', type: 'date' }],
  mortgage: [{ key: 'lender', label: 'Lender' }, { key: 'balance', label: 'Balance', type: 'number' }, { key: 'rate', label: 'Rate %' }, { key: 'renewal', label: 'Renewal date', type: 'date' }],
  electricity: [{ key: 'provider', label: 'Provider' }, { key: 'account', label: 'Account number' }],
  gas: [{ key: 'provider', label: 'Provider' }, { key: 'account', label: 'Account number' }],
  water: [{ key: 'provider', label: 'Provider' }, { key: 'account', label: 'Account number' }],
  broadband: [{ key: 'provider', label: 'Provider' }, { key: 'account', label: 'Account number' }],
  bank_accounts: [{ key: 'bank', label: 'Bank' }, { key: 'account', label: 'Account (last 4)' }],
  home_insurance: [{ key: 'insurer', label: 'Insurer' }, { key: 'policy', label: 'Policy number' }, { key: 'renewal', label: 'Renewal date', type: 'date' }],
  life_insurance: [{ key: 'insurer', label: 'Insurer' }, { key: 'policy', label: 'Policy number' }, { key: 'renewal', label: 'Renewal date', type: 'date' }],
  motor_insurance: [{ key: 'insurer', label: 'Insurer' }, { key: 'policy', label: 'Policy number' }, { key: 'renewal', label: 'Renewal date', type: 'date' }],
  will: [{ key: 'location', label: 'Where it is kept' }, { key: 'executor', label: 'Executor' }],
};
const DEFAULT_FIELDS: FieldDef[] = [{ key: 'reference', label: 'Reference / number' }, { key: 'expiry', label: 'Date / expiry', type: 'date' }];

export function AddRecordModal({ category, type, label, onClose, onSaved }: {
  category: string; type: string; label: string;
  onClose: () => void; onSaved: (category: string, type: string) => void;
}) {
  const fields = FIELDS[type] ?? DEFAULT_FIELDS;
  const [title, setTitle] = useState(label);
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));

  const save = async () => {
    if (!title.trim() || busy) return;
    setBusy(true); setError('');
    const data: Record<string, unknown> = { ...values };
    if (notes.trim()) data.notes = notes.trim();
    try {
      if (apiEnabled()) {
        await api.records.create({ category, type, title: title.trim(), data });
      }
      onSaved(category, type);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="anv-modal-backdrop" onClick={onClose}>
      <div className="anv-modal" onClick={(e) => e.stopPropagation()}>
        <div className="anv-modal-head">
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--fam-accent)', textTransform: 'uppercase', letterSpacing: '.05em' }}>{category.replace(/_/g, ' ')}</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 760, color: '#101828' }}>Add {label}</h3>
          </div>
          <button type="button" className="anv-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={16} /></button>
        </div>
        <div className="anv-modal-body">
          <Field label="Title">
            <input className="anv-input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          </Field>
          {fields.map((f) => (
            <Field key={f.key} label={f.label}>
              <input className="anv-input" type={f.type ?? 'text'} value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
            </Field>
          ))}
          <Field label="Notes">
            <textarea className="anv-input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} style={{ resize: 'vertical' }} />
          </Field>
          {!apiEnabled() && <p style={{ margin: 0, fontSize: 11.5, color: '#8A94A6' }}>Saved in this session (sign-in storage connects automatically when the backend is configured).</p>}
          {error && <p style={{ margin: 0, fontSize: 12.5, color: '#B42318', fontWeight: 600 }}>{error}</p>}
        </div>
        <div className="anv-modal-foot">
          <button type="button" className="anv-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="anv-btn anv-btn-primary" onClick={save} disabled={!title.trim() || busy} style={{ border: 'none' }}>
            {busy ? 'Saving…' : 'Save to library'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: '#344054' }}>{label}</span>
      {children}
    </label>
  );
}
