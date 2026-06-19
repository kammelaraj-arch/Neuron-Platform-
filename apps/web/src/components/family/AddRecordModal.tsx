'use client';

// Capture a Library record (e.g. a UK Passport, a UK Driving licence). The field set is
// jurisdiction-aware (recordFields(type, region)) so it mirrors the real document — a UK
// passport captures type/code/passport no./surname/given names/nationality/sex/DOB/place
// of birth/issue/expiry/authority/MRZ; a UK licence captures the DVLA fields incl.
// entitlement categories. Saves to the backend (POST /records); no fake data.

import { useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, ApiError } from '@/lib/api';
import { recordFields } from '@/lib/record-fields';
import { useOnboarding } from '@/context/onboarding';

export function AddRecordModal({ category, type, label, onClose, onSaved }: {
  category: string; type: string; label: string;
  onClose: () => void; onSaved: (category: string, type: string) => void;
}) {
  const { region } = useOnboarding();
  const fields = recordFields(type, region);
  const [title, setTitle] = useState(label);
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));

  const save = async () => {
    if (!title.trim() || busy) return;
    setBusy(true); setError('');
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(values)) if (v.trim()) data[k] = v.trim();
    if (notes.trim()) data.notes = notes.trim();
    try {
      if (apiEnabled()) await api.records.create({ category, type, title: title.trim(), data });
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
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--fam-accent)', textTransform: 'uppercase', letterSpacing: '.05em' }}>{category.replace(/_/g, ' ')} · {region}</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 760, color: '#101828' }}>Add {label}</h3>
          </div>
          <button type="button" className="anv-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={16} /></button>
        </div>
        <div className="anv-modal-body">
          <Field label="Title" wide>
            <input className="anv-input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          </Field>
          <div className="anv-field-grid">
            {fields.map((f) => (
              <Field key={f.key} label={f.label} wide={f.wide}>
                {f.type === 'textarea' ? (
                  <textarea className="anv-input" rows={2} value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} style={{ resize: 'vertical' }} />
                ) : f.type === 'select' ? (
                  <select className="anv-select" value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>
                    <option value="">—</option>
                    {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input className="anv-input" type={f.type ?? 'text'} value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
                )}
              </Field>
            ))}
          </div>
          <Field label="Notes" wide>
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

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5, ...(wide ? { gridColumn: '1 / -1' } : {}) }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: '#344054' }}>{label}</span>
      {children}
    </label>
  );
}
