'use client';

// Governed, country-specific GUIDANCE for an Information-Library type (Passport → Apply / Renew /
// Lost or Stolen / Contact / Embassy abroad / Emergency, plus broader help). Sourced ONLY through the
// federation (dedapi) channel from org.anvaya.one — never hardcoded here. Shown as action cards at the
// top of the type panel, for the active profile's country. Hidden when the governed source has nothing
// for this type/country (no faked content).

import { useEffect, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { ComponentProps } from 'react';
import type { RegionCode } from '@anvaya/contracts';
import { api, apiEnabled, type GuidanceItem, type ComplianceNote } from '@/lib/api';

type IconName = ComponentProps<typeof Icon>['name'];
const KIND_ICON: Record<string, IconName> = {
  apply: 'add', renew: 'refresh', lost: 'shield-alert', contact: 'phone',
  embassy: 'place', emergency: 'priority_high', guidance: 'info', support: 'mail',
};
const REGION_LABEL: Record<string, string> = { IN: 'India', UK: 'United Kingdom', US: 'United States' };

const SEV: Record<string, { bg: string; fg: string; icon: IconName }> = {
  info: { bg: '#EFF8FF', fg: '#0A6CE0', icon: 'info' },
  rights: { bg: '#FFF8EB', fg: '#9A6700', icon: 'shield-check' },
  legal: { bg: '#FEF3F2', fg: '#B42318', icon: 'shield-alert' },
};

export function GuidancePanel({ type, country, label }: { type: string; country: RegionCode; label: string }) {
  const [items, setItems] = useState<GuidanceItem[] | null>(null);
  const [notes, setNotes] = useState<ComplianceNote[]>([]);
  const [governedBy, setGovernedBy] = useState('org.anvaya.one');

  useEffect(() => {
    if (!apiEnabled()) { setItems([]); return; }
    let live = true;
    setItems(null); setNotes([]);
    api.federation.guidance(type, country)
      .then((r) => { if (live) { setItems(r.items); setGovernedBy(r.governedBy || 'org.anvaya.one'); } })
      .catch(() => { if (live) setItems([]); });
    api.federation.compliance(type, country)
      .then((r) => { if (live) setNotes(r.notes); })
      .catch(() => { if (live) setNotes([]); });
    return () => { live = false; };
  }, [type, country]);

  // Nothing governed for this type/country — render nothing rather than an empty/faked box.
  if (items !== null && items.length === 0 && notes.length === 0) return null;

  return (
    <div className="anv-card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16, border: '1px solid #DCE5F2' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'linear-gradient(135deg,#0E4F66,#0A6CE0)' }}>
        <span style={{ width: 30, height: 30, borderRadius: 9, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,.18)' }}>
          <Icon name="shield-check" size={17} color="#fff" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 14, color: '#fff', lineHeight: 1.2 }}>{label} — official guidance</b>
          <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,.85)' }}>Government links & help for {REGION_LABEL[country] ?? country}</span>
        </div>
      </div>

      {items === null ? (
        <div style={{ padding: 18, fontSize: 13, color: '#667085' }}>Loading guidance…</div>
      ) : items.length === 0 ? null : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: 10, padding: 14 }}>
          {items.map((it) => (
            <a key={it.id} href={it.url} target="_blank" rel="noopener noreferrer"
              style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 12px', border: '1px solid #E4EAF2', borderRadius: 11, textDecoration: 'none', background: '#fff', transition: 'border-color .15s' }}
              onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#0A6CE0')}
              onMouseLeave={(e) => (e.currentTarget.style.borderColor = '#E4EAF2')}>
              <span style={{ width: 30, height: 30, flexShrink: 0, borderRadius: 8, display: 'grid', placeItems: 'center', background: '#EAF2FF' }}>
                <Icon name={KIND_ICON[it.kind] ?? 'info'} size={16} color="#0A6CE0" />
              </span>
              <span style={{ minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 13, color: '#101828', lineHeight: 1.25 }}>{it.label}</b>
                {it.summary && <span style={{ display: 'block', fontSize: 11.5, color: '#667085', marginTop: 2, lineHeight: 1.35 }}>{it.summary}</span>}
              </span>
            </a>
          ))}
        </div>
      )}

      {notes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '0 14px 12px' }}>
          {notes.map((n) => {
            const sv = SEV[n.severity] ?? SEV.info;
            return (
              <div key={n.id} style={{ display: 'flex', gap: 9, padding: '10px 12px', borderRadius: 10, background: sv.bg }}>
                <Icon name={sv.icon} size={15} color={sv.fg} />
                <span style={{ minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: 12.5, color: '#101828' }}>{n.title}</b>
                  <span style={{ display: 'block', fontSize: 11.5, color: '#475467', marginTop: 2, lineHeight: 1.4 }}>{n.body}{n.url && <> · <a href={n.url} target="_blank" rel="noopener noreferrer" style={{ color: sv.fg, fontWeight: 600 }}>Learn more</a></>}</span>
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderTop: '1px solid #EEF1F5', background: '#FAFBFD' }}>
        <Icon name="lock" size={12} color="#8A94A6" />
        <span style={{ fontSize: 11, color: '#8A94A6' }}>Governed by <b style={{ color: '#475467' }}>{governedBy}</b> · kept current via dedapi · official sources only</span>
      </div>
    </div>
  );
}
