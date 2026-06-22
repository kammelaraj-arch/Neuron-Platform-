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
import { api, ApiError, recordFileUrl, type RecordItem, type TemplateLayout } from '@/lib/api';
import { recordFields } from '@/lib/record-fields';
import { useOnboarding } from '@/context/onboarding';
import { RecordQuickCard } from './RecordQuickCard';
import { LibraryField } from './LibraryField';
import { useShareBasket } from '@/context/share-basket';

const humanize = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/[_-]/g, ' ').replace(/^./, (c) => c.toUpperCase()).trim();

export function RecordDetail({ item, label, template, onClose, onRenew, onDelete, onSaved }: {
  item: RecordItem; label: string; template?: TemplateLayout | null; onClose: () => void; onRenew?: () => void; onDelete?: () => void; onSaved?: () => void;
}) {
  const { region } = useOnboarding();
  const basket = useShareBasket();
  const editable = item.status !== 'historic';
  // Which view modes the template enables (default all on). 'edit' also requires an editable record.
  const v = template?.views ?? { quick: true, details: true, edit: true };
  const hasFiles = (item.files ?? []).length > 0;
  const tabs = useMemo(() => [
    ...(v.quick !== false ? ['card'] as const : []),
    ...(hasFiles ? ['scan'] as const : []),
    ...(v.details !== false ? ['details'] as const : []),
    ...(v.edit !== false && editable ? ['edit'] as const : []),
  ], [v.quick, v.details, v.edit, editable, hasFiles]);
  // Default to the real Document (scans) when present — the photo is the source of truth; the
  // extracted-fields card is the secondary view.
  const [view, setView] = useState<'card' | 'scan' | 'details' | 'edit'>(hasFiles ? 'scan' : 'card');
  // Keep the active view within the enabled set.
  const cur: 'card' | 'scan' | 'details' | 'edit' = tabs.includes(view) ? view : (tabs[0] ?? 'details');
  // Editable values (seeded from the record) for the Edit view.
  const [vals, setVals] = useState<Record<string, string>>(() => {
    const d = item.data ?? {}; const o: Record<string, string> = {};
    Object.keys(d).forEach((k) => { o[k] = d[k] == null ? '' : String(d[k]); });
    return o;
  });
  const [saving, setSaving] = useState(false);
  const [editMsg, setEditMsg] = useState('');

  const saveEdit = async () => {
    setSaving(true); setEditMsg('');
    try {
      await api.records.update(item.id, { data: vals });
      setEditMsg('Saved.'); onSaved?.();
    } catch (e) { setEditMsg(e instanceof ApiError ? e.message : 'Could not save.'); } finally { setSaving(false); }
  };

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

        {/* View switch: Quick view (read-only, default) · All details (read-only) · Edit */}
        <div style={{ display: 'flex', gap: 6, padding: '0 18px', marginTop: 4, flexWrap: 'wrap' }}>
          {tabs.map((t) => (
            <button key={t} type="button" onClick={() => setView(t)}
              style={{ fontSize: 12.5, fontWeight: 600, padding: '6px 12px', borderRadius: 999, cursor: 'pointer',
                border: '1px solid ' + (cur === t ? '#6366F1' : 'var(--fam-line,#E4E7EC)'),
                background: cur === t ? '#6366F1' : '#fff', color: cur === t ? '#fff' : '#475467' }}>
              {t === 'card' ? 'Quick view' : t === 'scan' ? 'Document' : t === 'details' ? 'All details' : 'Edit'}
            </button>
          ))}
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 11.5, fontWeight: 700, alignSelf: 'center', color: item.status === 'historic' ? '#B54708' : '#067647' }}>
            v{item.version ?? 1} · {item.status === 'historic' ? 'old' : 'current'}
          </span>
        </div>

        <div className="anv-modal-body" style={{ paddingTop: 14 }}>
          {cur === 'scan' ? (
            // The uploaded document picture(s), shown as-is (front/back of the card, etc.).
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {images.map((f) => (
                <a key={f.id} href={recordFileUrl(f.id)} target="_blank" rel="noopener noreferrer" title={`Open ${f.name}`}>
                  <img src={recordFileUrl(f.id)} alt={f.name} style={{ width: '100%', borderRadius: 12, border: '1px solid #E4E7EC', display: 'block' }} />
                </a>
              ))}
              {docs.map((f) => (
                <a key={f.id} href={recordFileUrl(f.id)} target="_blank" rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#3538CD', textDecoration: 'none', background: '#F4F7FF', borderRadius: 10, padding: '10px 14px' }}>
                  <Icon name="image" size={15} color="#3538CD" /> {f.name} — open
                </a>
              ))}
              {images.length === 0 && docs.length === 0 && <p style={{ fontSize: 13, color: '#667085' }}>No document uploaded for this record.</p>}
            </div>
          ) : cur === 'card' ? (
            <RecordQuickCard item={item} region={(item.country as RegionCode) || region} label={label} template={template} />
          ) : cur === 'details' ? (
            // Full details — every field, proper labels, nothing truncated (read-only).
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
          ) : (
            // Edit — every field editable through the control library; saves in place.
            <div>
              <div className="anv-field-grid">
                {fieldDefs.map((f) => (
                  <div key={f.key} style={f.wide || f.type === 'textarea' || f.type === 'address' ? { gridColumn: '1 / -1' } : undefined}>
                    <LibraryField field={f} country={(item.country as RegionCode) || region} value={vals[f.key] ?? ''} onChange={(v) => setVals((s) => ({ ...s, [f.key]: v }))} />
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 14 }}>
                <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} disabled={saving} onClick={saveEdit}>
                  <Icon name="check" size={14} color="#fff" /> {saving ? 'Saving…' : 'Save changes'}
                </button>
                {editMsg && <span style={{ fontSize: 12.5, color: editMsg === 'Saved.' ? '#067647' : '#B42318' }}>{editMsg}</span>}
              </div>
            </div>
          )}

          {/* Uploaded document / photo thumbnails — shown under non-Document tabs (the Document
              tab already shows them full-size). */}
          {cur !== 'scan' && (images.length > 0 || docs.length > 0) && (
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

        <div className="anv-modal-foot">
          {(images[0] || docs[0]) && (
            <a className="anv-btn" href={recordFileUrl((images[0] ?? docs[0])!.id)} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
              <Icon name="image" size={13} /> View scan
            </a>
          )}
          <button type="button" className="anv-btn" title="Add this record's details to the share basket"
            onClick={() => basket.add({ fieldName: `doc:${item.id}:data`, label: `${label} — ${item.title}`, value: allEntries.map(([k, v]) => `${labelFor(k)}: ${v}`).join('\n') || item.title })}>
            <Icon name="cart" size={13} /> Share details
          </button>
          {(images.length > 0 || docs.length > 0) && (
            <button type="button" className="anv-btn" title="Add the document file(s) to the share basket"
              onClick={() => basket.add({ fieldName: `doc:${item.id}:files`, label: `${label} — document`, value: `${images.length + docs.length} file(s)`, kind: 'document', files: [...images, ...docs].map((f) => ({ id: f.id, name: f.name, mime: f.mime })) })}>
              <Icon name="cart" size={13} /> Share document
            </button>
          )}
          <span style={{ flex: 1 }} />
          {onDelete && <button type="button" className="anv-btn" onClick={onDelete}><Icon name="delete" size={13} color="#B11F1F" /> Delete</button>}
          {onRenew && <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={onRenew}><Icon name="refresh" size={13} color="#fff" /> Renew</button>}
        </div>
      </div>
    </div>
  );
}
