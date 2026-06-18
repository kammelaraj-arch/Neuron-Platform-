'use client';

// File / image upload and address (search + manual override + GPS) controls.
// Sleek, iOS-grade styling via the shared `anv-*` classes (ThemeProvider injects them).

import { useState } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { colors } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

export interface ControlBodyProps {
  contract: ControlContract;
}

export function FileUploadControl({ contract }: ControlBodyProps) {
  const [name, setName] = useState<string>('');
  return (
    <label className="anv-drop">
      <Icon name="upload" size={20} color={colors.neutral500} />
      <span>{name || 'Choose a file to upload…'}</span>
      <input type="file" aria-label={contract.label} disabled={contract.readOnly} style={{ display: 'none' }}
        onChange={(e) => setName(e.target.files?.[0]?.name ?? '')} />
    </label>
  );
}

export function ImageUploadControl({ contract }: ControlBodyProps) {
  const [url, setUrl] = useState<string>('');
  return (
    <label className="anv-drop" style={{ flexDirection: 'column', alignItems: 'stretch', textAlign: 'center' }}>
      {url ? (
        <img src={url} alt="preview" style={{ maxHeight: 130, objectFit: 'contain', borderRadius: 8 }} />
      ) : (
        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="image" size={22} color={colors.neutral500} />
          Choose an image…
        </span>
      )}
      <input type="file" accept="image/*" aria-label={contract.label} disabled={contract.readOnly} style={{ display: 'none' }}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) setUrl(URL.createObjectURL(f)); }} />
    </label>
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

export function AddressControl({ contract }: ControlBodyProps) {
  const disabled = contract.readOnly;
  const postcodeLabel = POSTAL_LABEL[contract.jurisdiction.code] ?? 'Postal code';
  // Manual-entry fallback is centrally governed per jurisdiction (true: IN; false: UK/US).
  const allowManual = contract.addressConfig?.allowManualEntry ?? true;
  // Seed from the contract: the key is contract.value, the text is contract.displayValue.
  const seedKey = contract.value == null ? '' : String(contract.value);
  const [mode, setMode] = useState<'search' | 'manual' | 'selected'>(seedKey ? 'selected' : 'search');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AddressValue[] | null>(null);
  const [addr, setAddr] = useState<AddressValue>(EMPTY_ADDR);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const runSearch = () => setResults(query.trim() ? DEMO_RESULTS : []);
  const select = (a: AddressValue) => { setAddr(a); setResults(null); setMode('selected'); };
  function showOnMap() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setGps({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }); setBusy(false); },
      () => setBusy(false), { enableHighAccuracy: true, timeout: 8000 },
    );
  }
  const set = (k: keyof AddressValue) => (e: React.ChangeEvent<HTMLInputElement>) => setAddr((a) => ({ ...a, [k]: e.target.value }));
  const saveManual = () => { setAddr((a) => ({ ...a, id: a.id || mintAddrId(a), verified: false })); setMode('selected'); };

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
          <button type="button" className="anv-btn" onClick={showOnMap} disabled={disabled || busy}>
            <Icon name="place" size={15} color={colors.blue600} /> Show on map
          </button>
        </div>
        {gps ? <span style={{ fontSize: 12, color: colors.neutral500 }}>GPS: {gps.lat}, {gps.lng}</span> : null}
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
