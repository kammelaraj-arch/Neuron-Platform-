'use client';

// Platform Admin → UI Templates. BUILD a quick-card template for any entity: pick the fabric and
// entity, choose which fields appear (order + width + label), pick the photo field, name it, save,
// and mark it as the quick card used to DISPLAY records of that entity. A live preview renders the
// in-progress layout with placeholder values. Built-in document templates (e.g. the UK driving
// licence) are listed as read-only built-ins. Platform admin only.

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RegionCode } from '@anvaya/contracts';
import { api, apiEnabled, ApiError, type ViewTemplate, type TemplateLayout, type RecordItem } from '@/lib/api';
import { infoLibrarySnapshot } from '@/lib/info-catalog';
import { recordFields, type RecordField } from '@/lib/record-fields';
import { RecordQuickCard } from '@/components/family/RecordQuickCard';
import { DOCUMENT_TEMPLATES } from '@/components/family/doc-templates';

const FABRICS = ['MAIN', 'IN', 'UK', 'US'];
const FABRIC_LABEL: Record<string, string> = { MAIN: 'Main', IN: '🇮🇳 India', UK: '🇬🇧 UK', US: '🇺🇸 USA' };
const regionOf = (fabric: string): RegionCode => (fabric === 'IN' || fabric === 'UK' || fabric === 'US' ? fabric : 'UK');
const rid = () => Math.random().toString(36).slice(2, 10);

interface Row { key: string; label: string; include: boolean; width: 'full' | 'half'; isHero: boolean; heading?: boolean }

export default function TemplatesPage() {
  const [fabric, setFabric] = useState('UK');
  const region = regionOf(fabric);
  const entities = useMemo(() => infoLibrarySnapshot(region).entities, [region]);
  const [entityId, setEntityId] = useState('');
  const entity = entities.find((e) => e.id === entityId) ?? entities[0];
  const type = entity?.name ?? '';

  const [templates, setTemplates] = useState<ViewTemplate[]>([]);
  const [name, setName] = useState('');
  const [editId, setEditId] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [style, setStyle] = useState<'document' | 'card'>('document');
  const [columns, setColumns] = useState<1 | 2 | 3>(2);
  const [mode, setMode] = useState<'fields' | 'html'>('fields');
  const [html, setHtml] = useState('');
  const [views, setViews] = useState<{ quick: boolean; details: boolean; edit: boolean }>({ quick: true, details: true, edit: true });
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [msg, setMsg] = useState('');

  const fields = useMemo<RecordField[]>(() => (type ? recordFields(type, region) : []), [type, region]);

  // Default a fresh layout from the entity's fields (all included; an image field is the hero).
  const freshRows = useCallback((): Row[] => fields.map((f) => ({
    key: f.key, label: f.label, include: true,
    width: (f.wide || f.type === 'textarea' || f.type === 'address') ? 'full' : 'half',
    isHero: f.type === 'image' || f.key === 'photo',
  })), [fields]);

  const loadTemplates = useCallback(async (eid: string) => {
    if (!apiEnabled() || !eid) return;
    try { setTemplates((await api.admin.templates(fabric, eid)).templates); } catch { setTemplates([]); }
  }, [fabric]);

  useEffect(() => { if (entities[0] && !entities.find((e) => e.id === entityId)) setEntityId(entities[0].id); }, [entities, entityId]);
  useEffect(() => { if (entityId) void loadTemplates(entityId); }, [entityId, loadTemplates]);
  useEffect(() => { setRows(freshRows()); setEditId(''); setStyle('document'); setColumns(2); setMode('fields'); setHtml(''); setViews({ quick: true, details: true, edit: true }); setName(type ? `${entity?.displayName ?? type} card` : ''); }, [freshRows, type, entity?.displayName]);

  const addHeading = () => setRows((r) => [...r, { key: `__h_${rid()}`, label: 'Section', include: true, width: 'full', isHero: false, heading: true }]);

  // Reorder by dropping row `from` onto position `to` (drag-and-drop).
  const reorder = (from: number, to: number) => setRows((r) => {
    if (from === to || from < 0 || to < 0 || from >= r.length || to >= r.length) return r;
    const copy = [...r]; const [x] = copy.splice(from, 1); copy.splice(to, 0, x!); return copy;
  });
  const patch = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...p } : (p.isHero ? { ...x, isHero: false } : x))));

  const layout = useMemo<TemplateLayout>(() => ({
    style,
    mode,
    columns,
    views,
    ...(html.trim() ? { html } : {}),
    ...(rows.find((r) => r.isHero && !r.heading) ? { heroField: rows.find((r) => r.isHero && !r.heading)!.key } : {}),
    fields: rows.filter((r) => r.include).map((r) => ({ key: r.key, label: r.label, width: r.width, ...(r.heading ? { heading: true } : {}) })),
  }), [rows, style, mode, columns, html, views]);

  // A sample record (placeholder values) so the preview shows the layout.
  const sample = useMemo<RecordItem>(() => {
    const data: Record<string, unknown> = {};
    fields.forEach((f) => { data[f.key] = f.type === 'date' ? '2020-01-15' : f.type === 'image' ? '' : `Sample ${f.label}`; });
    return { id: 'preview', category: entity?.name ?? '', type, country: region, title: 'Preview', data, files: [], status: 'current', version: 1, createdAt: Date.now() } as unknown as RecordItem;
  }, [fields, type, region, entity?.name]);

  const editTemplate = (t: ViewTemplate) => {
    setEditId(t.id); setName(t.name);
    setStyle(t.layout.style === 'card' ? 'card' : 'document');
    setColumns((t.layout.columns === 1 || t.layout.columns === 3) ? t.layout.columns : 2);
    setMode(t.layout.mode === 'html' ? 'html' : 'fields');
    setHtml(t.layout.html ?? '');
    setViews({ quick: t.layout.views?.quick ?? true, details: t.layout.views?.details ?? true, edit: t.layout.views?.edit ?? true });
    // Preserve saved order incl. headings; append any entity fields not yet in the template.
    const savedKeys = t.layout.fields.map((f) => f.key);
    const savedRows: Row[] = t.layout.fields.map((f) => {
      const def = fields.find((x) => x.key === f.key);
      return { key: f.key, label: f.label ?? def?.label ?? f.key, include: true, width: f.width ?? 'half', isHero: t.layout.heroField === f.key, ...(f.heading ? { heading: true } : {}) };
    });
    const extra: Row[] = fields.filter((f) => !savedKeys.includes(f.key)).map((f) => ({ key: f.key, label: f.label, include: false, width: 'half', isHero: false }));
    setRows([...savedRows, ...extra]);
  };

  const save = async (asQuickCard: boolean) => {
    if (!apiEnabled() || !entity) return;
    setMsg('');
    try {
      const id = editId || `tpl_${rid()}`;
      await api.admin.setTemplate(fabric, id, { entityId: entity.id, name: name.trim() || `${type} card`, layout, isQuickCard: asQuickCard });
      setMsg(asQuickCard ? 'Saved and set as the quick card.' : 'Saved.'); setEditId(id); await loadTemplates(entity.id);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not save.'); }
  };
  const setQuickCard = async (t: ViewTemplate) => {
    try { await api.admin.setTemplate(fabric, t.id, { entityId: t.entityId, name: t.name, layout: t.layout, isQuickCard: true }); await loadTemplates(t.entityId); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not update.'); }
  };
  const del = async (t: ViewTemplate) => { try { await api.admin.deleteTemplate(fabric, t.id); await loadTemplates(t.entityId); } catch { /* */ } };

  const inp: React.CSSProperties = { width: '100%', padding: '7px 9px', borderRadius: 8, border: '1px solid var(--glass-border)', background: '#fff', color: '#1f2937', fontSize: 12.5 };
  const fb = (f: string): React.CSSProperties => ({ fontSize: 12.5, fontWeight: 600, padding: '6px 11px', borderRadius: 8, cursor: 'pointer', border: `1px solid ${f === fabric ? 'var(--accent)' : 'var(--glass-border)'}`, background: f === fabric ? 'var(--accent)' : 'var(--glass)', color: f === fabric ? '#fff' : 'var(--text-secondary)' });
  const btnP: React.CSSProperties = { fontSize: 13, fontWeight: 600, padding: '8px 14px', borderRadius: 9, border: 'none', cursor: 'pointer', background: 'var(--accent)', color: '#fff' };
  const btnS: React.CSSProperties = { fontSize: 12.5, fontWeight: 600, padding: '6px 11px', borderRadius: 8, cursor: 'pointer', border: '1px solid var(--glass-border)', background: 'var(--glass)', color: 'var(--text-secondary)' };

  return (
    <main>
      <h1 className="admin-h1">UI Templates</h1>
      <p className="admin-lead">
        Build a <strong>quick-card template</strong> for any entity: choose which fields show (order,
        width and label), pick the photo field, then <strong>save and mark it as the quick card</strong>
        used to display records of that entity. Stored per fabric.
      </p>

      {!apiEnabled() ? (
        <div className="admin-card" style={{ padding: 18 }}>Connect the live API to manage templates.</div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Fabric</span>
            {FABRICS.map((f) => <button key={f} type="button" style={fb(f)} onClick={() => setFabric(f)}>{FABRIC_LABEL[f]}</button>)}
            <span style={{ marginLeft: 12, fontSize: 12.5, color: 'var(--text-secondary)' }}>Entity</span>
            <select style={{ ...inp, width: 'auto', minWidth: 220 }} value={entity?.id ?? ''} onChange={(e) => setEntityId(e.target.value)}>
              {entities.map((e) => <option key={e.id} value={e.id}>{e.displayName} ({e.id})</option>)}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 18, alignItems: 'start' }}>
            {/* Builder */}
            <section className="admin-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <input style={{ ...inp, flex: 1, minWidth: 160 }} value={name} placeholder="Template name" onChange={(e) => setName(e.target.value)} />
                <button type="button" style={btnS} onClick={() => { setRows(freshRows()); setEditId(''); setStyle('document'); setColumns(2); setMode('fields'); setHtml(''); setViews({ quick: true, details: true, edit: true }); }}>New</button>
                <button type="button" style={btnS} onClick={() => void save(false)}>Save</button>
                <button type="button" style={btnP} onClick={() => void save(true)}>Save &amp; use as quick card</button>
              </div>
              {/* Editor mode: structured fields builder, or a free-form HTML template. */}
              <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                {(['fields', 'html'] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMode(m)}
                    style={{ fontSize: 12.5, fontWeight: 600, padding: '6px 12px', borderRadius: 999, cursor: 'pointer', border: '1px solid ' + (mode === m ? 'var(--accent)' : 'var(--glass-border)'), background: mode === m ? 'var(--accent)' : 'var(--glass)', color: mode === m ? '#fff' : 'var(--text-secondary)' }}>
                    {m === 'fields' ? 'Fields builder' : 'HTML template'}
                  </button>
                ))}
              </div>
              {/* Card style, columns + which record view modes are enabled */}
              <div style={{ display: 'flex', gap: 16, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  Style
                  <select style={{ ...inp, width: 130 }} value={style} onChange={(e) => setStyle(e.target.value as 'document' | 'card')}>
                    <option value="document">Document</option>
                    <option value="card">Plain card</option>
                  </select>
                </label>
                {mode === 'fields' && (
                  <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    Columns
                    <select style={{ ...inp, width: 60 }} value={columns} onChange={(e) => setColumns(Number(e.target.value) as 1 | 2 | 3)}>
                      <option value={1}>1</option><option value={2}>2</option><option value={3}>3</option>
                    </select>
                  </label>
                )}
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span>View modes</span>
                  {(['quick', 'details', 'edit'] as const).map((v) => (
                    <label key={v} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <input type="checkbox" checked={views[v]} onChange={(e) => setViews((s) => ({ ...s, [v]: e.target.checked }))} />
                      {v === 'quick' ? 'Quick' : v === 'details' ? 'All details' : 'Edit'}
                    </label>
                  ))}
                </div>
              </div>

              {mode === 'fields' ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-secondary)', flex: 1 }}>Drag the ⠿ handle to reorder · tick to show · pick one photo field.</span>
                    <button type="button" style={btnS} onClick={addHeading}>+ Section heading</button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 420, overflowY: 'auto' }}>
                    {rows.map((r, i) => (
                      <div key={r.key}
                        onDragOver={(e) => { e.preventDefault(); }}
                        onDrop={(e) => { e.preventDefault(); if (dragIndex !== null) reorder(dragIndex, i); setDragIndex(null); }}
                        style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 8px', borderRadius: 8, background: dragIndex === i ? 'rgba(99,102,241,.18)' : r.heading ? 'rgba(99,102,241,.12)' : r.include ? 'rgba(99,102,241,.06)' : 'transparent', border: '1px solid var(--glass-border)' }}>
                        <span draggable onDragStart={() => setDragIndex(i)} onDragEnd={() => setDragIndex(null)}
                          title="Drag to reorder" style={{ cursor: 'grab', color: 'var(--text-secondary)', fontSize: 15, padding: '0 2px', userSelect: 'none' }}>⠿</span>
                        <input type="checkbox" checked={r.include} onChange={(e) => patch(i, { include: e.target.checked })} title="Show on card" />
                        <input style={{ ...inp, flex: 1, ...(r.heading ? { fontWeight: 700, color: '#6366F1' } : {}) }} value={r.label} placeholder={r.heading ? 'Section heading' : 'Label'} onChange={(e) => patch(i, { label: e.target.value })} />
                        {r.heading ? (
                          <>
                            <span style={{ fontSize: 10.5, color: '#6366F1', fontWeight: 700, minWidth: 70 }}>HEADING</span>
                            <button type="button" style={{ ...btnS, padding: '4px 7px' }} onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))} aria-label="Remove heading">✕</button>
                          </>
                        ) : (
                          <>
                            <code style={{ fontSize: 10.5, color: 'var(--text-secondary)', minWidth: 70 }}>{r.key}</code>
                            <select style={{ ...inp, width: 78 }} value={r.width} onChange={(e) => patch(i, { width: e.target.value as 'full' | 'half' })}>
                              <option value="half">Half</option><option value="full">Full</option>
                            </select>
                            <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 3 }} title="Photo / hero image">
                              <input type="radio" name="hero" checked={r.isHero} onChange={() => patch(i, { isHero: true })} /> photo
                            </label>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 6 }}>
                    Write the card&apos;s HTML. Insert a field value with <code>{'{{fieldKey}}'}</code>. Field values are escaped; scripts are stripped.
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                    {fields.map((f) => (
                      <button key={f.key} type="button" title={`Insert {{${f.key}}}`} style={{ ...btnS, padding: '3px 8px', fontSize: 11 }}
                        onClick={() => setHtml((h) => `${h}{{${f.key}}}`)}>{f.label}</button>
                    ))}
                  </div>
                  <textarea style={{ ...inp, fontFamily: 'monospace', minHeight: 220, resize: 'vertical' }} value={html}
                    placeholder={'<div style="font-weight:700">{{surname}}</div>\n<div>{{firstNames}}</div>'} onChange={(e) => setHtml(e.target.value)} />
                </>
              )}
              {msg && <div style={{ marginTop: 10, fontSize: 12.5, color: msg.includes('Could not') ? '#F97066' : '#10B981' }}>{msg}</div>}
            </section>

            {/* Live preview + saved templates */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <section className="admin-card" style={{ padding: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 10 }}>Live preview · placeholder values</div>
                <RecordQuickCard item={sample} region={region} label={entity?.displayName ?? type} template={layout} compact />
              </section>
              <section className="admin-card" style={{ padding: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 10 }}>Saved templates for this entity</div>
                {templates.length === 0 ? <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>None yet — build one and save.</div> : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {templates.map((t) => (
                      <div key={t.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <b style={{ fontSize: 13 }}>{t.name}</b>
                        {t.isQuickCard && <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: 'rgba(16,185,129,.14)', color: '#10B981' }}>quick card</span>}
                        <span style={{ flex: 1 }} />
                        <button type="button" style={btnS} onClick={() => editTemplate(t)}>Edit</button>
                        {!t.isQuickCard && <button type="button" style={btnS} onClick={() => void setQuickCard(t)}>Use as quick card</button>}
                        <button type="button" style={btnS} onClick={() => void del(t)}>Delete</button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <section className="admin-card" style={{ padding: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 8 }}>Built-in document templates</div>
                {DOCUMENT_TEMPLATES.map((t) => (
                  <div key={`${t.type}.${t.region}`} style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    <b style={{ color: 'var(--text-primary)' }}>{t.name}</b> — <code>{t.type}</code> · {FABRIC_LABEL[t.region]} (used automatically unless overridden by a quick card above)
                  </div>
                ))}
              </section>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
