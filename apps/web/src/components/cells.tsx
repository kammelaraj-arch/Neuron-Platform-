'use client';

// Shared back-office cell renderers: status pills and chip lists. Use the anv-* classes
// (so they pick up the grid theme) and a small tone palette.

import type { ReactNode } from 'react';

const TONES = {
  green: { fg: '#1B7A3D', bg: 'rgba(27,122,61,0.14)' },
  amber: { fg: '#9A6700', bg: 'rgba(154,103,0,0.16)' },
  red: { fg: '#B11F1F', bg: 'rgba(177,31,31,0.14)' },
  blue: { fg: '#0A6CE0', bg: 'rgba(10,108,224,0.14)' },
  grey: { fg: '#667085', bg: 'rgba(102,112,133,0.16)' },
  violet: { fg: '#5B21B6', bg: 'rgba(91,33,182,0.12)' },
} as const;

export type Tone = keyof typeof TONES;

export function Pill({ label, tone = 'grey' }: { label: string; tone?: Tone }): ReactNode {
  const t = TONES[tone];
  return <span className="anv-pill" style={{ color: t.fg, background: t.bg }}><span className="dot" />{label}</span>;
}

export function Chips({ items, tone = 'grey' }: { items: string[]; tone?: Tone }): ReactNode {
  const t = TONES[tone];
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4 }}>
      {items.map((it) => (
        <span key={it} style={{ fontSize: 11, fontWeight: 600, color: t.fg, background: t.bg, borderRadius: 6, padding: '2px 7px' }}>{it}</span>
      ))}
    </span>
  );
}

export function shortHash(h: string | undefined, n = 10): string {
  return h ? `${h.slice(0, n)}…` : '—';
}

export function whenStr(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
}
