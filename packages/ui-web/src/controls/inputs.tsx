'use client';

// Metadata-driven input controls (render bodies; chrome comes from FieldShell).
// Sleek, modern styling via the shared `anv-*` classes injected by ThemeProvider.
// Controls are CONTROLLED when an `onChange` is supplied (forms that collect values),
// and fall back to uncontrolled `defaultValue` otherwise (the read-only gallery).
// Everything reads from the ControlContract — nothing hard-coded per field.

import { useEffect, useId, useRef, useState } from 'react';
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
      {...(contract.placeholder ? { placeholder: contract.placeholder } : {})}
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
        {...(contract.placeholder ? { placeholder: contract.placeholder } : {})}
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
        {...(contract.placeholder ? { placeholder: contract.placeholder } : {})}
        {...(controlled ? { value: str(value ?? contract.value), onChange: (e) => onChange(e.target.value) } : { defaultValue: str(contract.value) })}
      />
      <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
        <Icon name="mail" size={16} color={colors.neutral500} title="Email" />
      </span>
    </div>
  );
}

// --- Date: the agreed THREE-DROPDOWN date control — day · month (full name) · year.
// Storage is ALWAYS a canonical, unambiguous ISO date (YYYY-MM-DD) regardless of country,
// so saving/editing is identical everywhere; only the read-only DISPLAY is formatted to the
// field's country. The month dropdown shows full month names (January…December) so the date
// is never ambiguous. Controlled when onChange is supplied; otherwise uncontrolled.
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function isoParts(v: string): { y: string; m: string; d: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return match ? { y: match[1] ?? '', m: match[2] ?? '', d: match[3] ?? '' } : { y: '', m: '', d: '' };
}
function daysInMonth(y: string, m: string): number {
  const yy = Number(y) || 2000;
  const mm = Number(m) || 1;
  return new Date(yy, mm, 0).getDate(); // day 0 of next month = last day of this month
}
// Country-formatted display (US: MM/DD/YYYY; UK/IN/others: DD/MM/YYYY). Storage stays ISO.
function formatByCountry(iso: string, code: string): string {
  const { y, m, d } = isoParts(iso);
  if (!y || !m || !d) return iso || '—';
  return code === 'US' ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}

export function DateFieldControl({ contract, value, onChange }: ControlBodyProps) {
  const controlled = onChange !== undefined;
  const incoming = str(controlled ? (value ?? contract.value) : contract.value);
  // Keep the day/month/year as INTERNAL parts so a partial pick (e.g. day only, or
  // day+month) is preserved in the UI. A partial date can't be a valid ISO string, so we'd
  // otherwise emit '' and lose the selection on the next render — making it impossible to
  // build a full date. We only emit a complete ISO date (or '' when incomplete) to onChange.
  const [parts, setParts] = useState(() => isoParts(incoming));
  const compose = (p: { y: string; m: string; d: string }) => (p.y && p.m && p.d ? `${p.y}-${p.m}-${p.d}` : '');
  // Resync from an external value (form load/reset/seeded default) when it differs from ours.
  useEffect(() => {
    if (incoming !== compose(parts)) setParts(isoParts(incoming));
  }, [incoming]);
  const { y, m, d } = parts;
  // Per-field option: also offer a clickable calendar picker (configurable in the fabric).
  const showCalendar = contract.controlOptions?.['calendar'] === true;
  const pickerRef = useRef<HTMLInputElement>(null);

  // Read-only → a country-formatted display (never an empty native control).
  if (contract.readOnly) {
    const isoR = compose(parts) || incoming;
    return <span style={{ color: colors.neutral900 }}>{isoR ? formatByCountry(isoR, contract.jurisdiction.code) : '—'}</span>;
  }

  // Year range: a generous window that covers dates of birth and future expiry dates.
  const thisYear = new Date().getFullYear();
  const years: string[] = [];
  for (let yr = thisYear + 20; yr >= 1900; yr -= 1) years.push(String(yr));
  const maxDay = daysInMonth(y, m);
  const days: string[] = [];
  for (let dd = 1; dd <= maxDay; dd += 1) days.push(String(dd).padStart(2, '0'));

  const emit = (ny: string, nm: string, nd: string) => {
    // Clamp the day to the chosen month/year (e.g. 31 → 30, or Feb 29/28).
    let day = nd;
    if (ny && nm && day) {
      const max = daysInMonth(ny, nm);
      if (Number(day) > max) day = String(max).padStart(2, '0');
    }
    setParts({ y: ny, m: nm, d: day });
    if (controlled) onChange(compose({ y: ny, m: nm, d: day }));
  };

  const sel: React.CSSProperties = { appearance: 'auto' };
  return (
    <div style={{ display: 'flex', gap: 8, width: '100%', flexWrap: 'wrap' }}>
      <select aria-label={`${contract.label} — day`} className="anv-select" style={{ ...sel, flex: '0 0 72px' }} value={d} onChange={(e) => emit(y, m, e.target.value)}>
        <option value="">Day</option>
        {days.map((dd) => <option key={dd} value={dd}>{Number(dd)}</option>)}
      </select>
      <select aria-label={`${contract.label} — month`} className="anv-select" style={{ ...sel, flex: '1 1 120px', minWidth: 110 }} value={m} onChange={(e) => emit(y, e.target.value, d)}>
        <option value="">Month</option>
        {MONTH_NAMES.map((name, i) => <option key={name} value={String(i + 1).padStart(2, '0')}>{name}</option>)}
      </select>
      <select aria-label={`${contract.label} — year`} className="anv-select" style={{ ...sel, flex: '0 0 100px' }} value={y} onChange={(e) => emit(e.target.value, m, d)}>
        <option value="">Year</option>
        {years.map((yr) => <option key={yr} value={yr}>{yr}</option>)}
      </select>
      {showCalendar ? (
        <>
          <button
            type="button"
            className="anv-btn"
            aria-label={`${contract.label} — open calendar`}
            title="Pick from calendar"
            style={{ padding: 9, flex: '0 0 auto' }}
            onClick={() => {
              const el = pickerRef.current;
              if (!el) return;
              const withPicker = el as HTMLInputElement & { showPicker?: () => void };
              if (typeof withPicker.showPicker === 'function') withPicker.showPicker();
              else el.focus();
            }}
          >
            <Icon name="calendar" size={17} color={colors.neutral600} />
          </button>
          <input
            ref={pickerRef}
            type="date"
            aria-hidden
            tabIndex={-1}
            value={compose(parts)}
            onChange={(e) => { const p = isoParts(e.target.value); emit(p.y, p.m, p.d); }}
            style={{ width: 0, height: 0, padding: 0, margin: 0, border: 0, opacity: 0, pointerEvents: 'none' }}
          />
        </>
      ) : null}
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
