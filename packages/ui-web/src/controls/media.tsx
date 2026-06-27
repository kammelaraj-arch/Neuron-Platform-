'use client';

// File / image upload and address (search + manual override + GPS) controls.
// Sleek, iOS-grade styling via the shared `anv-*` classes (ThemeProvider injects them).

import { useEffect, useRef, useState } from 'react';
import type { ControlContract, AddressSearchResult } from '@anvaya/contracts';
import { isBlockedFile, blockedReason } from '@anvaya/contracts';
import { colors } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';
import { GoogleAddressPicker, type PickedAddress } from './address-map';

export interface ControlBodyProps {
  contract: ControlContract;
  /** Current value for controlled use. */
  value?: unknown;
  /** Change handler — when present the control is controlled. */
  onChange?: (value: unknown) => void;
}

// Downscale a picked image to a compact, persistable data URL (≤256px, JPEG ~0.82) so an
// avatar can be stored on the record. Runs only in the browser.
function toDataUrl(file: File, max = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = String(r.result);
    };
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));

// Split a picked FileList into accepted files + human-readable rejection reasons. The
// central block list (executables/scripts/installers/archives) is enforced here for
// instant feedback; the API re-checks authoritatively on ingest (domain/file-policy).
function screen(files: FileList | null): { ok: File[]; blocked: string[] } {
  const ok: File[] = [];
  const blocked: string[] = [];
  for (const f of Array.from(files ?? [])) {
    const label = f.webkitRelativePath || f.name;
    if (isBlockedFile(f.name)) blocked.push(blockedReason(f.name).replace(/^\./, `${label}: .`));
    else ok.push(f);
  }
  return { ok, blocked };
}

// `webkitdirectory` enables folder upload but isn't in the JSX input prop types.
const DIR_ATTRS = { webkitdirectory: '', directory: '' } as Record<string, string>;

export function FileUploadControl({ contract }: ControlBodyProps) {
  const cfg = contract.upload ?? {};
  const [names, setNames] = useState<string[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const disabled = contract.readOnly;
  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const r = screen(e.target.files);
    setNames(r.ok.map((f) => f.webkitRelativePath || f.name));
    setBlocked(r.blocked);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <label className="anv-btn" style={{ cursor: disabled ? 'default' : 'pointer' }}>
          <Icon name="upload" size={16} color={colors.neutral700} /> Choose file{cfg.multiple !== false ? 's' : ''}
          <input type="file" multiple={cfg.multiple !== false} {...(cfg.accept ? { accept: cfg.accept } : {})}
            aria-label={contract.label} disabled={disabled} style={{ display: 'none' }} onChange={onPick} />
        </label>
        {cfg.folder ? (
          <label className="anv-btn" style={{ cursor: disabled ? 'default' : 'pointer' }}>
            <Icon name="folder" size={16} color={colors.neutral700} /> Choose folder
            <input type="file" multiple {...DIR_ATTRS} aria-label={`${contract.label} folder`} disabled={disabled} style={{ display: 'none' }} onChange={onPick} />
          </label>
        ) : null}
      </div>
      <div className="anv-drop" style={{ cursor: 'default' }}>
        <Icon name="upload" size={18} color={colors.neutral500} />
        <span>{names.length === 0 ? 'No files chosen' : names.length === 1 ? names[0] : `${names.length} files selected`}</span>
      </div>
      {names.length > 1 ? (
        <div style={{ fontSize: 12, color: colors.neutral600, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {names.slice(0, 6).map((n, i) => <span key={i} style={{ background: '#F1F2F5', borderRadius: 6, padding: '2px 7px' }}>{n}</span>)}
          {names.length > 6 ? <span>+{names.length - 6} more</span> : null}
        </div>
      ) : null}
      {blocked.length ? (
        <div style={{ fontSize: 12.5, color: colors.red600, display: 'flex', flexDirection: 'column', gap: 2 }}>
          {blocked.map((b, i) => (
            <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Icon name="block" size={13} color={colors.red600} /> {b}</span>
          ))}
        </div>
      ) : null}
      <span style={{ fontSize: 11, color: colors.neutral500 }}>Executable &amp; archive files are blocked for safety.</span>
    </div>
  );
}

export function ImageUploadControl({ contract, value, onChange }: ControlBodyProps) {
  const cfg = contract.upload ?? { camera: true, accept: 'image/*' };
  const controlled = onChange !== undefined;
  const controlledSrc = controlled ? str(value ?? contract.value) : '';
  const [urls, setUrls] = useState<string[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [cam, setCam] = useState(false);
  const [camError, setCamError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const disabled = contract.readOnly;

  const stopCam = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };
  useEffect(() => () => stopCam(), []); // stop the camera on unmount

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const r = screen(e.target.files);
    setBlocked(r.blocked);
    if (controlled) {
      const first = r.ok[0];
      if (first) void toDataUrl(first).then((d) => onChange(d)).catch(() => undefined);
      return;
    }
    setUrls(r.ok.map((f) => URL.createObjectURL(f)));
  };

  // Open the device camera (live) — desktop & mobile — via getUserMedia. The `capture`
  // file-input only opens the camera on mobile; this opens it everywhere.
  const openCamera = async () => {
    setCamError('');
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.getUserMedia) { setCamError('Camera not available on this device/browser.'); return; }
    try {
      const stream = await md.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = stream;
      setCam(true);
      // attach after the <video> mounts
      setTimeout(() => { if (videoRef.current) { videoRef.current.srcObject = stream; void videoRef.current.play(); } }, 0);
    } catch {
      setCamError('Could not access the camera (permission denied?).');
    }
  };
  const capture = () => {
    const v = videoRef.current;
    if (!v) return;
    const max = 256;
    const scale = Math.min(1, max / Math.max(v.videoWidth || max, v.videoHeight || max));
    const c = document.createElement('canvas');
    c.width = Math.round((v.videoWidth || max) * scale);
    c.height = Math.round((v.videoHeight || max) * scale);
    c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.82);
    stopCam(); setCam(false);
    if (controlled) onChange(dataUrl); else setUrls((u) => [...u, dataUrl]);
  };
  const cancelCam = () => { stopCam(); setCam(false); };

  const previews = controlled ? (controlledSrc ? [controlledSrc] : []) : urls;

  if (cam) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 360 }}>
        <video ref={videoRef} playsInline muted style={{ width: '100%', borderRadius: 12, background: '#000', aspectRatio: '4/3', objectFit: 'cover' }} />
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={capture}><Icon name="camera" size={16} color="#fff" /> Capture</button>
          <button type="button" className="anv-btn" onClick={cancelCam}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {previews.length ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {previews.map((u, i) => (
            <img key={i} src={u} alt={`preview ${i + 1}`} style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 10, border: `1px solid ${colors.neutral200}` }} />
          ))}
          {controlled && controlledSrc && !disabled ? (
            <button type="button" className="anv-btn" onClick={() => onChange('')}>Remove</button>
          ) : null}
        </div>
      ) : null}
      {/* Upload / capture actions are hidden in read-only mode — show the photo only. */}
      {!disabled ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <label className="anv-btn" style={{ cursor: 'pointer' }}>
            <Icon name="image" size={16} color={colors.neutral700} /> {controlled && controlledSrc ? 'Change image' : `Choose image${!controlled && cfg.multiple !== false ? 's' : ''}`}
            <input type="file" accept={cfg.accept ?? 'image/*'} multiple={!controlled && cfg.multiple !== false}
              aria-label={contract.label} style={{ display: 'none' }} onChange={onPick} />
          </label>
          {cfg.camera ? (
            <button type="button" className="anv-btn" onClick={() => void openCamera()}>
              <Icon name="camera" size={16} color={colors.blue600} /> Take photo
            </button>
          ) : null}
        </div>
      ) : (previews.length ? null : <span style={{ fontSize: 12.5, color: colors.neutral500 }}>No photo</span>)}
      {camError ? <span style={{ fontSize: 12.5, color: colors.red600 }}>{camError}</span> : null}
      {blocked.length ? (
        <span style={{ fontSize: 12.5, color: colors.red600, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Icon name="block" size={13} color={colors.red600} /> {blocked[0]}
        </span>
      ) : null}
    </div>
  );
}

// Document upload — multi-file, controlled. Reads picked files to base64 and emits the list
// via onChange so the host can persist them (e.g. POST to the records API). Dangerous types
// are blocked centrally; images/PDF by default. Used by the capture forms so the file picker
// is a library control, not a raw <input>.
export interface PickedDoc { name: string; mime: string; size: number; dataBase64: string }
const DOC_MAX = 8 * 1024 * 1024;
function readDoc(file: File): Promise<PickedDoc> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const res = String(r.result);
      resolve({ name: file.name, mime: file.type || 'application/octet-stream', size: file.size, dataBase64: res.slice(res.indexOf(',') + 1) });
    };
    r.onerror = () => reject(new Error('read failed'));
    r.readAsDataURL(file);
  });
}
export function DocumentUploadControl({ value = [], onChange, accept = 'image/*,application/pdf', label = 'documents', disabled }: {
  value?: PickedDoc[]; onChange?: (docs: PickedDoc[]) => void; accept?: string; label?: string; disabled?: boolean;
}) {
  const [err, setErr] = useState('');
  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErr('');
    const next: PickedDoc[] = [];
    for (const f of Array.from(e.target.files ?? [])) {
      if (isBlockedFile(f.name)) { setErr(blockedReason(f.name)); continue; }
      if (f.size > DOC_MAX) { setErr(`${f.name}: too large (max 8 MB)`); continue; }
      try { next.push(await readDoc(f)); } catch { setErr(`Could not read ${f.name}`); }
    }
    if (next.length && onChange) onChange([...value, ...next]);
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div>
        <label className="anv-btn" style={{ cursor: disabled ? 'default' : 'pointer' }}>
          <Icon name="upload" size={16} color={colors.neutral700} /> Upload {label}
          <input type="file" accept={accept} multiple aria-label={`Upload ${label}`} disabled={disabled} style={{ display: 'none' }} onChange={onPick} />
        </label>
      </div>
      {value.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {value.map((f, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: colors.neutral700, background: '#F4F7FF', borderRadius: 9, padding: '6px 10px' }}>
              <Icon name="image" size={14} color={colors.blue600} />
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
              <span style={{ color: colors.neutral500 }}>{Math.round(f.size / 1024)} KB</span>
              <button type="button" className="anv-btn" onClick={() => onChange?.(value.filter((_, j) => j !== i))} aria-label="Remove"><Icon name="close" size={12} /></button>
            </div>
          ))}
        </div>
      ) : null}
      {err ? <span style={{ fontSize: 12.5, color: colors.red600 }}>{err}</span> : null}
    </div>
  );
}

// Address: the universal address control. An address is a REFERENCED ENTITY — the
// control's stored value is a stable unique address id (the key); the visible text
// (line1, city, postcode…) is only the display. This keeps field-level encryption /
// updates working on a stable handle and lets one physical address de-duplicate
// across a circle. Three states:
//   • search   — type-ahead search; each result carries its address id; manual escape.
//   • selected — read-only summary card (formatted lines + 📍 + hidden-key chip +
//                verified badge + Change / Show-on-map). Shown whenever a key is set.
//   • manual   — structured fields for not-found / override; on save keeps/mints an id.
// The postcode label follows the field's jurisdiction.
const POSTAL_LABEL: Record<string, string> = { IN: 'PIN code', UK: 'Postcode', US: 'ZIP code' };

// Which structured fields to show per jurisdiction, in order. `user` fields (flat, landmark) are what
// the resident adds — no map database holds them. The rest are GOOGLE-populated and locked once
// filled (so a verified value can't be accidentally overwritten); an EMPTY map field stays editable.
type AddrFieldDef = { key: keyof AddressValue; label: string; user?: boolean; full?: boolean };
function addrFieldsFor(code: string): AddrFieldDef[] {
  // Each jurisdiction shows only the fields it actually uses, with native labels — UK uses
  // County (no State); US uses City/State/ZIP (no district/area/building); India is the fullest.
  const street: AddrFieldDef = { key: 'line1', label: code === 'US' ? 'Street address' : code === 'UK' ? 'Street' : 'Street / road', full: true };
  const city: AddrFieldDef = { key: 'city', label: code === 'UK' ? 'Town / city' : 'City' };
  const postcode: AddrFieldDef = { key: 'postcode', label: POSTAL_LABEL[code] ?? 'Postal code' };
  const landmark: AddrFieldDef = { key: 'landmark', label: 'Landmark (optional)', user: true };
  if (code === 'US') return [
    { key: 'flat', label: 'Apt / Suite / Unit (optional)', user: true },
    street, city, { key: 'state', label: 'State' }, postcode,
  ];
  if (code === 'UK') return [
    { key: 'flat', label: 'Flat / unit (optional)', user: true },
    { key: 'building', label: 'Building / estate (optional)' },
    street, city, { key: 'district', label: 'County' }, postcode, landmark,
  ];
  return [ // India + default — the fullest set
    { key: 'flat', label: 'Flat / Door / Plot no.', user: true },
    { key: 'building', label: 'Building / apartment / society' },
    street, { key: 'line2', label: 'Area / locality' }, { key: 'city', label: 'City / town' },
    { key: 'district', label: 'District' }, { key: 'state', label: 'State' }, postcode, landmark,
  ];
}

interface AddressValue {
  id: string; // unique address key — this is what the field stores
  // Flat/door/plot + landmark are user-entered (no map database has them); building is the named
  // apartment/society (Google `name`); the rest come from the lookup/map. line1 = street; line2 = area.
  flat?: string; building?: string; landmark?: string;
  line1: string; line2: string; city: string; district: string; state: string; postcode: string;
  verified?: boolean;
  provider?: string; // which lookup API produced it (saved with the address)
  placeId?: string; // Google Places prediction key (resolved to a full address on select)
  latitude?: number; longitude?: number; // map pin coordinates (saved with the address)
  label?: string; // provider's human summary — used to render a prediction before it's resolved
}
const EMPTY_ADDR: AddressValue = { id: '', flat: '', building: '', landmark: '', line1: '', line2: '', city: '', district: '', state: '', postcode: '' };
const formatAddr = (a: AddressValue): string =>
  [[a.flat, a.building].filter(Boolean).join(', '), a.line1, a.line2, [a.city, a.district].filter(Boolean).join(', '), [a.state, a.postcode].filter(Boolean).join(' '), a.landmark ? `Landmark: ${a.landmark}` : ''].filter(Boolean).join('\n');
// Deterministic, unique address id from its content (so the same physical address dedupes to
// one stored key). The provider's own id is preferred when supplied. Flat no. distinguishes two
// homes in the same building, so it's part of the key.
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
function addrIdFrom(a: { flat?: string; line1?: string; city?: string; postcode?: string; country?: string }): string {
  const parts = [a.country, a.postcode, a.flat, a.line1 || a.city].map((x) => slug(String(x ?? ''))).filter(Boolean);
  return `addr_${parts.join('_') || 'new'}`;
}
// Map a provider result (per-country API) into the control's stored shape, minting a unique id.
function fromResult(r: AddressSearchResult): AddressValue {
  const postcode = r.postcode ?? r.pinCode ?? r.zip ?? '';
  return {
    id: r.id || addrIdFrom({ line1: r.line1 ?? '', city: r.city ?? '', postcode, country: r.country ?? '' }),
    building: r.building ?? '',
    line1: r.line1 ?? '', line2: r.line2 ?? '',
    city: r.city ?? r.locality ?? '', district: r.district ?? r.county ?? '',
    state: r.state ?? '', postcode,
    verified: true,
    ...(r.label ? { label: r.label } : {}),
    ...(r.provider ? { provider: r.provider } : {}),
    ...(r.placeId ? { placeId: r.placeId } : {}),
    ...(r.latitude != null ? { latitude: r.latitude } : {}),
    ...(r.longitude != null ? { longitude: r.longitude } : {}),
  };
}
// A point chosen on the map → the control's stored shape (minting a unique id, marked verified).
function fromPicked(p: PickedAddress): AddressValue {
  return {
    id: addrIdFrom({ line1: p.line1, city: p.city, postcode: p.postcode, ...(p.country ? { country: p.country } : {}) }),
    building: p.building ?? '',
    line1: p.line1, line2: p.line2, city: p.city, district: p.district, state: p.state, postcode: p.postcode,
    verified: true, provider: 'google-map',
    ...(p.latitude != null ? { latitude: p.latitude } : {}),
    ...(p.longitude != null ? { longitude: p.longitude } : {}),
  };
}

// Parse a controlled value: a full structured address is stored as JSON; a bare string is
// treated as the address key only.
function parseAddrValue(v: unknown): AddressValue | null {
  if (v == null || v === '') return null;
  if (typeof v === 'string') {
    if (v.startsWith('{')) {
      try {
        const o = JSON.parse(v) as Partial<AddressValue>;
        return { ...EMPTY_ADDR, ...o, id: o.id ?? '' };
      } catch { /* fall through to key */ }
    }
    return { ...EMPTY_ADDR, id: v };
  }
  return null;
}

export function AddressControl({ contract, value, onChange }: ControlBodyProps) {
  const disabled = contract.readOnly;
  const controlled = onChange !== undefined;
  // Manual-entry fallback is centrally governed per jurisdiction (true: IN; false: UK/US).
  const allowManual = contract.addressConfig?.allowManualEntry ?? true;
  // Seed: controlled value (JSON/key) wins; else the contract key.
  const seeded = parseAddrValue(controlled ? value : contract.value);
  const seedKey = seeded?.id ?? (contract.value == null ? '' : String(contract.value));
  const [mode, setMode] = useState<'search' | 'manual' | 'selected'>(seedKey ? 'selected' : 'search');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AddressValue[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [hover, setHover] = useState(-1);
  const [addr, setAddr] = useState<AddressValue>(seeded ?? EMPTY_ADDR);
  const [mapCfg, setMapCfg] = useState<{ configured: boolean; key?: string } | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [resolving, setResolving] = useState(false);
  const mapFetched = useRef(false);
  // Controlled fields persist the FULL structured address (JSON) so a saved profile keeps
  // the readable lines, not just an opaque key.
  const emit = (a: AddressValue) => { if (controlled) onChange(JSON.stringify(a)); };

  // Discover (once) whether an interactive map is configured for this region — drives the
  // OPTIONAL "Pick on map" button. No map key ⇒ the button is simply not shown.
  useEffect(() => {
    if (mapFetched.current || !contract.onAddressMapConfig) return;
    mapFetched.current = true;
    contract.onAddressMapConfig().then(setMapCfg).catch(() => undefined);
  }, []);
  const mapKey = mapCfg?.configured ? mapCfg.key : undefined;

  // Real lookup via the host-provided per-country API hook (UK postcodes.io, IN/US Google,
  // routed to the caller's country fabric). No hard-coded results: when the hook is absent the
  // control shows a not-configured state instead of fake data.
  const lookupConfigured = typeof contract.onAddressSearch === 'function';
  const runSearch = async () => {
    const term = query.trim();
    if (!term || !contract.onAddressSearch) { setResults([]); return; }
    setSearching(true);
    try {
      const found = await contract.onAddressSearch(term);
      setResults(found.map(fromResult));
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  };
  // Select a search result. A lightweight Google prediction (placeId, no structured fields yet) is
  // resolved to its FULL address first, so the form fills in completely.
  const select = async (a: AddressValue) => {
    let full = a;
    if (a.placeId && contract.onAddressResolve && !a.city && !a.line1) {
      setResolving(true);
      try { const r = await contract.onAddressResolve(a.placeId); if (r) full = fromResult(r); }
      catch { /* fall back to the prediction as-is */ } finally { setResolving(false); }
    }
    // Land in the editable form so the user can add the flat/door/plot no. + landmark that no map
    // database has — Google's building/street/area/city/PIN are pre-filled and verified.
    setAddr(full); setResults(null); setMode('manual'); emit(full);
  };
  const pickFromMap = (p: PickedAddress) => { const v = fromPicked(p); setAddr(v); setResults(null); setMode('manual'); setMapOpen(false); emit(v); };
  const mapInitial = addr.latitude != null && addr.longitude != null ? { lat: addr.latitude, lng: addr.longitude } : null;
  const mapPicker = mapOpen && mapKey ? (
    <GoogleAddressPicker apiKey={mapKey} region={contract.jurisdiction.code} initial={mapInitial} onClose={() => setMapOpen(false)} onPick={pickFromMap} />
  ) : null;
  const set = (k: keyof AddressValue) => (e: React.ChangeEvent<HTMLInputElement>) => setAddr((a) => ({ ...a, [k]: e.target.value }));
  const saveManual = () => {
    // Keep the lookup's verified/provider status (the flat/landmark the user adds doesn't un-verify
    // the Google-resolved building/street/area). Re-mint the id so the flat distinguishes the home.
    const next: AddressValue = { ...addr, id: addrIdFrom(addr), verified: addr.verified ?? false, provider: addr.provider ?? 'manual' };
    setAddr(next); setMode('selected'); emit(next);
  };

  // hidden input carries the KEY (unique address id) for form submission / field updates.
  const keyInput = (
    <input type="hidden" name={contract.binding.fieldId} value={mode === 'selected' ? (addr.id || seedKey) : ''} readOnly />
  );

  // --- SELECTED: read-only summary card; value = key, text = display. ---
  if (mode === 'selected') {
    const display = addr.id ? formatAddr(addr) : contract.displayValue;
    const key = addr.id || seedKey;
    const verified = addr.id ? addr.verified : contract.verificationState === 'verified';
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {keyInput}
        <div className="anv-card" style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <Icon name="place" size={20} color={colors.blue600} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, lineHeight: 1.45, whiteSpace: 'pre-line', color: colors.neutral900 }}>{display}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <span title="Stored value (unique address key)" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontFamily: 'var(--anvaya-mono, monospace)', color: colors.neutral500, background: '#F1F2F5', borderRadius: 6, padding: '2px 7px' }}>
                <Icon name="lock" size={11} color={colors.neutral500} /> {key || '—'}
              </span>
              {verified ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: colors.green600, fontWeight: 600 }}>
                  <Icon name="shield-check" size={13} color={colors.green600} /> Verified
                </span>
              ) : null}
              {addr.provider && addr.provider !== 'manual' ? (
                <span style={{ fontSize: 11, color: colors.neutral500 }}>via {addr.provider}</span>
              ) : null}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="anv-btn" onClick={() => setMode('manual')} disabled={disabled}>
            <Icon name="edit" size={14} color={colors.neutral700} /> Edit details
          </button>
          <button type="button" className="anv-btn" onClick={() => { setResults(null); setMode('search'); }} disabled={disabled}>
            <Icon name="search" size={14} color={colors.neutral700} /> New search
          </button>
          {mapKey && (
            <button type="button" className="anv-btn" onClick={() => setMapOpen(true)} disabled={disabled}>
              <Icon name="place" size={15} color={colors.blue600} /> Pick on map
            </button>
          )}
        </div>
        {mapPicker}
      </div>
    );
  }

  // --- SEARCH: type-ahead; each result carries its id; manual escape. ---
  if (mode === 'search') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {keyInput}
        {/* Search field with an inline leading icon + a primary action when there's a query. */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', display: 'flex' }}>
              <Icon name="search" size={16} color={colors.neutral500} />
            </span>
            <input className="anv-input" aria-label="Search address" placeholder={contract.jurisdiction.code === 'UK' ? 'Postcode or street…' : 'Search address…'} value={query} disabled={disabled || !lookupConfigured}
              onChange={(e) => { setQuery(e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void runSearch(); } }} style={{ width: '100%', paddingLeft: 36 }} />
          </div>
          <button type="button" className={query.trim() ? 'anv-btn anv-btn-primary' : 'anv-btn'} style={query.trim() ? { border: 'none' } : undefined} onClick={() => void runSearch()} disabled={disabled || searching || !lookupConfigured}>
            {searching ? 'Searching…' : 'Search'}
          </button>
          {mapKey && (
            <button type="button" className="anv-btn" onClick={() => setMapOpen(true)} disabled={disabled} title="Find and pin the address on a map">
              <Icon name="place" size={15} color={colors.blue600} /> Map
            </button>
          )}
        </div>
        {resolving && <div style={{ fontSize: 12.5, color: colors.neutral500 }}>Getting the full address…</div>}
        {!lookupConfigured ? (
          <div style={{ padding: '10px 12px', background: '#FFF7E6', border: '1px solid #FFE2A8', borderRadius: 10, fontSize: 12.5, color: '#9A6700' }}>
            Address lookup isn&apos;t configured for this region yet. {allowManual ? 'Enter the address manually below.' : 'Please try again later.'}
          </div>
        ) : null}
        {results !== null ? (
          results.length === 0 ? (
            <div style={{ padding: '12px 14px', background: '#F8F9FB', border: `1px solid ${colors.neutral100}`, borderRadius: 12, fontSize: 13, color: colors.neutral600 }}>
              {searching ? 'Searching…' : 'No matches found.'} {allowManual ? 'You can enter the address manually.' : 'Refine your search.'}
            </div>
          ) : (
          <div style={{ border: `1px solid ${colors.neutral100}`, borderRadius: 14, overflow: 'hidden', background: '#fff', boxShadow: '0 1px 2px rgba(16,24,40,.04)' }}>
            <div style={{ padding: '8px 14px', fontSize: 11.5, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: colors.neutral500, background: '#FAFBFC', borderBottom: `1px solid ${colors.neutral100}` }}>
              {results.length} address{results.length === 1 ? '' : 'es'} found
            </div>
            <div style={{ maxHeight: 320, overflowY: 'auto' }}>
              {results.map((r, i) => {
                const primary = r.building || [r.line1, r.line2].filter(Boolean).join(', ') || r.city || r.postcode || r.label;
                const secondary = (r.building || r.line1) ? [r.line1, r.line2, r.city, r.district, r.state, r.postcode].filter(Boolean).join(', ') : '';
                return (
                  <button key={r.id || i} type="button" onClick={() => void select(r)} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(-1)} onFocus={() => setHover(i)} onBlur={() => setHover(-1)}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', padding: '11px 14px', border: 'none', borderBottom: i < results.length - 1 ? `1px solid ${colors.neutral100}` : 'none', background: hover === i ? '#F0F6FF' : '#fff', cursor: 'pointer', transition: 'background .12s' }}>
                    <span style={{ flexShrink: 0, width: 30, height: 30, borderRadius: '50%', background: hover === i ? '#E0EDFF' : '#F1F4F9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="place" size={15} color={colors.blue600} />
                    </span>
                    <span style={{ minWidth: 0, lineHeight: 1.35 }}>
                      <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, color: colors.neutral900, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{primary}</span>
                      {secondary ? <span style={{ display: 'block', fontSize: 12, color: colors.neutral500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{secondary}</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>
            {allowManual ? (
              <button type="button" onClick={() => { setAddr(EMPTY_ADDR); setMode('manual'); }}
                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '11px 14px', border: 'none', borderTop: `1px solid ${colors.neutral100}`, background: '#FAFBFC', cursor: 'pointer', fontSize: 12.5, color: colors.blue600, fontWeight: 600 }}>
                Can&apos;t find it? Enter the address manually →
              </button>
            ) : (
              <div style={{ padding: '11px 14px', borderTop: `1px solid ${colors.neutral100}`, background: '#FAFBFC', fontSize: 12, color: colors.neutral500 }}>
                Can&apos;t find it? Refine your search — manual entry isn&apos;t available here.
              </div>
            )}
          </div>
          )
        ) : null}
        {mapPicker}
      </div>
    );
  }

  // --- MANUAL / COMPLETE: full structured fields (incl. flat/door/plot, building, landmark that no
  // map database holds). Reached after a lookup/map pick (pre-filled + verified) or via manual entry.
  const verifiedFromLookup = !!(addr.verified && (addr.line1 || addr.city || addr.building));
  // A verified field (from the per-country lookup OR a map pick) is LOCKED so the authoritative
  // address can't be accidentally overwritten — the user only adds flat/door/plot + landmark. The
  // SOURCE label reflects where it came from: a map pin says "from map", a provider lookup (UK Ideal
  // Postcodes, IN/US Google Places, etc.) says "verified".
  const fromMap = addr.provider === 'google-map';
  const lockNote = fromMap ? 'from map' : 'verified';
  const labelStyle: React.CSSProperties = { fontSize: 11.5, fontWeight: 700, color: colors.neutral600, marginBottom: 3, display: 'block' };
  const fieldCol = (label: string, node: React.ReactNode, locked = false) => (
    <label style={{ display: 'block' }}>
      <span style={labelStyle}>{label}{locked ? <span style={{ marginLeft: 6, fontWeight: 600, color: '#98A2B3' }}>· {lockNote} 🔒</span> : null}</span>
      {node}
    </label>
  );
  const inp = (k: keyof AddressValue, placeholder: string, locked = false) => (
    <input className="anv-input" aria-label={placeholder} placeholder={placeholder} value={(addr[k] as string) ?? ''} onChange={set(k)}
      disabled={disabled} readOnly={locked} title={locked ? `Filled from the ${fromMap ? 'map' : 'address lookup'} — verified. ${fromMap ? 'Re-pick on the map' : 'Search again'} to change it.` : undefined}
      style={{ width: '100%', ...(locked ? { background: '#F2F4F7', color: colors.neutral600, cursor: 'not-allowed' } : {}) }} />
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {keyInput}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13, color: colors.neutral900 }}>Complete the address</strong>
        {verifiedFromLookup && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: colors.green600, fontWeight: 600 }}>
            <Icon name="shield-check" size={12} color={colors.green600} /> location verified
          </span>
        )}
        {mapKey && (
          <button type="button" className="anv-btn" style={{ marginLeft: 'auto' }} onClick={() => setMapOpen(true)} disabled={disabled}>
            <Icon name="place" size={14} color={colors.blue600} /> {verifiedFromLookup ? 'Re-pick on map' : 'Pick on map'}
          </button>
        )}
      </div>
      <p style={{ margin: 0, fontSize: 12, color: colors.neutral500 }}>
        {verifiedFromLookup
          ? `Verified fields are locked to keep the address accurate — just add your flat / door / plot number and any landmark. To change a locked field, ${fromMap ? 're-pick it on the map' : 'search again'}.`
          : 'Enter the address. Add the flat / door / plot number and any landmark — maps don’t hold these.'}
      </p>
      {mapPicker}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {addrFieldsFor(contract.jurisdiction.code).map((f) => {
          const val = ((addr[f.key] as string) ?? '').trim();
          // Lock a lookup/map-populated field that already has a value (all countries); user fields
          // (flat/landmark) and empty fields stay editable so the resident can complete the address.
          const locked = !f.user && verifiedFromLookup && !!val;
          return (
            <div key={f.key} style={f.full ? { gridColumn: '1 / -1' } : undefined}>
              {fieldCol(f.label, inp(f.key, f.label, locked), locked)}
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="anv-btn anv-btn-primary" onClick={saveManual} disabled={disabled}>Save address</button>
        <button type="button" className="anv-btn" onClick={() => setMode('search')} disabled={disabled}>Back to search</button>
      </div>
    </div>
  );
}
