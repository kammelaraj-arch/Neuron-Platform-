'use client';

// File / image upload and address (search + manual override + GPS) controls.
// Sleek, iOS-grade styling via the shared `anv-*` classes (ThemeProvider injects them).

import { useState } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { isBlockedFile, blockedReason } from '@anvaya/contracts';
import { colors } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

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
  // Controlled: single avatar value (a data URL) flows via onChange and previews from the
  // value. Uncontrolled: blob previews of the picked files (the read-only gallery).
  const controlledSrc = controlled ? str(value ?? contract.value) : '';
  const [urls, setUrls] = useState<string[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const disabled = contract.readOnly;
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

  const previews = controlled ? (controlledSrc ? [controlledSrc] : []) : urls;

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
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <label className="anv-btn" style={{ cursor: disabled ? 'default' : 'pointer' }}>
          <Icon name="image" size={16} color={colors.neutral700} /> {controlled && controlledSrc ? 'Change image' : `Choose image${!controlled && cfg.multiple !== false ? 's' : ''}`}
          <input type="file" accept={cfg.accept ?? 'image/*'} multiple={!controlled && cfg.multiple !== false}
            aria-label={contract.label} disabled={disabled} style={{ display: 'none' }} onChange={onPick} />
        </label>
        {cfg.camera ? (
          <label className="anv-btn" style={{ cursor: disabled ? 'default' : 'pointer' }}>
            <Icon name="camera" size={16} color={colors.blue600} /> Take photo
            <input type="file" accept="image/*" capture="environment"
              aria-label={`${contract.label} camera`} disabled={disabled} style={{ display: 'none' }} onChange={onPick} />
          </label>
        ) : null}
      </div>
      {blocked.length ? (
        <span style={{ fontSize: 12.5, color: colors.red600, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Icon name="block" size={13} color={colors.red600} /> {blocked[0]}
        </span>
      ) : null}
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

interface AddressValue {
  id: string; // unique address key — this is what the field stores
  line1: string; line2: string; city: string; district: string; state: string; postcode: string;
  verified?: boolean;
}
const EMPTY_ADDR: AddressValue = { id: '', line1: '', line2: '', city: '', district: '', state: '', postcode: '' };
const DEMO_RESULTS: AddressValue[] = [
  { id: 'addr_IN_560038_mg12', line1: '12 MG Road', line2: 'Indiranagar', city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', postcode: '560038', verified: true },
  { id: 'addr_IN_560025_res4', line1: '4 Residency Rd', line2: '', city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', postcode: '560025', verified: true },
];
const formatAddr = (a: AddressValue): string =>
  [[a.line1, a.line2].filter(Boolean).join(', '), [a.city, a.state, a.postcode].filter(Boolean).join(' ')].filter(Boolean).join('\n');
// Mint a stable-ish key for a manually entered address (server would canonicalise/dedupe).
const mintAddrId = (a: AddressValue): string =>
  `addr_${(a.postcode || a.city || 'new').replace(/\s+/g, '').toLowerCase()}_${Math.random().toString(36).slice(2, 7)}`;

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
  const postcodeLabel = POSTAL_LABEL[contract.jurisdiction.code] ?? 'Postal code';
  // Manual-entry fallback is centrally governed per jurisdiction (true: IN; false: UK/US).
  const allowManual = contract.addressConfig?.allowManualEntry ?? true;
  // Seed: controlled value (JSON/key) wins; else the contract key.
  const seeded = parseAddrValue(controlled ? value : contract.value);
  const seedKey = seeded?.id ?? (contract.value == null ? '' : String(contract.value));
  const [mode, setMode] = useState<'search' | 'manual' | 'selected'>(seedKey ? 'selected' : 'search');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AddressValue[] | null>(null);
  const [addr, setAddr] = useState<AddressValue>(seeded ?? EMPTY_ADDR);
  // Controlled fields persist the FULL structured address (JSON) so a saved profile keeps
  // the readable lines, not just an opaque key.
  const emit = (a: AddressValue) => { if (controlled) onChange(JSON.stringify(a)); };

  const runSearch = () => setResults(query.trim() ? DEMO_RESULTS : []);
  const select = (a: AddressValue) => { setAddr(a); setResults(null); setMode('selected'); emit(a); };
  // Open the selected address on a map in a new tab — reliable everywhere (no geolocation
  // permission needed). Uses the structured address, falling back to the display value.
  function showOnMap() {
    if (typeof window === 'undefined') return;
    const q = [addr.line1, addr.line2, addr.city, addr.district, addr.state, addr.postcode].filter(Boolean).join(', ') || contract.displayValue;
    if (!q) return;
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`, '_blank', 'noopener,noreferrer');
  }
  const set = (k: keyof AddressValue) => (e: React.ChangeEvent<HTMLInputElement>) => setAddr((a) => ({ ...a, [k]: e.target.value }));
  const saveManual = () => {
    const next: AddressValue = { ...addr, id: addr.id || mintAddrId(addr), verified: false };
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
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="anv-btn" onClick={() => { setResults(null); setMode('search'); }} disabled={disabled}>
            <Icon name="edit" size={14} color={colors.neutral700} /> Change
          </button>
          <button type="button" className="anv-btn" onClick={showOnMap}>
            <Icon name="place" size={15} color={colors.blue600} /> Show on map
          </button>
        </div>
      </div>
    );
  }

  // --- SEARCH: type-ahead; each result carries its id; manual escape. ---
  if (mode === 'search') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {keyInput}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input className="anv-input" aria-label="Search address" placeholder="Search address…" value={query} disabled={disabled}
            onChange={(e) => { setQuery(e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); runSearch(); } }} style={{ flex: 1 }} />
          <button type="button" className="anv-btn" onClick={runSearch} disabled={disabled}>
            <Icon name="search" size={15} color={colors.neutral700} /> Search
          </button>
          <button type="button" className="anv-btn" onClick={runSearch} disabled={disabled} title="Search using map to pin point" aria-label="Search on map" style={{ padding: 9 }}>
            <Icon name="place" size={18} color={colors.blue600} />
          </button>
        </div>
        {results !== null ? (
          <div className="anv-card" style={{ overflow: 'hidden', boxShadow: 'none' }}>
            {results.map((r) => (
              <button key={r.id} type="button" onClick={() => select(r)}
                style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', padding: '10px 12px', borderBottom: `1px solid ${colors.neutral100}`, background: '#fff', cursor: 'pointer', fontSize: 14 }}>
                <Icon name="place" size={15} color={colors.neutral500} />
                {[r.line1, r.line2, r.city, r.postcode].filter(Boolean).join(', ')}
              </button>
            ))}
            {allowManual ? (
              <button type="button" onClick={() => { setAddr(EMPTY_ADDR); setMode('manual'); }}
                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', background: '#F1F2F5', cursor: 'pointer', fontSize: 13, color: colors.neutral700 }}>
                Address not found (click here to enter manually)
              </button>
            ) : (
              <div style={{ padding: '10px 12px', background: '#F1F2F5', fontSize: 13, color: colors.neutral500 }}>
                Can't find it? Refine your search — manual entry isn't available here.
              </div>
            )}
          </div>
        ) : null}
      </div>
    );
  }

  // --- MANUAL: structured fields; on save keeps/mints an id → selected. ---
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {keyInput}
      <input className="anv-input" aria-label="Address line 1" placeholder="Address line 1" value={addr.line1} onChange={set('line1')} disabled={disabled} />
      <input className="anv-input" aria-label="Address line 2" placeholder="Address line 2" value={addr.line2} onChange={set('line2')} disabled={disabled} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <input className="anv-input" aria-label="City" placeholder="City" value={addr.city} onChange={set('city')} disabled={disabled} />
        <input className="anv-input" aria-label="District / County" placeholder="District / County" value={addr.district} onChange={set('district')} disabled={disabled} />
        <input className="anv-input" aria-label="State" placeholder="State" value={addr.state} onChange={set('state')} disabled={disabled} />
        <input className="anv-input" aria-label={postcodeLabel} placeholder={postcodeLabel} value={addr.postcode} onChange={set('postcode')} disabled={disabled} />
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="anv-btn anv-btn-primary" onClick={saveManual} disabled={disabled}>Save address</button>
        <button type="button" className="anv-btn" onClick={() => setMode('search')} disabled={disabled}>Back to search</button>
      </div>
    </div>
  );
}
