'use client';

// Capture a Library record (e.g. a UK Passport, a UK Driving licence). The field set is
// jurisdiction-aware (recordFields(type, region)) so it mirrors the real document — a UK
// passport captures type/code/passport no./surname/given names/nationality/sex/DOB/place
// of birth/issue/expiry/authority/MRZ; a UK licence captures the DVLA fields incl.
// entitlement categories. Saves to the backend (POST /records); no fake data.

import { useMemo, useState } from 'react';
import { Icon, TextControl, DateFieldControl, DropdownControl, MultiLineTextControl } from '@anvaya/ui-web';
import type { RegionCode } from '@anvaya/contracts';
import { parseTd3 } from '@anvaya/domain';
import { api, apiEnabled, ApiError, type AddressCandidate } from '@/lib/api';
import { recordFields, type RecordField } from '@/lib/record-fields';
import { recordFieldContract } from '@/lib/record-contracts';
import { entityIdForType } from '@/lib/info-catalog';
import { useOnboarding } from '@/context/onboarding';
import { CameraCapture } from './CameraCapture';

const COUNTRIES: { code: RegionCode; label: string }[] = [
  { code: 'IN', label: '🇮🇳 India' }, { code: 'UK', label: '🇬🇧 UK' }, { code: 'US', label: '🇺🇸 US' },
];

interface PendingFile { name: string; mime: string; size: number; dataBase64: string }

const BLOCKED = /\.(exe|msi|sh|bat|cmd|com|zip|rar|7z|tar|gz|jar|apk|dll|scr)$/i;
const MAX = 8 * 1024 * 1024;

function readFile(file: File): Promise<PendingFile> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const result = String(r.result);
      const dataBase64 = result.slice(result.indexOf(',') + 1);
      resolve({ name: file.name, mime: file.type || 'application/octet-stream', size: file.size, dataBase64 });
    };
    r.onerror = () => reject(new Error('Could not read file'));
    r.readAsDataURL(file);
  });
}

export function AddRecordModal({ category, type, label, supersedesId, onClose, onSaved }: {
  category: string; type: string; label: string; supersedesId?: string;
  onClose: () => void; onSaved: (category: string, type: string) => void;
}) {
  const { region } = useOnboarding();
  // A record can pertain to ANY country (you live in the UK but own a property in India).
  // `country` defaults to your residency region and drives the jurisdiction-specific fields.
  const [country, setCountry] = useState<RegionCode>(region);
  const fields = recordFields(type, country);
  const [title, setTitle] = useState(label);
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mrz, setMrz] = useState('');
  const [mrzMsg, setMrzMsg] = useState('');
  const [addrQ, setAddrQ] = useState('');
  const [addrHits, setAddrHits] = useState<AddressCandidate[]>([]);
  const [addrMsg, setAddrMsg] = useState('');
  const [addrBusy, setAddrBusy] = useState(false);

  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));

  // Address lookup → fill the address fields from the country fabric's provider (UK
  // postcodes.io · India/US Google). Search-and-select; never auto-saves.
  const findAddress = async () => {
    if (!addrQ.trim() || !apiEnabled()) { setAddrMsg('Enter a postcode/PIN or street to search.'); return; }
    setAddrBusy(true); setAddrMsg('');
    try {
      const res = await api.address.lookup(addrQ.trim());
      setAddrHits(res.candidates);
      if (!res.configured) setAddrMsg(`Address lookup for your region isn’t configured yet (${res.provider}). Type it manually.`);
      else if (res.candidates.length === 0) setAddrMsg('No matches — type the address manually.');
    } catch { setAddrMsg('Lookup failed — type the address manually.'); }
    finally { setAddrBusy(false); }
  };
  const applyCandidate = (c: AddressCandidate) => {
    setValues((s) => ({
      ...s,
      ...(c.line1 ? { line1: c.line1 } : {}), ...(c.line2 ? { line2: c.line2 } : {}),
      ...(c.city ? { city: c.city } : {}), ...(c.locality ? { locality: c.locality } : {}),
      ...(c.district ? { district: c.district } : {}), ...(c.county ? { county: c.county } : {}),
      ...(c.state ? { state: c.state } : {}), ...(c.postcode ? { postcode: c.postcode } : {}),
      ...(c.pinCode ? { pinCode: c.pinCode } : {}), ...(c.zip ? { zip: c.zip } : {}),
    }));
    setAddrHits([]); setAddrQ(c.label); setAddrMsg('Filled from lookup — please review.');
  };

  // Passport MRZ → auto-fill. Deterministic parse of the two machine-readable lines (no AI):
  // surname, given names, passport no., nationality, DOB, sex, expiry. Always review before save.
  const applyMrz = () => {
    const r = parseTd3(mrz);
    if (!r) { setMrzMsg('Could not read an MRZ — paste the two lines from the bottom of the passport.'); return; }
    setValues((s) => ({
      ...s,
      type: r.documentType, countryCode: r.issuingCountry, passportNo: r.passportNumber,
      surname: r.surname, givenNames: r.givenNames, nationality: r.nationality,
      dateOfBirth: r.dateOfBirth, sex: r.sex, dateOfExpiry: r.dateOfExpiry,
      mrz: mrz.replace(/\r?\n/g, '\n').trim(),
    }));
    setMrzMsg(r.valid ? 'Auto-filled from MRZ ✓ (check digits valid) — please review.' : 'Auto-filled — but a check digit didn’t validate; please verify the fields.');
  };

  const onPick = async (list: FileList | null) => {
    if (!list) return;
    const next: PendingFile[] = [];
    for (const f of Array.from(list)) {
      if (BLOCKED.test(f.name)) { setError(`${f.name}: that file type is not allowed`); continue; }
      if (f.size > MAX) { setError(`${f.name}: too large (max 8 MB)`); continue; }
      try { next.push(await readFile(f)); } catch { setError(`Could not read ${f.name}`); }
    }
    setFiles((s) => [...s, ...next]);
  };

  const save = async () => {
    if (!title.trim() || busy) return;
    setBusy(true); setError('');
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(values)) if (v.trim()) data[k] = v.trim();
    if (notes.trim()) data.notes = notes.trim();
    try {
      if (apiEnabled()) {
        const rec = await api.records.create({ category, type, title: title.trim(), data, country, entityId: entityIdForType(type, country), ...(supersedesId ? { supersedesId } : {}) });
        for (const f of files) await api.records.addFile(rec.id, f);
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
            <h3 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 760, color: '#101828' }}>{supersedesId ? `Renew ${label}` : `Add ${label}`}</h3>
          </div>
          <button type="button" className="anv-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={16} /></button>
        </div>
        <div className="anv-modal-body">
          <div className="anv-field-grid">
            <Field label="Title">
              <LibraryControl field={TITLE_FIELD} country={country} value={title} onChange={setTitle} />
            </Field>
            <Field label="Country this document belongs to">
              <CountryControl country={country} onChange={setCountry} />
            </Field>
          </div>
          {type === 'passport' && (
            <div style={{ background: '#F4F7FF', border: '1px solid #E0E7FF', borderRadius: 10, padding: 12 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#3538CD' }}>Auto-fill from passport MRZ</span>
              <p style={{ margin: '2px 0 8px', fontSize: 11.5, color: '#667085' }}>
                Paste the two machine-readable lines from the bottom of the passport — the fields fill in automatically. (Photo scanning coming next.)
              </p>
              <textarea
                className="anv-input" rows={2} value={mrz} onChange={(e) => setMrz(e.target.value)}
                placeholder={'P<GBRSMITH<<JOHN<<<<<<<<<<<<<<<<<<<<<<<<<<<\n1234567890GBR8001019M3001017<<<<<<<<<<<<<<04'}
                style={{ fontFamily: 'monospace', fontSize: 12, resize: 'vertical' }}
              />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
                <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={applyMrz} disabled={!mrz.trim()}>
                  <Icon name="fact_check" size={14} color="#fff" /> Auto-fill
                </button>
                {mrzMsg && <span style={{ fontSize: 11.5, color: '#475467' }}>{mrzMsg}</span>}
              </div>
            </div>
          )}
          {type === 'address' && (
            <div style={{ background: '#F4F7FF', border: '1px solid #E0E7FF', borderRadius: 10, padding: 12 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#3538CD' }}>Find address</span>
              <p style={{ margin: '2px 0 8px', fontSize: 11.5, color: '#667085' }}>
                Search by postcode/PIN or street, then pick a match to auto-fill (UK postcodes.io · India/US Google).
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="anv-input" value={addrQ} onChange={(e) => setAddrQ(e.target.value)} placeholder="e.g. SW1A 1AA or 10 Downing Street" />
                <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={findAddress} disabled={addrBusy || !addrQ.trim()}>
                  {addrBusy ? 'Searching…' : 'Search'}
                </button>
              </div>
              {addrHits.length > 0 && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 180, overflowY: 'auto' }}>
                  {addrHits.map((c, i) => (
                    <button key={i} type="button" onClick={() => applyCandidate(c)} style={{ textAlign: 'left', fontSize: 12.5, padding: '7px 10px', borderRadius: 8, border: '1px solid var(--fam-line)', background: '#fff', cursor: 'pointer' }}>
                      {c.label}
                    </button>
                  ))}
                </div>
              )}
              {addrMsg && <p style={{ margin: '6px 0 0', fontSize: 11.5, color: '#475467' }}>{addrMsg}</p>}
            </div>
          )}
          <div className="anv-field-grid">
            {fields.map((f) => (
              <Field key={f.key} label={f.label} wide={f.wide}>
                <LibraryControl field={f} country={country} value={values[f.key] ?? ''} onChange={(v) => set(f.key, v)} />
              </Field>
            ))}
          </div>
          <Field label="Notes" wide>
            <LibraryControl field={NOTES_FIELD} country={country} value={notes} onChange={setNotes} />
          </Field>

          {/* Document scan / photo upload */}
          <div>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#344054' }}>Document scan or photo</span>
            <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              <label className="anv-btn" style={{ cursor: 'pointer' }}>
                <Icon name="upload" size={15} /> Upload file
                <input type="file" accept="image/*,application/pdf" multiple style={{ display: 'none' }} onChange={(e) => onPick(e.target.files)} />
              </label>
              <button type="button" className="anv-btn" onClick={() => setCamera(true)}>
                <Icon name="camera" size={15} /> Take photo
              </button>
            </div>
            {files.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                {files.map((f, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#475467', background: '#F4F7FF', borderRadius: 9, padding: '6px 10px' }}>
                    <Icon name="image" size={14} color="#3538CD" />
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                    <span style={{ color: '#98A2B3' }}>{Math.round(f.size / 1024)} KB</span>
                    <button type="button" className="anv-btn" onClick={() => setFiles((s) => s.filter((_, j) => j !== i))} aria-label="Remove"><Icon name="close" size={12} /></button>
                  </div>
                ))}
              </div>
            )}
            <p style={{ margin: '6px 0 0', fontSize: 11, color: '#98A2B3' }}>Images or PDF, up to 8 MB each. Executables and archives are blocked.</p>
          </div>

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
      {camera && (
        <CameraCapture
          onCapture={(f) => { setFiles((s) => [...s, f]); setCamera(false); }}
          onClose={() => setCamera(false)}
        />
      )}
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

// The form's own meta-fields, expressed as RecordFields so they render through the SAME
// library controls as the document fields (nothing hand-rolled).
const TITLE_FIELD: RecordField = { key: 'title', label: 'Title' };
const NOTES_FIELD: RecordField = { key: 'notes', label: 'Notes', type: 'textarea', wide: true };

// Render one field through the OneFabric control library: a CatalogField → ControlContract
// (recordFieldContract) projected into the right library control (text / date / dropdown /
// multiline). Controlled — value/onChange flow through the contract-driven control.
function LibraryControl({ field, country, value, onChange }: {
  field: RecordField; country: RegionCode; value: string; onChange: (v: string) => void;
}) {
  // Contract carries the metadata (label, validation, format, jurisdiction); the live value
  // is supplied separately so we don't rebuild the contract on every keystroke.
  const contract = useMemo(() => recordFieldContract(field, country, ''), [field, country]);
  const handle = (v: unknown) => onChange(String(v ?? ''));
  if (field.type === 'date') return <DateFieldControl contract={contract} value={value} onChange={handle} />;
  if (field.type === 'select') return <DropdownControl contract={contract} value={value} onChange={handle} />;
  if (field.type === 'textarea') return <MultiLineTextControl contract={contract} value={value} onChange={handle} />;
  return <TextControl contract={contract} value={value} onChange={handle} />;
}

// The country picker, also a library DropdownControl — options carry the flag labels.
function CountryControl({ country, onChange }: { country: RegionCode; onChange: (c: RegionCode) => void }) {
  const contract = useMemo(() => {
    const base = recordFieldContract({ key: 'country', label: 'Country this document belongs to', type: 'select' }, country, '');
    return { ...base, options: COUNTRIES.map((c) => ({ value: c.code, label: c.label })) };
  }, [country]);
  return <DropdownControl contract={contract} value={country} onChange={(v) => onChange(String(v) as RegionCode)} />;
}
