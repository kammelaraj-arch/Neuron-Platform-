'use client';

// The document-styled "quick card" for a record: country header + flag, the document
// photo/scan, and EVERY captured field laid out in a clean, responsive multi-column grid
// (mimics the real document). Shared by the inline list and the detail modal so both show the
// same rich card. Mobile-friendly: the field grid collapses to one column on narrow screens.

import { useMemo } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { RegionCode } from '@anvaya/contracts';
import { recordFileUrl, type RecordItem, type TemplateLayout } from '@/lib/api';
import { recordFields } from '@/lib/record-fields';
import { documentTemplate } from './doc-templates';

const FLAG: Record<string, string> = { IN: '🇮🇳', UK: '🇬🇧', US: '🇺🇸' };
const humanize = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/[_-]/g, ' ').replace(/^./, (c) => c.toUpperCase()).trim();
const asImage = (v: unknown) => (typeof v === 'string' && v.startsWith('data:') ? v : '');
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Render an admin-authored HTML template: replace {{fieldKey}} tokens with the record's ESCAPED
// values, then strip dangerous markup (script/style/iframe/event handlers/javascript: URLs) so a
// template can't inject active content. Admin-authored + values escaped = safe display markup.
export function renderTemplateHtml(html: string, data: Record<string, unknown>): string {
  const filled = html.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, k: string) => {
    const v = data[k];
    return v == null ? '' : escapeHtml(String(v));
  });
  return filled
    .replace(/<\s*(script|style|iframe|object|embed)[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed)\b[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*("\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '$1="#"');
}

export function RecordQuickCard({ item, region, label, compact, template }: {
  item: RecordItem; region: RegionCode; label: string; compact?: boolean;
  /** An admin-built layout — when present, render the card per the template. */
  template?: TemplateLayout | null;
}) {
  const fieldDefs = useMemo(() => recordFields(item.type, (item.country as RegionCode) || region), [item.type, item.country, region]);
  const labelFor = useMemo(() => {
    const m = new Map<string, string>();
    fieldDefs.forEach((f) => m.set(f.key, f.label));
    return (k: string) => m.get(k) ?? humanize(k);
  }, [fieldDefs]);

  const allEntries = useMemo(() => {
    const data = item.data ?? {};
    const ordered = fieldDefs.map((f) => f.key).filter((k) => k in data);
    const extra = Object.keys(data).filter((k) => !ordered.includes(k));
    return [...ordered, ...extra]
      .filter((k) => k !== 'notes' && k !== 'photo' && data[k] != null && String(data[k]).trim() !== '')
      .map((k) => [k, String(data[k])] as const);
  }, [item.data, fieldDefs]);

  const notes = item.data?.notes ? String(item.data.notes) : '';
  const firstImage = (item.files ?? []).find((f) => /^image\//i.test(f.mime));
  const photoData = typeof item.data?.photo === 'string' && (item.data.photo as string).startsWith('data:') ? (item.data.photo as string) : '';
  const heroImg = firstImage ? recordFileUrl(firstImage.id) : photoData;
  const flag = FLAG[(item.country as string) || region] ?? '';
  const data = item.data ?? {};

  // 0) An admin-authored HTML template — fill {{tokens}} with the record's values and render.
  if (template && template.mode === 'html' && template.html?.trim()) {
    return (
      <div style={{ borderRadius: 16, overflow: 'hidden', border: '1px solid #E4E7EC', background: '#fff', boxShadow: compact ? 'none' : '0 8px 28px rgba(16,24,40,.10)', padding: 16 }}
        dangerouslySetInnerHTML={{ __html: renderTemplateHtml(template.html, data as Record<string, unknown>) }} />
    );
  }

  // 1) An admin-built template (from the UI Templates manager) wins — render per its layout.
  if (template && template.fields?.length) {
    const hero = (template.heroField ? asImage(data[template.heroField]) : '') || heroImg;
    const showFlag = template.style !== 'card';
    return (
      <div style={{ borderRadius: 16, overflow: 'hidden', border: '1px solid #E4E7EC', background: '#fff', boxShadow: compact ? 'none' : '0 8px 28px rgba(16,24,40,.10)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 16px', background: 'linear-gradient(120deg,#EEF2FF,#F8F5FF)', borderBottom: '1px solid #E9EAFE' }}>
          {showFlag && <span style={{ fontSize: 19 }}>{flag}</span>}
          <span style={{ fontSize: 13.5, fontWeight: 800, letterSpacing: '.04em', color: '#312E81', textTransform: 'uppercase' }}>{label}</span>
        </div>
        <div style={{ padding: 16, display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {template.heroField && (
            hero ? <img src={hero} alt="" style={{ width: 130, height: 96, objectFit: 'cover', borderRadius: 10, border: '1px solid #E4E7EC', flexShrink: 0 }} />
                 : <div style={{ width: 130, height: 96, borderRadius: 10, background: '#F2F4F7', display: 'grid', placeItems: 'center', flexShrink: 0 }}><Icon name="image" size={22} color="#98A2B3" /></div>
          )}
          <div style={{ flex: 1, minWidth: 220, display: 'grid', gridTemplateColumns: `repeat(${template.columns ?? 2}, minmax(0,1fr))`, gap: '8px 18px', alignContent: 'start' }}>
            {template.fields.map((f, i) => {
              if (f.heading) {
                return (
                  <div key={`h${i}`} style={{ gridColumn: '1 / -1', marginTop: i === 0 ? 0 : 6 }}>
                    <div style={{ color: '#6366F1', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em', borderBottom: '1px solid #EEF1F5', paddingBottom: 3 }}>{f.label || 'Section'}</div>
                  </div>
                );
              }
              const v = data[f.key];
              return (
                <div key={f.key} style={{ minWidth: 0, gridColumn: f.width === 'full' ? '1 / -1' : 'auto' }}>
                  <div style={{ color: '#8A94A6', fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.03em' }}>{f.label || labelFor(f.key)}</div>
                  <div style={{ color: '#101828', fontWeight: 600, fontSize: 13, wordBreak: 'break-word', lineHeight: 1.3 }}>{v == null || String(v).trim() === '' ? '—' : String(v)}</div>
                </div>
              );
            })}
          </div>
        </div>
        {notes && (
          <div style={{ padding: '0 16px 16px' }}>
            <div style={{ color: '#8A94A6', fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.03em', marginBottom: 3 }}>Notes</div>
            <div style={{ color: '#344054', fontSize: 13, whiteSpace: 'pre-wrap' }}>{notes}</div>
          </div>
        )}
      </div>
    );
  }

  // 2) A bespoke built-in document template (e.g. UK driving licence) mimics the REAL layout.
  const Template = documentTemplate(item.type, (item.country as string) || region);
  if (Template) return <>{Template({ item, heroImg: photoData || heroImg })}</>;

  // 3) Generic all-fields card.
  return (
    <div style={{ borderRadius: 16, overflow: 'hidden', border: '1px solid #E4E7EC', background: '#fff', boxShadow: compact ? 'none' : '0 8px 28px rgba(16,24,40,.10)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 16px', background: 'linear-gradient(120deg,#EEF2FF,#F8F5FF)', borderBottom: '1px solid #E9EAFE' }}>
        <span style={{ fontSize: 19 }}>{flag}</span>
        <span style={{ fontSize: 13.5, fontWeight: 800, letterSpacing: '.04em', color: '#312E81', textTransform: 'uppercase' }}>{label}</span>
      </div>
      <div style={{ padding: 16 }}>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {heroImg ? (
            <img src={heroImg} alt="Document" style={{ width: 130, height: 96, objectFit: 'cover', borderRadius: 10, border: '1px solid #E4E7EC', flexShrink: 0 }} />
          ) : (
            <div style={{ width: 130, height: 96, borderRadius: 10, background: '#F2F4F7', display: 'grid', placeItems: 'center', color: '#98A2B3', flexShrink: 0 }}>
              <Icon name="image" size={22} color="#98A2B3" />
            </div>
          )}
          <div style={{ flex: 1, minWidth: 200, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px 18px', alignContent: 'start' }}>
            {allEntries.length === 0 ? (
              <div style={{ color: '#98A2B3', fontSize: 12.5 }}>No fields captured yet.</div>
            ) : allEntries.map(([k, v]) => (
              <div key={k} style={{ minWidth: 0 }}>
                <div style={{ color: '#8A94A6', fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.03em' }}>{labelFor(k)}</div>
                <div style={{ color: '#101828', fontWeight: 600, fontSize: 13, wordBreak: 'break-word', lineHeight: 1.3 }}>{v}</div>
              </div>
            ))}
          </div>
        </div>
        {notes && (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #EEF1F5' }}>
            <div style={{ color: '#8A94A6', fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.03em', marginBottom: 3 }}>Notes</div>
            <div style={{ color: '#344054', fontSize: 13, whiteSpace: 'pre-wrap' }}>{notes}</div>
          </div>
        )}
      </div>
    </div>
  );
}
