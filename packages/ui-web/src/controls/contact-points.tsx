'use client';

// ContactPointsControl — a repeatable, LABELLED, multi-valued editor for the Outlook/Google-Contacts
// pattern: a contact can hold many emails or many phone numbers, each with a label (mobile/home/work)
// and one marked primary. Add/remove rows; pick a label; mark primary. Rendering only — the value is
// a plain ContactPoint[] the caller owns. Uses the shared anv-* classes (ThemeProvider) for a11y +
// consistent styling, so it matches every other library input. No business data, no hard-coded chrome.

import { useId } from 'react';
import { Icon } from '../primitives/Icon';

/** Structurally identical to @anvaya/domain ContactPoint (kept local so ui-web needs no domain dep). */
export interface ContactPoint {
  label: string;
  value: string;
  primary?: boolean;
}

export interface ContactPointsControlProps {
  /** Accessible group label, e.g. "Phone numbers". */
  ariaLabel: string;
  value: ContactPoint[];
  onChange: (next: ContactPoint[]) => void;
  /** Label dropdown options (e.g. ['mobile','home','work','main','fax','other']). */
  labels?: string[];
  /** Input semantics for the value field. */
  type?: 'email' | 'tel' | 'text';
  /** "Add" button text, e.g. "Add phone". */
  addLabel?: string;
  placeholder?: string;
}

const DEFAULT_LABELS = ['personal', 'work', 'home', 'mobile', 'other'];

export function ContactPointsControl({ ariaLabel, value, onChange, labels = DEFAULT_LABELS, type = 'text', addLabel = 'Add', placeholder }: ContactPointsControlProps) {
  const gid = useId();
  const rows = value ?? [];

  const setRow = (i: number, patch: Partial<ContactPoint>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const removeRow = (i: number) => onChange(rows.filter((_, j) => j !== i));
  const addRow = () => onChange([...rows, { label: labels[0] ?? 'other', value: '' }]);
  const makePrimary = (i: number) => onChange(rows.map((r, j) => ({ ...r, primary: j === i })));

  return (
    <div role="group" aria-label={ariaLabel} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {rows.map((row, i) => {
        const labelId = `${gid}-${i}`;
        const known = labels.includes(row.label);
        return (
          <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <select
              aria-label={`${ariaLabel} type`}
              className="anv-select"
              style={{ flex: '0 0 104px' }}
              value={known ? row.label : '__custom'}
              onChange={(e) => setRow(i, { label: e.target.value === '__custom' ? '' : e.target.value })}
            >
              {labels.map((l) => <option key={l} value={l}>{l}</option>)}
              {!known && <option value="__custom">{row.label || 'custom…'}</option>}
            </select>
            <input
              id={labelId}
              type={type}
              inputMode={type === 'email' ? 'email' : type === 'tel' ? 'tel' : 'text'}
              autoCapitalize={type === 'email' ? 'none' : undefined}
              className="anv-input"
              style={{ flex: 1 }}
              placeholder={placeholder}
              value={row.value}
              onChange={(e) => setRow(i, { value: e.target.value })}
            />
            <button
              type="button"
              className="anv-iconbtn"
              aria-pressed={!!row.primary}
              title={row.primary ? 'Primary' : 'Make primary'}
              onClick={() => makePrimary(i)}
              style={{ color: row.primary ? '#F59E0B' : '#98A2B3' }}
            >
              <Icon name={row.primary ? 'star' : 'star_border'} size={16} />
            </button>
            <button type="button" className="anv-iconbtn" title="Remove" aria-label={`Remove ${ariaLabel}`} onClick={() => removeRow(i)}>
              <Icon name="close" size={16} />
            </button>
          </div>
        );
      })}
      <button type="button" className="anv-btn" style={{ alignSelf: 'flex-start', padding: '4px 10px', fontSize: 12.5 }} onClick={addRow}>
        <Icon name="add" size={13} /> {addLabel}
      </button>
    </div>
  );
}
