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

// Address: a search box + manual-override fields + GPS capture (stores lat/lng).
export function AddressControl({ contract }: ControlBodyProps) {
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const disabled = contract.readOnly;

  function useMyLocation() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({ lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) });
        setBusy(false);
      },
      () => setBusy(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* Search */}
      <div style={{ position: 'relative' }}>
        <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
          <Icon name="search" size={16} color={colors.neutral500} />
        </span>
        <input aria-label="Search address" placeholder="Search address…" disabled={disabled} style={{ ...field, paddingLeft: 32 }} />
      </div>

      {/* Manual override */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <input aria-label="Address line 1" placeholder="Address line 1" disabled={disabled} style={{ ...field, gridColumn: '1 / -1' }} />
        <input aria-label="City" placeholder="City" disabled={disabled} style={field} />
        <input aria-label="Region / State" placeholder="Region / State" disabled={disabled} style={field} />
        <input aria-label="Postal code" placeholder="Postal code" disabled={disabled} style={field} />
        <input aria-label="Country" placeholder="Country" disabled={disabled} style={field} />
      </div>

      {/* GPS */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={disabled || busy}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, padding: '8px 12px', borderRadius: 8, border: `1px solid ${colors.neutral300}`, background: '#fff', color: colors.neutral700, cursor: 'pointer' }}
        >
          <Icon name="place" size={16} color={colors.blue600} />
          {busy ? 'Locating…' : 'Use my location'}
        </button>
        <input aria-label="Latitude" placeholder="Latitude" value={gps ? String(gps.lat) : ''} readOnly style={{ ...field, width: 130 }} />
        <input aria-label="Longitude" placeholder="Longitude" value={gps ? String(gps.lng) : ''} readOnly style={{ ...field, width: 130 }} />
      </div>
    </div>
  );
}
