'use client';

// PersonCard — a reusable, modern person tile for the control library: photo/avatar, name,
// optional subtitle and a row of tone-coded badges, with a subtle hover lift. Self-contained
// styling (no external CSS) so it can be reused anywhere (family roster, contacts, search…).

import { useState } from 'react';

const TONES: Record<string, [string, string]> = {
  green: ['#067647', '#ECFDF3'],
  blue: ['#175CD3', '#EFF8FF'],
  grey: ['#475467', '#F2F4F7'],
  amber: ['#B54708', '#FFFAEB'],
  red: ['#B42318', '#FEF3F2'],
  violet: ['#5B21B6', '#F5F3FF'],
};
export type PersonCardTone = keyof typeof TONES;
export interface PersonCardBadge { label: string; tone?: PersonCardTone }

export interface PersonCardProps {
  name: string;
  photo?: string;
  subtitle?: string;
  badges?: PersonCardBadge[];
  onClick?: () => void;
}

function initialsOf(name: string): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0]![0]! + (parts.length > 1 ? parts[parts.length - 1]![0]! : '')).toUpperCase();
}

export function PersonCard({ name, photo, subtitle, badges = [], onClick }: PersonCardProps) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        textAlign: 'left', cursor: onClick ? 'pointer' : 'default', background: '#fff',
        border: '1px solid #E4E7EC', borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 12,
        width: '100%', transition: 'transform .15s ease, box-shadow .15s ease',
        transform: hover ? 'translateY(-2px)' : 'none',
        boxShadow: hover ? '0 12px 28px rgba(16,24,40,.14)' : '0 1px 2px rgba(16,24,40,.05)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 52, height: 52, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, background: 'linear-gradient(135deg,#EAF0FB,#EDE9FE)', display: 'grid', placeItems: 'center', border: '2px solid #fff', boxShadow: '0 1px 5px rgba(16,24,40,.12)' }}>
          {photo ? <img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontWeight: 700, color: '#5B5BD6', fontSize: 18 }}>{initialsOf(name)}</span>}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, color: '#101828', fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</div>
          {subtitle && <div style={{ fontSize: 12.5, color: '#667085' }}>{subtitle}</div>}
        </div>
      </div>
      {badges.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {badges.map((b, i) => {
            const [fg, bg] = TONES[b.tone ?? 'grey']!;
            return <span key={i} style={{ fontSize: 11.5, fontWeight: 600, color: fg, background: bg, borderRadius: 999, padding: '3px 10px' }}>{b.label}</span>;
          })}
        </div>
      )}
    </button>
  );
}
