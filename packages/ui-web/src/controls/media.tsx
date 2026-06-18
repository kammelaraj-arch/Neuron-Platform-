'use client';

// File / image upload and address (search + manual override + GPS) controls.
// Render bodies only — chrome (label/info) comes from FieldShell. Demonstration
// behaviour for picking files / capturing location; persistence is the backend's job.

import { useState } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { colors } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

export interface ControlBodyProps {
  contract: ControlContract;
}

const box: React.CSSProperties = {
  border: `1px dashed ${colors.neutral300}`,
  borderRadius: 8,
  padding: 14,
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  color: colors.neutral600,
  fontSize: 13,
  cursor: 'pointer',
  background: colors.neutral50,
};
const field: React.CSSProperties = {
  padding: '8px 10px',
  border: `1px solid ${colors.neutral300}`,
  borderRadius: 8,
  fontSize: 14,
  background: '#fff',
  color: colors.neutral900,
  width: '100%',
};

export function FileUploadControl({ contract }: ControlBodyProps) {
  const [name, setName] = useState<string>('');
  return (
    <label style={box}>
      <Icon name="upload" size={20} color={colors.neutral500} />
      <span>{name || 'Choose a file to upload…'}</span>
      <input
        type="file"
        aria-label={contract.label}
        disabled={contract.readOnly}
        style={{ display: 'none' }}
        onChange={(e) => setName(e.target.files?.[0]?.name ?? '')}
      />
    </label>
  );
}

export function ImageUploadControl({ contract }: ControlBodyProps) {
  const [url, setUrl] = useState<string>('');
  return (
    <label style={{ ...box, flexDirection: 'column', alignItems: 'stretch', textAlign: 'center' }}>
      {url ? (
        <img src={url} alt="preview" style={{ maxHeight: 120, objectFit: 'contain', borderRadius: 6 }} />
      ) : (
        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="image" size={22} color={colors.neutral500} />
          Choose an image…
        </span>
      )}
      <input
        type="file"
        accept="image/*"
        aria-label={contract.label}
        disabled={contract.readOnly}
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setUrl(URL.createObjectURL(f));
        }}
      />
    </label>
  );
}

// Address: the universal address control. Two states —
//   SEARCH:  search box + Search button + map-pin (search via map); a results list to
//            pick from; "Address not found (click here)" → switch to manual entry.
//   DETAIL:  structured lines (Address line 1/2, City, District/County, State,
//            PIN/postcode) with Change/edit + "show on map" (GPS), all manually
//            overridable. The postcode label follows the field's jurisdiction.
const POSTAL_LABEL: Record<string, string> = { IN: 'PIN code', UK: 'Postcode', US: 'ZIP code' };

interface AddressValue {
  line1: string;
  line2: string;
  city: string;
  district: string;
  state: string;
  postcode: string;
}
const EMPTY_ADDR: AddressValue = { line1: '', line2: '', city: '', district: '', state: '', postcode: '' };

// Demonstration search results (no geocoding backend yet) — clearly a stub.
const DEMO_RESULTS: AddressValue[] = [
  { line1: '12 MG Road', line2: 'Indiranagar', city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', postcode: '560038' },
  { line1: '4 Residency Rd', line2: '', city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', postcode: '560025' },
];

export function AddressControl({ contract }: ControlBodyProps) {
  const disabled = contract.readOnly;
  const postcodeLabel = POSTAL_LABEL[contract.jurisdiction.code] ?? 'Postal code';
  const [mode, setMode] = useState<'search' | 'detail'>('search');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AddressValue[] | null>(null);
  const [addr, setAddr] = useState<AddressValue>(EMPTY_ADDR);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);

  function runSearch() {
    setResults(query.trim() ? DEMO_RESULTS : []);
  }
  function select(a: AddressValue) {
    setAddr(a);
    setMode('detail');
  }
  function showOnMap() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setGps({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }); setBusy(false); },
      () => setBusy(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }
  const set = (k: keyof AddressValue) => (e: React.ChangeEvent<HTMLInputElement>) => setAddr((a) => ({ ...a, [k]: e.target.value }));

  if (mode === 'search') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input aria-label="Search address" placeholder="Search address…" value={query} disabled={disabled}
            onChange={(e) => setQuery(e.target.value)} style={{ ...field, flex: 1 }} />
          <button type="button" onClick={runSearch} disabled={disabled} style={searchBtn}>
            <Icon name="search" size={15} color={colors.neutral700} /> Search
          </button>
          <button type="button" onClick={runSearch} disabled={disabled} title="Search using map to pin point" aria-label="Search on map" style={{ ...searchBtn, padding: 8 }}>
            <Icon name="place" size={18} color={colors.blue600} />
          </button>
        </div>
        {results !== null ? (
          <div style={{ border: `1px solid ${colors.neutral200}`, borderRadius: 8, overflow: 'hidden' }}>
            {results.map((r, i) => (
              <button key={i} type="button" onClick={() => select(r)}
                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', borderBottom: `1px solid ${colors.neutral100}`, background: '#fff', cursor: 'pointer', fontSize: 13.5 }}>
                {[r.line1, r.line2, r.city, r.postcode].filter(Boolean).join(', ')}
              </button>
            ))}
            <button type="button" onClick={() => { setAddr(EMPTY_ADDR); setMode('detail'); }}
              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', background: colors.neutral100, cursor: 'pointer', fontSize: 13, color: colors.neutral700 }}>
              Address not found (click here to enter manually)
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  // DETAIL / manual-override state
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" onClick={showOnMap} disabled={disabled || busy} title="Show location on map" aria-label="Show on map"
          style={{ ...searchBtn, padding: 8 }}>
          <Icon name="place" size={18} color={colors.blue600} />
        </button>
        <button type="button" onClick={() => setMode('search')} disabled={disabled} style={searchBtn}>
          <Icon name="edit" size={14} color={colors.neutral700} /> Change / edit
        </button>
      </div>
      <input aria-label="Address line 1" placeholder="Address line 1" value={addr.line1} onChange={set('line1')} disabled={disabled} style={field} />
      <input aria-label="Address line 2" placeholder="Address line 2" value={addr.line2} onChange={set('line2')} disabled={disabled} style={field} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <input aria-label="City" placeholder="City" value={addr.city} onChange={set('city')} disabled={disabled} style={field} />
        <input aria-label="District / County" placeholder="District / County" value={addr.district} onChange={set('district')} disabled={disabled} style={field} />
        <input aria-label="State" placeholder="State" value={addr.state} onChange={set('state')} disabled={disabled} style={field} />
        <input aria-label={postcodeLabel} placeholder={postcodeLabel} value={addr.postcode} onChange={set('postcode')} disabled={disabled} style={field} />
      </div>
      {gps ? (
        <span style={{ fontSize: 12, color: colors.neutral500 }}>GPS: {gps.lat}, {gps.lng}</span>
      ) : null}
    </div>
  );
}

const searchBtn: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 13,
  padding: '8px 12px',
  borderRadius: 8,
  border: `1px solid ${colors.neutral300}`,
  background: '#fff',
  color: colors.neutral700,
  cursor: 'pointer',
};
