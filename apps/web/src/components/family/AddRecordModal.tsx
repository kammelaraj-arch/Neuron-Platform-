'use client';

// Capture a Library record (e.g. a UK Passport, a Driving licence). The field set is
// jurisdiction-aware (recordFields(type, region)) so it mirrors the real document. EVERY field
// — including the title, country, MRZ paste box, address search and notes — renders through the
// OneFabric control library (LibraryField → MetadataField); the file picker is the library
// DocumentUploadControl. Nothing here is a raw <input>/<select>/<textarea>. Saves via POST
// /records; no fake data.

import { useState } from 'react';
import { Icon, DocumentUploadControl, type PickedDoc } from '@anvaya/ui-web';
import type { RegionCode } from '@anvaya/contracts';
import { parseTd3 } from '@anvaya/domain';
import { api, apiEnabled, ApiError, type AddressCandidate } from '@/lib/api';
import { recordFields, type RecordField } from '@/lib/record-fields';
import { entityIdForType } from '@/lib/info-catalog';
import { useOnboarding } from '@/context/onboarding';
import { LibraryField } from './LibraryField';
import { CompanyField } from './CompanyField';
import { CameraCapture } from './CameraCapture';

const COUNTRIES: { code: RegionCode; label: string }[] = [
  { code: 'IN', label: '🇮🇳 India' }, { code: 'UK', label: '🇬🇧 UK' }, { code: 'US', label: '🇺🇸 US' },
];
const COUNTRY_LABEL = (c: RegionCode) => COUNTRIES.find((x) => x.code === c)?.label ?? c;
const COUNTRY_FROM_LABEL = (l: string): RegionCode => COUNTRIES.find((x) => x.label === l)?.code ?? 'UK';

// Suggested labelled photo slots per type — capture each side as its own labelled image.
const PHOTO_SLOTS: Record<string, string[]> = {
  driving_licence: ['Front', 'Back', 'Counterpart front', 'Counterpart back'],
  passport: ['Photo page'],
  national_id: ['Front', 'Back'],
};
const slotsFor = (t: string) => PHOTO_SLOTS[t] ?? ['Photo'];

// Form meta-fields + helpers, expressed as RecordFields so they render through the SAME
// library controls as the document fields (nothing hand-rolled).
const TITLE_FIELD: RecordField = { key: 'title', label: 'Title', category: 'primary' };
const NOTES_FIELD: RecordField = { key: 'notes', label: 'Notes', type: 'textarea', category: 'additional' };
const COUNTRY_FIELD: RecordField = { key: 'country', label: 'Country this document belongs to', type: 'select', options: COUNTRIES.map((c) => c.label), category: 'primary' };
// Field keys that already carry an expiry/end/renewal date (these drive reminders on their own).
const EXPIRY_FIELD_KEYS = ['dateOfExpiry', 'expiryDate', 'expirationDate', 'expiry', 'validTo', 'validUntil', 'endDate', 'renewal', 'dueDate', 'reminderDate'];
// Universal reminder date for record types WITHOUT a built-in expiry field, so any record can alert.
const REMINDER_FIELD: RecordField = { key: 'reminderDate', label: 'Expiry / end date — for reminders', type: 'date', info: 'Optional. We’ll alert you on the dashboard before this date so it never lapses.' };
const MRZ_FIELD: RecordField = { key: 'mrzPaste', label: 'MRZ — paste the two lines', type: 'textarea', info: 'The two machine-readable lines from the bottom of the passport.' };
const ADDR_SEARCH_FIELD: RecordField = { key: 'addrSearch', label: 'Search address', type: 'text', info: 'Postcode/PIN or street; pick a match to auto-fill.' };

export function AddRecordModal({ category, type, label, supersedesId, initialData, initialTitle, personId, personLabel, country: initialCountry, onClose, onSaved }: {
  category: string; type: string; label: string; supersedesId?: string;
  initialData?: Record<string, unknown>; initialTitle?: string;
  // When set, the document is filed AGAINST this family member (e.g. your father's passport),
  // and the form defaults to their country of residence. Omitted → the document is the family's.
  personId?: string; personLabel?: string; country?: RegionCode;
  onClose: () => void; onSaved: (category: string, type: string) => void;
}) {
  const { region } = useOnboarding();
  const [country, setCountry] = useState<RegionCode>(initialCountry ?? region);
  const fields = recordFields(type, country);
  // Does this document already capture an expiry/end date? If so it drives reminders directly;
  // otherwise we offer a universal reminder date so any record can still alert.
  const hasExpiryField = fields.some((f) => EXPIRY_FIELD_KEYS.includes(f.key));
  const [title, setTitle] = useState(initialTitle || label);
  // Seed from the version being renewed so the new edition isn't blank (edit what changed).
  const seed = () => {
    const o: Record<string, string> = {};
    for (const [k, v] of Object.entries(initialData ?? {})) if (k !== 'notes' && v != null) o[k] = String(v);
    return o;
  };
  const [values, setValues] = useState<Record<string, string>>(seed);
  const [notes, setNotes] = useState(typeof initialData?.notes === 'string' ? initialData.notes : '');
  const [files, setFiles] = useState<PickedDoc[]>([]);
  const [camera, setCamera] = useState(false);
  const [captureLabel, setCaptureLabel] = useState('Photo');
  const [locker, setLocker] = useState(false);
  const photoSlots = slotsFor(type);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mrz, setMrz] = useState('');
  const [mrzMsg, setMrzMsg] = useState('');
  const [addrQ, setAddrQ] = useState('');
  const [addrHits, setAddrHits] = useState<AddressCandidate[]>([]);
  const [addrMsg, setAddrMsg] = useState('');
  const [addrBusy, setAddrBusy] = useState(false);
  // Auto-fill from a photo of the document (OCR/vision) + a verify gate.
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrMsg, setOcrMsg] = useState('');
  const [autofilled, setAutofilled] = useState(false);
  const [verified, setVerified] = useState(false);

  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));

  // OCR reads the FRONT image when present (it carries the licence details), else any image.
  const imageFile = files.find((f) => /^image\//i.test(f.mime) && /^front/i.test(f.name)) ?? files.find((f) => /^image\//i.test(f.mime));
  // Send the uploaded/captured document image to the per-fabric OCR provider, pre-fill the
  // fields it reads, and ask the user to verify before saving. No provider → a clear message.
  const autofillFromPhoto = async () => {
    if (!imageFile || !apiEnabled()) { setOcrMsg('Add a photo or scan of the document first.'); return; }
    setOcrBusy(true); setOcrMsg('');
    try {
      const res = await api.records.extract({
        type, country, imageBase64: imageFile.dataBase64, mime: imageFile.mime,
        fields: fields.map((f) => ({ key: f.key, label: f.label })),
      });
      if (!res.configured) { setOcrMsg('Auto-fill from photo isn’t set up yet — ask the admin to add a Document OCR provider in Configuration management.'); return; }
      const got = Object.entries(res.fields).filter(([, v]) => String(v).trim() !== '');
      if (got.length === 0) { setOcrMsg(res.error ? `Couldn’t read the document (${res.error}).` : 'Couldn’t read any fields — enter them manually.'); return; }
      setValues((s) => { const n = { ...s }; for (const [k, v] of got) n[k] = String(v); return n; });
      setAutofilled(true); setVerified(false);
      setOcrMsg(`Auto-filled ${got.length} field${got.length === 1 ? '' : 's'} from your photo — please review and verify each one.`);
    } catch (e) { setOcrMsg(e instanceof ApiError ? e.message : 'Auto-fill failed — enter the details manually.'); }
    finally { setOcrBusy(false); }
  };

  const findAddress = async () => {
    if (!addrQ.trim() || !apiEnabled()) { setAddrMsg('Enter a postcode/PIN or street to search.'); return; }
    setAddrBusy(true); setAddrMsg('');
    try {
      const res = await api.address.lookup(addrQ.trim(), country);
      setAddrHits(res.candidates);
      if (!res.configured) setAddrMsg(`Address lookup for ${country} isn’t configured yet (${res.provider}). Type it manually.`);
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
    setMrzMsg(r.valid ? 'Auto-filled from MRZ ✓ — please review.' : 'Auto-filled — a check digit didn’t validate; please verify.');
  };

  const save = async () => {
    if (!title.trim() || busy) return;
    setBusy(true); setError('');
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(values)) if (v.trim()) data[k] = v.trim();
    if (notes.trim()) data.notes = notes.trim();
    try {
      if (apiEnabled()) {
        // Governance gate (org.anvaya.one via dedapi): validate the draft against the country's
        // governed rules before saving. Passes when no org platform is configured (fail-open).
        const check = await api.federation.validateProfile(type, country, { ...data, title: title.trim() }).catch(() => ({ valid: true, issues: [] as { field?: string; message: string }[] }));
        if (!check.valid && check.issues.length) {
          setError(`Before saving, ${check.issues.map((i) => i.message).join('; ')}.`);
          setBusy(false);
          return;
        }
        const rec = await api.records.create({ category, type, title: title.trim(), data, country, entityId: entityIdForType(type), ...(personId ? { personId } : {}), ...(locker ? { private: true } : {}), ...(supersedesId ? { supersedesId } : {}) });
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
            {personLabel && <div style={{ marginTop: 4, fontSize: 12, fontWeight: 600, color: '#3538CD' }}>For {personLabel}</div>}
          </div>
          <button type="button" className="anv-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={16} /></button>
        </div>
        <div className="anv-modal-body">
          {/* CAPTURE FIRST — photograph each side of the document, then auto-fill the form by OCR. */}
          <div style={{ background: 'linear-gradient(180deg,#F7F9FF,#FFFFFF)', border: '1px solid #E6ECFF', borderRadius: 14, padding: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <span style={{ width: 30, height: 30, borderRadius: 9, background: 'var(--fam-accent,#4F46E5)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="camera" size={17} color="#fff" /></span>
              <div style={{ lineHeight: 1.3 }}>
                <div style={{ fontSize: 13.5, fontWeight: 760, color: '#101828' }}>Scan your {label.toLowerCase()}</div>
                <div style={{ fontSize: 11.5, color: '#667085' }}>Take a clear photo of each side — we’ll read the details and fill the form for you.</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
              {photoSlots.map((lbl) => {
                const f = files.find((x) => x.name.toLowerCase().startsWith(lbl.toLowerCase()) && /^image\//i.test(x.mime));
                return (
                  <button key={lbl} type="button" onClick={() => { setCaptureLabel(lbl); setCamera(true); }}
                    style={{ position: 'relative', width: 128, height: 88, borderRadius: 12, cursor: 'pointer', overflow: 'hidden', padding: 0,
                      border: f ? '1px solid #C7D2FE' : '1.5px dashed #C3CCDE', background: f ? '#0B1220' : '#fff' }}
                    aria-label={f ? `Retake ${lbl}` : `Take ${lbl}`}>
                    {f ? (
                      <>
                        <img src={`data:${f.mime};base64,${f.dataBase64}`} alt={lbl} style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.94 }} />
                        <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: 'linear-gradient(transparent,rgba(0,0,0,.62))', color: '#fff', fontSize: 11, fontWeight: 600, padding: '12px 7px 4px', display: 'flex', justifyContent: 'space-between' }}>
                          <span>{lbl}</span><span style={{ opacity: 0.85 }}>Retake</span>
                        </span>
                        <span style={{ position: 'absolute', top: 6, right: 6, background: 'rgba(16,185,129,.96)', borderRadius: '50%', width: 18, height: 18, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={12} color="#fff" /></span>
                      </>
                    ) : (
                      <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, height: '100%', color: '#5B6577' }}>
                        <Icon name="camera" size={20} />
                        <span style={{ fontSize: 11.5, fontWeight: 600 }}>{lbl}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
              <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', opacity: imageFile ? 1 : 0.55 }} onClick={autofillFromPhoto} disabled={!imageFile || ocrBusy}>
                <Icon name="fact_check" size={15} color="#fff" /> {ocrBusy ? 'Reading…' : 'Auto-fill form from photo'}
              </button>
              <DocumentUploadControl value={files} onChange={setFiles} label="or upload a file / PDF" />
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 10.5, color: '#98A2B3' }}>Images or PDF, up to 8 MB each. Executables and archives are blocked.</p>
            {ocrMsg && <p style={{ margin: '6px 0 0', fontSize: 11.5, color: ocrMsg.startsWith('Auto-filled') ? '#067647' : '#9A6700' }}>{ocrMsg}</p>}
            {autofilled && (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 10, marginTop: 8, background: verified ? '#ECFDF3' : '#FFF7E6', border: `1px solid ${verified ? '#A6F4C5' : '#FFE6B0'}`, borderRadius: 10, fontSize: 12, color: verified ? '#067647' : '#7A4D00' }}>
                <span style={{ flex: 1 }}>Auto-filled from your photo — review each field below against the document, then confirm.</span>
                <button type="button" className="anv-btn" onClick={() => setVerified((v) => !v)} style={verified ? { borderColor: '#067647', color: '#067647' } : undefined}>
                  <Icon name={verified ? 'check' : 'fact_check'} size={14} color={verified ? '#067647' : undefined} /> {verified ? 'Verified' : 'I’ve verified'}
                </button>
              </div>
            )}
          </div>

          <div className="anv-field-grid">
            <div><LibraryField field={TITLE_FIELD} country={country} value={title} onChange={setTitle} /></div>
            <div><LibraryField field={COUNTRY_FIELD} country={country} value={COUNTRY_LABEL(country)} onChange={(v) => setCountry(COUNTRY_FROM_LABEL(v))} /></div>
          </div>

          {type === 'passport' && (
            <div style={{ background: '#F4F7FF', border: '1px solid #E0E7FF', borderRadius: 10, padding: 12 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#3538CD' }}>Auto-fill from passport MRZ</span>
              <LibraryField field={MRZ_FIELD} country={country} value={mrz} onChange={setMrz} />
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
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                <div style={{ flex: 1 }}><LibraryField field={ADDR_SEARCH_FIELD} country={country} value={addrQ} onChange={setAddrQ} /></div>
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
              <div key={f.key} style={f.wide ? { gridColumn: '1 / -1' } : undefined}>
                {f.type === 'company'
                  ? <CompanyField field={f} country={country} value={values[f.key] ?? ''} onChange={(v) => set(f.key, v)} />
                  : <LibraryField field={f} country={country} value={values[f.key] ?? ''} onChange={(v) => set(f.key, v)} />}
              </div>
            ))}
          </div>

          {/* Reminders — capture an expiry/end date so the dashboard alerts before it lapses. */}
          {hasExpiryField ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 12px', borderRadius: 10, background: '#ECFDF3', border: '1px solid #A6F4C5', fontSize: 12, color: '#067647' }}>
              <Icon name="calendar" size={15} color="#067647" /> The expiry date on this {label.toLowerCase()} will trigger a renewal reminder on your dashboard.
            </div>
          ) : (
            <div style={{ padding: 12, borderRadius: 10, background: '#F4F7FF', border: '1px solid #E0E7FF' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#3538CD', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="calendar" size={14} color="#3538CD" /> Reminder</span>
              <LibraryField field={REMINDER_FIELD} country={country} value={values.reminderDate ?? ''} onChange={(v) => set('reminderDate', v)} />
            </div>
          )}

          <div style={{ marginTop: 4 }}>
            <LibraryField field={NOTES_FIELD} country={country} value={notes} onChange={setNotes} />
          </div>

          {/* Digital Locker: keep this record private to you (your own key, hidden from the rest
              of the family) and require the Security PIN to open it. */}
          {!supersedesId && (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 12, borderRadius: 10, border: `1px solid ${locker ? '#C7B9F5' : 'var(--fam-line,#E4E7EC)'}`, background: locker ? 'rgba(99,102,241,.06)' : '#fff' }}>
              <Icon name={locker ? 'shield-lock' : 'shield-check'} size={18} color={locker ? '#6366F1' : '#98A2B3'} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#1F2A3D' }}>Digital Locker</div>
                <div style={{ fontSize: 11.5, color: '#667085' }}>Highest security: private to you (your own key, hidden from other family members) and the Security PIN is required to open it.</div>
              </div>
              <button type="button" className="anv-btn" onClick={() => setLocker((l) => !l)} style={locker ? { borderColor: '#6366F1', color: '#3730A3' } : undefined}>
                {locker ? 'In locker' : 'Add to locker'}
              </button>
            </div>
          )}

          {!apiEnabled() && <p style={{ margin: 0, fontSize: 11.5, color: '#8A94A6' }}>Saved in this session (sign-in storage connects automatically when the backend is configured).</p>}
          {error && <p style={{ margin: 0, fontSize: 12.5, color: '#B42318', fontWeight: 600 }}>{error}</p>}
        </div>
        <div className="anv-modal-foot">
          <button type="button" className="anv-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="anv-btn anv-btn-primary" onClick={save} disabled={!title.trim() || busy || (autofilled && !verified)} style={{ border: 'none' }} title={autofilled && !verified ? 'Tick the verify box to save auto-filled details' : undefined}>
            {busy ? 'Saving…' : 'Save to library'}
          </button>
        </div>
      </div>
      {camera && (
        <CameraCapture
          onCapture={(f) => {
            // Name the photo by its slot label (Front/Back/…); replace a prior shot of the same side.
            const named: PickedDoc = { ...f, name: `${captureLabel}.jpg` };
            setFiles((s) => [...s.filter((x) => !x.name.toLowerCase().startsWith(captureLabel.toLowerCase())), named]);
            setCamera(false);
          }}
          onClose={() => setCamera(false)}
        />
      )}
    </div>
  );
}
