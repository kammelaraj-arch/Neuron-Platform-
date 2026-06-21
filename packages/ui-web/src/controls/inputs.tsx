'use client';

// Metadata-driven input controls (render bodies; chrome comes from FieldShell).
// Sleek, modern styling via the shared `anv-*` classes injected by ThemeProvider.
// Controls are CONTROLLED when an `onChange` is supplied (forms that collect values),
// and fall back to uncontrolled `defaultValue` otherwise (the read-only gallery).
// Everything reads from the ControlContract — nothing hard-coded per field.

import { useId } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { colors } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

export interface ControlBodyProps {
  contract: ControlContract;
  /** Current value for controlled use. */
  value?: unknown;
  /** Change handler — when present the control is controlled. */
  onChange?: (value: unknown) => void;
}

const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));

// --- Single-line text: the everyday input (sleek anv-input). Controlled when an
// onChange is supplied; otherwise an uncontrolled display. Numeric fields (decimal/
// integer formatting from the contract) render a number input.
export function TextControl({ contract, value, onChange }: ControlBodyProps) {
  const controlled = onChange !== undefined;
  // Currency/decimal fields carry decimalPlaces in their formatting → numeric input.
  const isNumeric = contract.formatting?.decimalPlaces !== undefined;
  return (
    <input
      type={isNumeric ? 'number' : 'text'}
      aria-label={contract.label}
      disabled={contract.readOnly}
      className="anv-input"
      {...(controlled ? { value: str(value ?? contract.value), onChange: (e) => onChange(e.target.value) } : { defaultValue: str(contract.value) })}
    />
  );
}

// --- Phone: a telephone input with a leading phone glyph; inputMode 'tel' for mobile
// keypads. Validation/format come from the contract (jurisdiction-aware regex). ---
export function PhoneControl({ contract, value, onChange }: ControlBodyProps) {
  const controlled = onChange !== undefined;
  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <input
        type="tel"
        inputMode="tel"
        aria-label={contract.label}
        disabled={contract.readOnly}
        className="anv-input"
        style={{ paddingLeft: 38 }}
        {...(controlled ? { value: str(value ?? contract.value), onChange: (e) => onChange(e.target.value) } : { defaultValue: str(contract.value) })}
      />
      <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
        <Icon name="phone" size={16} color={colors.neutral500} title="Phone" />
      </span>
    </div>
  );
}

// --- Email: an email input with a leading mail glyph; inputMode 'email'. ---
export function EmailControl({ contract, value, onChange }: ControlBodyProps) {
  const controlled = onChange !== undefined;
  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <input
        type="email"
        inputMode="email"
        autoCapitalize="none"
        aria-label={contract.label}
        disabled={contract.readOnly}
        className="anv-input"
        style={{ paddingLeft: 38 }}
        {...(controlled ? { value: str(value ?? contract.value), onChange: (e) => onChange(e.target.value) } : { defaultValue: str(contract.value) })}
      />
      <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
        <Icon name="mail" size={16} color={colors.neutral500} title="Email" />
      </span>
    </div>
  );
}

// --- Date: a single, modern native date input (sleek, locale-rendered by the browser).
export function DateFieldControl({ contract, value, onChange }: ControlBodyProps) {
  const controlled = onChange !== undefined;
  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <input
        type="date"
        aria-label={contract.label}
        disabled={contract.readOnly}
        className="anv-input"
        style={{ paddingLeft: 38 }}
        {...(controlled ? { value: str(value ?? contract.value), onChange: (e) => onChange(e.target.value) } : { defaultValue: str(contract.value) })}
      />
      <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
        <Icon name="calendar" size={17} color={colors.neutral500} title="Date" />
      </span>
    </div>
  );
}

// --- Dropdown (single select) from contract.options, with a chevron. ---
export function DropdownControl({ contract, value, onChange }: ControlBodyProps) {
  const opts = contract.options ?? [];
  const controlled = onChange !== undefined;
  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <select
        aria-label={contract.label}
        disabled={contract.readOnly}
        className="anv-select"
        {...(controlled ? { value: str(value ?? contract.value), onChange: (e) => onChange(e.target.value) } : { defaultValue: str(contract.value) })}
      >
        <option value="">Select…</option>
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
export function CheckboxControl({ contract, value, onChange }: ControlBodyProps) {
  const controlled = onChange !== undefined;
  const checked = controlled ? value === true || value === 'true' : contract.value === true || contract.value === 'true';
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 14, color: colors.neutral900 }}>
      <span className="anv-switch">
        <input
          type="checkbox"
          disabled={contract.readOnly}
          aria-label={contract.label}
          {...(controlled ? { checked, onChange: (e) => onChange(e.target.checked) } : { defaultChecked: checked })}
        />
        <span className="track" />
        <span className="knob" />
      </span>
      {contract.displayValue || (checked ? 'Yes' : 'No')}
    </label>
  );
}

// --- Radio group from contract.options. ---
export function RadioGroupControl({ contract, value, onChange }: ControlBodyProps) {
  const name = useId();
  const opts = contract.options ?? [];
  const controlled = onChange !== undefined;
  const current = str(controlled ? value ?? contract.value : contract.value);
  return (
    <div role="radiogroup" aria-label={contract.label} style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
      {opts.map((o) => (
        <label key={o.value} className="anv-radio">
          <input
            type="radio"
            name={name}
            value={o.value}
            disabled={contract.readOnly}
            {...(controlled ? { checked: current === o.value, onChange: () => onChange(o.value) } : { defaultChecked: current === o.value })}
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}
