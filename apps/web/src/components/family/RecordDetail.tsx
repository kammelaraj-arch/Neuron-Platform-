'use client';

// A single record, shown in a modern detail modal with TWO views:
//   • Card     — a document-styled card (mimics the real document: header + region flag +
//                photo/scan + the key fields laid out cleanly).
//   • Details  — EVERY captured field with its proper label (from the catalog field set),
//                nothing truncated, plus the uploaded document/photo previews.
// Reuses the field labels from record-fields so keys read as human labels, and shows uploaded
// images inline (the licence scan/photo), not just a filename link.

import { useMemo, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { RegionCode } from '@anvaya/contracts';
import { recordFileUrl, type RecordItem } from '@/lib/api';
import { recordFields } from '@/lib/record-fields';
import { useOnboarding } from '@/context/onboarding';

const FLAG: Record<string, string> = { IN: '🇮🇳', UK: '🇬🇧', US: '🇺🇸' };
const humanize = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/[_-]/g, ' ').replace(/^./, (c) => c.toUpperCase()).trim();

export function RecordDetail({ item, label, onClose, onRenew, onDelete }: {
  item: RecordItem; label: string; onClose: () => void; onRenew?: () => void; onDelete?: () => void;
}) {
  const { region } = useOnboarding();
  const [view, setView] = useState<'card' | 'details'>('card');

  // Map each field key → its proper label (and order) from the catalog field set for this type.
  const fieldDefs = useMemo(() => recordFields(item.type, (item.country as RegionCode) || region), [item.type, item.country, region]);
  const labelFor = useMemo(() => {
    const m = new Map<string, string>();
    fieldDefs.forEach((f) => m.set(f.key, f.label));
    return (k: string) => m.get(k) ?? humanize(k);
  }, [fieldDefs]);

  // All non-empty values, ordered by the catalog field order (unknown keys appended).
  const allEntries = useMemo(() => {
    const data = item.data ?? {};
    const ordered = fieldDefs.map((f) => f.key).filter((k) => k in data);
    const extra = Object.keys(data).filter((k) => !ordered.includes(k));
    return [...ordered, ...extra]
      .filter((k) => k !== 'notes' && data[k] != null && String(data[k]).trim() !== '')
      .map((k) => [k, String(data[k])] as const);
  }, [item.data, fieldDefs]);

  const notes = item.data?.notes ? String(item.data.notes) : '';
  const images = (item.files ?? []).filter((f) => /^image\//i.test(f.mime));
  const docs = (item.files ?? []).filter((f) => !/^image\//i.test(f.mime));
  // The document image to feature on the card: an uploaded image, else a data-URL photo field.
  const photoData = typeof item.data?.photo === 'string' && item.data.photo.startsWith('data:') ? item.data.photo as string : '';
  const heroImg = images[0] ? recordFileUrl(images[0].id) : photoData;
  const flag = FLAG[(item.country as string) || region] ?? '';
  const keyEntries = allEntries.slice(0, 8);

  return (
    <div className="anv-modal-backdrop" onClick={onClose}>
      <div className="anv-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640, width: '94vw' }}>
        <div className="anv-modal-head">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#6366F1', textTransform: 'uppercase', letterSpacing: '.05em' }}>{label}</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 760, color: '#101828', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</h3>
          </div>
          <button type="button" className="anv-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={16} /></button>
        </div>

        {/* View switch */}
        <div style={{ display: 'flex', gap: 6, padding: '0 18px', marginTop: 4 }}>
          {(['card', 'details'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)}
              style={{ fontSize: 12.5, fontWeight: 600, padding: '6px 12px', borderRadius: 999, cursor: 'pointer',
                border: '1px solid ' + (view === v ? '#6366F1' : 'var(--fam-line,#E4E7EC)'),
                background: view === v ? '#6366F1' : '#fff', color: view === v ? '#fff' : '#475467' }}>
              {v === 'card' ? 'Card' : 'All details'}
            </button>
          ))}
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 11.5, fontWeight: 700, alignSelf: 'center', color: item.status === 'historic' ? '#B54708' : '#067647' }}>
            v{item.version ?? 1} · {item.status === 'historic' ? 'old' : 'current'}
          </span>
        </div>

        <div className="anv-modal-body" style={{ paddingTop: 14 }}>
          {view === 'card' ? (
            // Document-styled card.
            <div style={{ borderRadius: 16, overflow: 'hidden', border: '1px solid #E4E7EC', boxShadow: '0 8px 28px rgba(16,24,40,.10)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'linear-gradient(120deg,#EEF2FF,#F8F5FF)', borderBottom: '1px solid #E9EAFE' }}>
                <span style={{ fontSize: 20 }}>{flag}</span>
                <span style={{ fontSize: 14.5, fontWeight: 800, letterSpacing: '.04em', color: '#312E81', textTransform: 'uppercase' }}>{label}</span>
              </div>
              <div style={{ display: 'flex', gap: 16, padding: 16, flexWrap: 'wrap' }}>
                {heroImg ? (
                  <img src={heroImg} alt="Document" style={{ width: 130, height: 96, objectFit: 'cover', borderRadius: 10, border: '1px solid #E4E7EC', flexShrink: 0 }} />
                ) : (
                  <div style={{ width: 130, height: 96, borderRadius: 10, background: '#F2F4F7', display: 'grid', placeItems: 'center', color: '#98A2B3', flexShrink: 0 }}>
                    <Icon name="image" size={22} color="#98A2B3" />
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 200, display: 'grid', gridTemplateColumns: '1fr', gap: 7 }}>
                  {keyEntries.map(([k, v]) => (
                    <div key={k} style={{ display: 'flex', gap: 8, fontSize: 12.5, lineHeight: 1.35 }}>
                      <span style={{ color: '#667085', minWidth: 96, flexShrink: 0 }}>{labelFor(k)}</span>
                      <span style={{ color: '#101828', fontWeight: 600, wordBreak: 'break-word' }}>{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            // Full details — every field, proper labels, nothing truncated.
            <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
              {allEntries.map(([k, v], i) => (
                <div key={k} style={{ display: 'flex', gap: 12, padding: '9px 2px', borderTop: i === 0 ? 'none' : '1px solid #F2F4F7', fontSize: 13 }}>
                  <span style={{ color: '#667085', flex: '0 0 42%', maxWidth: 220 }}>{labelFor(k)}</span>
                  <span style={{ color: '#101828', fontWeight: 600, wordBreak: 'break-word' }}>{v}</span>
                </div>
              ))}
              {notes && (
                <div style={{ marginTop: 12, padding: 12, background: '#F9FAFB', borderRadius: 10, fontSize: 13 }}>
                  <div style={{ color: '#667085', fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 4 }}>Notes</div>
                  <div style={{ color: '#344054', whiteSpace: 'pre-wrap' }}>{notes}</div>
                </div>
              )}
            </div>
          )}

          {/* Uploaded document / photo — always shown so the user sees the actual scan. */}
          {(images.length > 0 || docs.length > 0) && (
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#667085', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 8 }}>Uploaded document{(images.length + docs.length) > 1 ? 's' : ''}</div>
              {images.length > 0 && (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: docs.length ? 10 : 0 }}>
                  {images.map((f) => (
                    <a key={f.id} href={recordFileUrl(f.id)} target="_blank" rel="noopener noreferrer" title={f.name}>
                      <img src={recordFileUrl(f.id)} alt={f.name} style={{ width: 150, height: 100, objectFit: 'cover', borderRadius: 10, border: '1px solid #E4E7EC' }} />
                    </a>
                  ))}
                </div>
              )}
              {docs.map((f) => (
                <a key={f.id} href={recordFileUrl(f.id)} target="_blank" rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#3538CD', textDecoration: 'none', background: '#F4F7FF', borderRadius: 8, padding: '6px 10px', marginRight: 8 }}>
                  <Icon name="image" size={13} color="#3538CD" /> {f.name}
                </a>
              ))}
            </div>
          )}
        </div>

        {(onRenew || onDelete) && (
          <div className="anv-modal-foot">
            {onDelete && <button type="button" className="anv-btn" onClick={onDelete}><Icon name="delete" size={13} color="#B11F1F" /> Delete</button>}
            <span style={{ flex: 1 }} />
            {onRenew && <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={onRenew}><Icon name="refresh" size={13} color="#fff" /> Renew</button>}
          </div>
        )}
      </div>
    </div>
  );
}
