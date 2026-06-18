'use client';

// Metadata-driven input controls (render bodies; chrome comes from FieldShell).
// Sleek, iOS-grade styling via the shared `anv-*` classes injected by ThemeProvider.
// All read from the ControlContract — nothing hard-coded per field.

import { useId } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { colors } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

export interface ControlBodyProps {
  contract: ControlContract;
}

// --- Date: separate Day / Month / Year boxes with a year SELECT — unambiguous and
// country-safe (order follows the field's date format; default DD/MM/YYYY). ---
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function DateFieldControl({ contract }: ControlBodyProps) {
  const fmt = (contract.formatting.dateFormat ?? 'DD/MM/YYYY').toUpperCase();
  const monthFirst = fmt.startsWith('MM');
  const disabled = contract.readOnly;
  const thisYear = new Date().getFullYear();
  const years: number[] = [];
  for (let y = thisYear + 5; y >= 1900; y--) years.push(y);

  const day = (
    <select aria-label="Day" disabled={disabled} className="anv-input" style={{ flex: '0 0 76px', width: 76 }} defaultValue="">
      <option value="" disabled>DD</option>
      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
        <option key={d} value={d}>{String(d).padStart(2, '0')}</option>
      ))}
    </select>
  );
  const month = (
    <select aria-label="Month" disabled={disabled} className="anv-input" style={{ flex: '0 0 92px', width: 92 }} defaultValue="">
      <option value="" disabled>MM</option>
      {MONTHS.map((m, i) => (
        <option key={m} value={i + 1}>{m}</option>
      ))}
    </select>
  );
  const year = (
    <select aria-label="Year" disabled={disabled} className="anv-input" style={{ flex: '0 0 100px', width: 100 }} defaultValue="">
      <option value="" disabled>YYYY</option>
      {years.map((y) => (
        <option key={y} value={y}>{y}</option>
      ))}
    </select>
  );

  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <Icon name="calendar" size={18} color={colors.neutral500} title="Date" />
      {monthFirst ? (<>{month}{day}{year}</>) : (<>{day}{month}{year}</>)}
    </div>
  );
}

// --- Dropdown (single select) from contract.options, with a chevron. ---
export function DropdownControl({ contract }: ControlBodyProps) {
  const opts = contract.options ?? [];
  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <select aria-label={contract.label} disabled={contract.readOnly} className="anv-select" defaultValue={String(contract.value ?? '')}>
        <option value="" disabled>Select…</option>
        {opts.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
        <Icon name="expand_more" size={18} color={colors.neutral500} />
      </span>
    </div>
  );
}

// --- Checkbox / toggle → an iOS-style switch. ---
export function CheckboxControl({ contract }: ControlBodyProps) {
  const checked = contract.value === true || contract.value === 'true';
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 14, color: colors.neutral900 }}>
      <span className="anv-switch">
        <input type="checkbox" defaultChecked={checked} disabled={contract.readOnly} aria-label={contract.label} />
        <span className="track" />
        <span className="knob" />
      </span>
      {contract.displayValue || (checked ? 'Yes' : 'No')}
    </label>
  );
}

// --- Radio group from contract.options. ---
export function RadioGroupControl({ contract }: ControlBodyProps) {
  const name = useId();
  const opts = contract.options ?? [];
  return (
    <div role="radiogroup" aria-label={contract.label} style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
      {opts.map((o) => (
        <label key={o.value} className="anv-radio">
          <input type="radio" name={name} value={o.value} defaultChecked={String(contract.value ?? '') === o.value} disabled={contract.readOnly} />
          {o.label}
        </label>
      ))}
    </div>
  );
}
