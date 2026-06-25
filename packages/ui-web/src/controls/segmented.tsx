'use client';

// SegmentedControl — a standard, accessible tab/segment switcher (single-select). Part of the
// control library so screens stop hand-rolling tab rows. Keyboard + ARIA tablist semantics; styled
// with the shared anv-* theme variables. Optional per-segment count badge.

import type { ReactNode } from 'react';

export interface SegmentOption {
  value: string;
  label: ReactNode;
  /** Optional small count badge (e.g. number of rows in that segment). */
  count?: number;
}

export interface SegmentedControlProps {
  options: SegmentOption[];
  value: string;
  onChange: (value: string) => void;
  /** Accessible name for the group. */
  ariaLabel?: string;
}

export function SegmentedControl({ options, value, onChange, ariaLabel }: SegmentedControlProps) {
  return (
    <div className="anv-seg" role="tablist" aria-label={ariaLabel}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            className={`anv-seg-tab ${on ? 'on' : ''}`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
            {o.count !== undefined ? <span className="anv-seg-count">{o.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
