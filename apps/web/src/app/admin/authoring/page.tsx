'use client';

// Platform Admin → Entity Authoring. The fabric admin defines the entity model per fabric:
// add/edit entities and their fields, assign a validation pattern to each field, and set every
// per-field option (control type, importance/category, required, classification, info text).
// Common holds defaults; each country fabric can override. Platform admin only.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { patternsForScope, type PatternScope } from '@anvaya/contracts';
import { DEFAULT_CONTROL_TYPE_OPTIONS } from '@anvaya/metadata-renderer';
import { api, apiEnabled, ApiError, type EntityItem, type AuthoredField, type ValidationPatternItem, type FieldInput } from '@/lib/api';

const FABRIC_LABEL: Record<string, string> = { MAIN: 'Main (gateway)', IN: '🇮🇳 India', UK: '🇬🇧 UK', US: '🇺🇸 USA' };
const FABRICS = ['MAIN', 'IN', 'UK', 'US'];
// Control type options come ONLY from the control library's registered controls.
const CONTROL_TYPES = DEFAULT_CONTROL_TYPE_OPTIONS;
const DATA_TYPES = ['string', 'text', 'date', 'integer', 'decimal', 'boolean'];
const CATEGORIES = ['primary', 'secondary', 'additional'];
const SECURITY = ['public', 'personal', 'confidential', 'secret', 'sensitive'];
const EMPTY_FIELD: FieldInput = { name: '', label: '', dataType: 'string', controlType: 'text', validationPatternId: '', category: 'primary', required: false, readOnly: false, securityLevel: 'personal', info: '', defaultValue: '', options: [] };

export default function AuthoringPage() {
  const [fabric, setFabric] = useState('MAIN');
  const [entities, setEntities] = useState<EntityItem[]>([]);
  const [patterns, setPatterns] = useState<ValidationPatternItem[]>([]);
  const [selId, setSelId] = useState('');
  const [fields, setFields] = useState<AuthoredField[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [newEntity, setNewEntity] = useState({ id: '', label: '' });
  const [fieldDraft, setFieldDraft] = useState<FieldInput>({ ...EMPTY_FIELD });
  const [editingField, setEditingField] = useState('');

  // Pattern selector options — the FULL country-specific catalogue (shared source of truth)
  // merged with admin-authored patterns, so the mandatory pattern list is ALWAYS populated.
  const patternOptions = useMemo(() => {
    const scope: PatternScope = fabric === 'IN' || fabric === 'UK' || fabric === 'US' ? fabric : 'COMMON';
    const m = new Map<string, string>();
    patternsForScope(scope).forEach((p) => m.set(p.id, p.name));
    patterns.forEach((p) => m.set(p.id, p.name));
    return [...m.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.id.localeCompare(b.id));
  }, [fabric, patterns]);

  const load = useCallback(async (f: string) => {
    setLoading(true); setError('');
    try {
      const [ents, pats] = await Promise.all([api.admin.entities(f), api.admin.patterns(f)]);
      setEntities(ents.entities); setPatterns(pats.patterns);
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (apiEnabled()) void load(fabric); }, [fabric, load]);

  const loadFields = useCallback(async (entityId: string) => {
    setSelId(entityId);
    try { setFields((await api.admin.fields(fabric, entityId)).fields); } catch { setFields([]); }
  }, [fabric]);

  const addEntity = async () => {
    const id = newEntity.id.trim();
    if (!id) return;
    try { await api.admin.setEntity(fabric, id, { name: id, label: newEntity.label.trim() || id }); setNewEntity({ id: '', label: '' }); await load(fabric); setMsg('Entity saved.'); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not save entity.'); }
  };
  const delEntity = async (id: string) => { try { await api.admin.deleteEntity(fabric, id); if (selId === id) { setSelId(''); setFields([]); } await load(fabric); } catch { /* noop */ } };

  const editField = (f: AuthoredField) => { setEditingField(f.id); setFieldDraft({ name: f.name, label: f.label, dataType: f.dataType, controlType: f.controlType, validationPatternId: f.validationPatternId, category: f.category, required: f.required, readOnly: f.readOnly, securityLevel: f.securityLevel, info: f.info, defaultValue: f.defaultValue, options: f.options }); };
  const newField = () => { setEditingField('__new__'); setFieldDraft({ ...EMPTY_FIELD }); };
  const saveField = async () => {
    if (!selId || !fieldDraft.name.trim()) { setMsg('Field name is required.'); return; }
    if (!fieldDraft.validationPatternId) { setMsg('A validation pattern is mandatory for every field — pick the country-specific one.'); return; }
    try { await api.admin.setField(fabric, selId, fieldDraft); setEditingField(''); setFieldDraft({ ...EMPTY_FIELD }); await loadFields(selId); setMsg('Field saved.'); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not save field.'); }
  };
  const delField = async (id: string) => { try { await api.admin.deleteField(fabric, selId, id); await loadFields(selId); } catch { /* noop */ } };

  const fb = (f: string): React.CSSProperties => ({ fontSize: 13, fontWeight: 600, padding: '7px 13px', borderRadius: 9, cursor: 'pointer', border: `1px solid ${f === fabric ? 'var(--accent)' : 'var(--glass-border)'}`, background: f === fabric ? 'var(--accent)' : 'var(--glass)', color: f === fabric ? '#fff' : 'var(--text-secondary)' });
  const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--glass-border)', background: '#fff', color: '#1f2937', fontSize: 13 };
  const btnP: React.CSSProperties = { fontSize: 13, fontWeight: 600, padding: '8px 14px', borderRadius: 9, border: 'none', cursor: 'pointer', background: 'var(--accent)', color: '#fff' };
  const btnS: React.CSSProperties = { fontSize: 12.5, fontWeight: 600, padding: '6px 11px', borderRadius: 8, cursor: 'pointer', border: '1px solid var(--glass-border)', background: 'var(--glass)', color: 'var(--text-secondary)' };
  const lbl = (t: string) => <span style={{ fontSize: 12, fontWeight: 600 }}>{t}</span>;

  return (
    <main>
      <h1 className="admin-h1">Entity Authoring</h1>
      <p className="admin-lead">Define the entity model per fabric — add entities and fields, assign a validation pattern, and set each field&apos;s control, importance, required, classification and info. Common holds defaults; each country can override.</p>

      {!apiEnabled() ? (
        <div className="admin-card" style={{ padding: 18 }}>Connect the live API to author the entity model.</div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Fabric</span>
            {FABRICS.map((f) => <button key={f} type="button" style={fb(f)} onClick={() => { setFabric(f); setSelId(''); setFields([]); }}>{FABRIC_LABEL[f]}</button>)}
          </div>
          {error && <div className="admin-card" style={{ padding: 16, color: '#F97066', marginBottom: 14 }}>{error}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,300px) 1fr', gap: 18, alignItems: 'start' }}>
            {/* Entities list */}
            <div className="admin-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '.04em', opacity: .7, marginBottom: 8 }}>Entities</div>
              {loading ? <div style={{ fontSize: 13 }}>Loading…</div> : entities.map((e) => (
                <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                  <button type="button" onClick={() => loadFields(e.id)} style={{ flex: 1, textAlign: 'left', fontSize: 13, fontWeight: e.id === selId ? 700 : 500, padding: '7px 10px', borderRadius: 8, cursor: 'pointer', border: `1px solid ${e.id === selId ? 'var(--accent)' : 'transparent'}`, background: e.id === selId ? 'rgba(99,102,241,.16)' : 'transparent', color: e.id === selId ? '#fff' : 'var(--text-secondary)' }}>{e.label}<br /><code style={{ fontSize: 10.5, opacity: .7 }}>{e.id}</code></button>
                  <button type="button" style={btnS} onClick={() => delEntity(e.id)} title="Delete">✕</button>
                </div>
              ))}
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input style={inp} placeholder="id (e.g. e_passport)" value={newEntity.id} onChange={(ev) => setNewEntity({ ...newEntity, id: ev.target.value })} />
                <input style={inp} placeholder="Label (e.g. Passport)" value={newEntity.label} onChange={(ev) => setNewEntity({ ...newEntity, label: ev.target.value })} />
                <button type="button" style={btnP} onClick={addEntity}>+ Add entity</button>
              </div>
            </div>

            {/* Fields of the selected entity */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {!selId ? (
                <div className="admin-card" style={{ padding: 18, color: 'var(--text-secondary)' }}>Select an entity to author its fields.</div>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <h2 style={{ margin: 0, fontSize: 16 }}>{entities.find((e) => e.id === selId)?.label ?? selId}</h2>
                    <span style={{ flex: 1 }} />
                    {editingField !== '__new__' && <button type="button" style={btnP} onClick={newField}>+ Add field</button>}
                  </div>

                  {(editingField === '__new__' || editingField) && (
                    <section className="admin-card" style={{ padding: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{lbl('Field name')}<input style={inp} value={fieldDraft.name} disabled={editingField !== '__new__'} placeholder="number" onChange={(e) => setFieldDraft({ ...fieldDraft, name: e.target.value })} /></label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{lbl('Label')}<input style={inp} value={fieldDraft.label} placeholder="Passport number" onChange={(e) => setFieldDraft({ ...fieldDraft, label: e.target.value })} /></label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{lbl('Control type')}<select style={inp} value={fieldDraft.controlType} onChange={(e) => setFieldDraft({ ...fieldDraft, controlType: e.target.value })}>{CONTROL_TYPES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{lbl('Data type')}<select style={inp} value={fieldDraft.dataType} onChange={(e) => setFieldDraft({ ...fieldDraft, dataType: e.target.value })}>{DATA_TYPES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{lbl('Validation pattern *')}<select style={inp} value={fieldDraft.validationPatternId} onChange={(e) => setFieldDraft({ ...fieldDraft, validationPatternId: e.target.value })}><option value="">(required — pick one)</option>{patternOptions.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}</select></label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{lbl('Category (importance)')}<select style={inp} value={fieldDraft.category} onChange={(e) => setFieldDraft({ ...fieldDraft, category: e.target.value, required: e.target.value === 'primary' })}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{lbl('Classification')}<select style={inp} value={fieldDraft.securityLevel} onChange={(e) => setFieldDraft({ ...fieldDraft, securityLevel: e.target.value })}>{SECURITY.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, alignSelf: 'end' }}><input type="checkbox" checked={!!fieldDraft.required} onChange={(e) => setFieldDraft({ ...fieldDraft, required: e.target.checked })} /> Required</label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{lbl('Default value')}<input style={inp} value={fieldDraft.defaultValue ?? ''} placeholder="(optional)" onChange={(e) => setFieldDraft({ ...fieldDraft, defaultValue: e.target.value })} /></label>
                      {fieldDraft.controlType === 'dropdown' && <label style={{ display: 'flex', flexDirection: 'column', gap: 4, gridColumn: '1 / -1' }}>{lbl('Options (comma-separated)')}<input style={inp} value={(fieldDraft.options ?? []).join(', ')} onChange={(e) => setFieldDraft({ ...fieldDraft, options: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></label>}
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, gridColumn: '1 / -1' }}>{lbl('Info / help text')}<input style={inp} value={fieldDraft.info} onChange={(e) => setFieldDraft({ ...fieldDraft, info: e.target.value })} /></label>
                      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
                        <button type="button" style={btnP} onClick={saveField}>Save field</button>
                        <button type="button" style={btnS} onClick={() => { setEditingField(''); setFieldDraft({ ...EMPTY_FIELD }); }}>Cancel</button>
                      </div>
                    </section>
                  )}

                  <div className="admin-card" style={{ padding: 0, overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                      <thead><tr style={{ textAlign: 'left', color: 'var(--text-secondary)' }}>{['Field', 'Control', 'Pattern', 'Category', 'Req', 'Class', ''].map((h) => <th key={h} style={{ padding: '9px 10px', borderBottom: '1px solid var(--glass-border)', fontSize: 11, textTransform: 'uppercase' }}>{h}</th>)}</tr></thead>
                      <tbody>
                        {fields.map((f) => (
                          <tr key={f.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                            <td style={{ padding: '8px 10px' }}>{f.label}<br /><code style={{ fontSize: 10.5, opacity: .6 }}>{f.name}</code></td>
                            <td style={{ padding: '8px 10px' }}>{f.controlType}</td>
                            <td style={{ padding: '8px 10px' }}><code style={{ fontSize: 11 }}>{f.validationPatternId || '—'}</code></td>
                            <td style={{ padding: '8px 10px' }}>{f.category}</td>
                            <td style={{ padding: '8px 10px' }}>{f.required ? '✓' : '—'}</td>
                            <td style={{ padding: '8px 10px' }}>{f.securityLevel}</td>
                            <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}><button type="button" style={btnS} onClick={() => editField(f)}>Edit</button> <button type="button" style={btnS} onClick={() => delField(f.id)}>✕</button></td>
                          </tr>
                        ))}
                        {fields.length === 0 && <tr><td colSpan={7} style={{ padding: '14px 10px', color: 'var(--text-secondary)' }}>No fields yet — add one.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
          {msg && <div style={{ marginTop: 12, fontSize: 13, color: msg.includes('Could not') || msg.includes('required') ? '#F97066' : '#067647' }}>{msg}</div>}
        </>
      )}
    </main>
  );
}
