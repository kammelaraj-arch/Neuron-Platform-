'use client';

// Metadata-driven input controls (render bodies; chrome comes from FieldShell).
// All read from the ControlContract — control type, options, formatting, locale,
// jurisdiction (date order) — nothing hard-coded per field.

import { useId } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { colors } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

const inputStyle: React.CSSProperties = {
  padding: '8px 10px',
  border: `1px solid ${colors.neutral300}`,
  borderRadius: 8,
  fontSize: 14,
  background: '#fff',
  color: colors.neutral900,
};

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
    <select aria-label="Day" disabled={disabled} style={{ ...inputStyle, flex: '0 0 70px' }} defaultValue="">
      <option value="" disabled>DD</option>
      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
        <option key={d} value={d}>{String(d).padStart(2, '0')}</option>
      ))}
    </select>
  );
  const month = (
    <select aria-label="Month" disabled={disabled} style={{ ...inputStyle, flex: '0 0 84px' }} defaultValue="">
      <option value="" disabled>MM</option>
      {MONTHS.map((m, i) => (
        <option key={m} value={i + 1}>{m}</option>
      ))}
    </select>
  );
  const year = (
    <select aria-label="Year" disabled={disabled} style={{ ...inputStyle, flex: '0 0 92px' }} defaultValue="">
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

// --- Dropdown (single select) from contract.options. ---
export function DropdownControl({ contract }: ControlBodyProps) {
  const opts = contract.options ?? [];
  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <select
        aria-label={contract.label}
        disabled={contract.readOnly}
        style={{ ...inputStyle, width: '100%', appearance: 'none', paddingRight: 32 }}
        defaultValue={String(contract.value ?? '')}
      >
        <option value="" disabled>Select…</option>
        {opts.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
        <Icon name="expand_more" size={18} color={colors.neutral500} />
      </span>
    </div>
  );
}

// --- Checkbox / toggle (boolean). ---
export function CheckboxControl({ contract }: ControlBodyProps) {
  const checked = contract.value === true || contract.value === 'true';
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, color: colors.neutral900 }}>
      <input type="checkbox" defaultChecked={checked} disabled={contract.readOnly} />
      {contract.displayValue || (checked ? 'Yes' : 'No')}
    </label>
  );
}

// --- Radio group from contract.options. ---
export function RadioGroupControl({ contract }: ControlBodyProps) {
  const name = useId();
  const opts = contract.options ?? [];
  return (
    <div role="radiogroup" aria-label={contract.label} style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
      {opts.map((o) => (
        <label key={o.value} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, color: colors.neutral900 }}>
          <input type="radio" name={name} value={o.value} defaultChecked={String(contract.value ?? '') === o.value} disabled={contract.readOnly} />
          {o.label}
        </label>
      ))}
    </div>
  );
}
