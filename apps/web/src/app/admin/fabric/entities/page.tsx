'use client';

// Entity Model — the live OneFabric model behind the Information Library, ONE entity per record
// type per jurisdiction. Every field row is EDITABLE: the fabric admin can override the code
// defaults (control, validation pattern, importance/category, required, read-only, sensitivity,
// info) per fabric. Overrides are stored in that fabric's own authored catalog_fields table and
// merged over the defaults here; "Reset" removes the override. Platform-admin only to edit.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeProvider, DataGrid } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { CatalogEntity, CatalogField, RegionCode } from '@anvaya/contracts';
import { fieldsForEntity } from '@anvaya/domain';
import { patternsForScope, type PatternScope } from '@anvaya/contracts';
import { DEFAULT_CONTROL_TYPE_OPTIONS } from '@anvaya/metadata-renderer';
import { infoLibrarySnapshot } from '../../../../lib/info-catalog';
import { Pill, Chips, type Tone } from '../../../../components/cells';
import { api, apiEnabled, ApiError, type AuthoredField, type ValidationPatternItem, type EntityItem } from '../../../../lib/api';
import { ConfirmDelete } from '../../../../components/family/ConfirmDelete';

const SEC_TONE: Record<string, Tone> = { public: 'grey', personal: 'blue', confidential: 'amber', secret: 'red', sensitive: 'red' };
const CRIT_TONE: Record<string, Tone> = { low: 'grey', medium: 'blue', high: 'amber', critical: 'red' };
const REGIONS: RegionCode[] = ['IN', 'UK', 'US'];
// Control type options come ONLY from the control library's registered controls (the
// default registry), so a field can never be assigned a control that doesn't exist.
const CONTROL_TYPES = DEFAULT_CONTROL_TYPE_OPTIONS;
const CATEGORIES = ['primary', 'secondary', 'additional'];
const SECURITY = ['public', 'personal', 'confidential', 'secret', 'sensitive'];

interface Draft { name: string; label: string; dataType: string; controlType: string; validationPatternId: string; category: string; required: boolean; readOnly: boolean; isPrimaryKey: boolean; isForeignKey: boolean; isUnique: boolean; securityLevel: string; info: string; defaultValue: string; isNew?: boolean }

export default function EntityModelPage() {
  const [region, setRegion] = useState<RegionCode>('UK');
  const snapshot = useMemo(() => infoLibrarySnapshot(region), [region]);
  const [selId, setSelId] = useState(snapshot.entities[0]?.id ?? '');

  const [overrides, setOverrides] = useState<Record<string, AuthoredField>>({});
  const [serverPatterns, setServerPatterns] = useState<ValidationPatternItem[]>([]);
  const [authored, setAuthored] = useState<EntityItem[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [newEntity, setNewEntity] = useState<{ id: string; label: string } | null>(null);
  const [confirmEntity, setConfirmEntity] = useState<CatalogEntity | null>(null);
  const [confirmField, setConfirmField] = useState<CatalogField | null>(null);
  const [msg, setMsg] = useState('');

  // The entity list = code-default entities (from the Information Library) MERGED with the
  // fabric's authored entities (added here / in Entity Authoring). Authored ones can be deleted.
  const authoredIds = useMemo(() => new Set(authored.map((e) => e.id)), [authored]);
  const entities = useMemo<CatalogEntity[]>(() => {
    const baseIds = new Set(snapshot.entities.map((e) => e.id));
    const extra = authored.filter((a) => !baseIds.has(a.id)).map((a): CatalogEntity => ({
      id: a.id, name: a.name, displayName: a.label, dataSourceId: 'authored', pkField: 'id', kind: 'primary' as CatalogEntity['kind'],
      defaultClassification: { securityLevel: 'personal', scope: 'family', category: 'primary', retention: 'lifetime', temporal: 'current' },
      auditEnabled: true, isActive: a.status !== 'archived', status: a.status as CatalogEntity['status'], createdAt: a.updatedAt, updatedAt: a.updatedAt,
    }));
    return [...snapshot.entities, ...extra];
  }, [snapshot, authored]);
  const selected = entities.find((e) => e.id === selId) ?? entities[0];
  const defaultFields = useMemo(() => (selected ? fieldsForEntity(snapshot, selected.id) : []), [snapshot, selected]);

  // Authoritatively determine whether this session may edit (platform admin), and who the
  // admin is — so a non-admin sees exactly which account to sign in with.
  useEffect(() => {
    if (!apiEnabled()) return;
    void api.admin.whoami().then((w) => { setCanEdit(w.isPlatformAdmin); setAdminEmail(w.adminEmail); }).catch(() => undefined);
  }, []);

  // Load this fabric's authored overrides + pattern catalogue (platform-admin only).
  const loadOverrides = useCallback(async (r: RegionCode, entityId: string) => {
    if (!apiEnabled() || !entityId) return;
    try {
      const [f, p] = await Promise.all([api.admin.fields(r, entityId), api.admin.patterns(r)]);
      setOverrides(Object.fromEntries(f.fields.map((x) => [x.name, x])));
      setServerPatterns(p.patterns);
    } catch (e) {
      if (e instanceof ApiError && e.status !== 403 && e.status !== 401) setMsg(e.message);
    }
  }, []);
  useEffect(() => { setEditing(null); void loadOverrides(region, selId); }, [region, selId, loadOverrides]);

  // Load the fabric's authored entities (so they appear in the list and can be managed here).
  const loadEntities = useCallback(async (r: RegionCode) => {
    if (!apiEnabled()) return;
    try { setAuthored((await api.admin.entities(r)).entities); } catch { /* not admin / offline */ }
  }, []);
  useEffect(() => { void loadEntities(region); }, [region, loadEntities]);

  const addEntity = async () => {
    if (!newEntity) return;
    const id = newEntity.id.trim();
    if (!/^[a-z0-9_]+$/i.test(id)) { setMsg('Entity id must be letters/numbers/underscore.'); return; }
    try {
      await api.admin.setEntity(region, id, { label: newEntity.label.trim() || id, name: id });
      setMsg(`Added entity ${id}.`); setNewEntity(null); await loadEntities(region); setSelId(id);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not add entity.'); }
  };
  const deleteEntity = async (e: CatalogEntity) => {
    try { await api.admin.deleteEntity(region, e.id); setConfirmEntity(null); setMsg(`Deleted entity ${e.id}.`); await loadEntities(region); setSelId(snapshot.entities[0]?.id ?? ''); }
    catch (err) { setMsg(err instanceof ApiError ? err.message : 'Could not delete entity.'); }
  };
  const openNewField = () => setEditing({
    name: '', label: '', dataType: 'string', controlType: 'text', validationPatternId: '', category: 'primary',
    required: true, readOnly: false, isPrimaryKey: false, isForeignKey: false, isUnique: false,
    securityLevel: 'personal', info: '', defaultValue: '', isNew: true,
  });
  const deleteField = async (f: CatalogField) => {
    if (!selected) return;
    try { await api.admin.deleteField(region, selected.id, `${selected.id}__${f.name}`); setConfirmField(null); setMsg(`Deleted ${f.name}.`); await loadOverrides(region, selected.id); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not delete field.'); }
  };

  // Regex lookup merges the code-default patterns with the fabric's authored patterns.
  const patternById = useMemo(() => {
    const m = new Map<string, { pattern: string; title?: string }>();
    snapshot.validationPatterns.forEach((v) => m.set(v.id, { pattern: v.pattern, title: v.title }));
    serverPatterns.forEach((v) => m.set(v.id, { pattern: v.pattern, title: v.name }));
    return m;
  }, [snapshot, serverPatterns]);

  // Options for the "Validation pattern" selector — the FULL country-specific catalogue (shared
  // source of truth) merged with any admin-authored patterns, so the list is ALWAYS populated
  // and country-correct even before/independent of the server load.
  const patternOptions = useMemo(() => {
    const m = new Map<string, string>();
    patternsForScope(region as PatternScope).forEach((p) => m.set(p.id, p.name));
    serverPatterns.forEach((p) => m.set(p.id, p.name));
    return [...m.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.id.localeCompare(b.id));
  }, [region, serverPatterns]);

  // Effective fields = code defaults with any authored override applied (by field name), PLUS
  // authored-only fields that have no code default (e.g. a field added here / on an authored entity).
  const fields = useMemo(() => {
    const now = Date.now();
    const base = defaultFields.map((f) => {
      const o = overrides[f.name];
      if (!o) return { field: f, overridden: false };
      const merged: CatalogField = {
        ...f,
        controlType: (o.controlType || f.controlType) as CatalogField['controlType'],
        validationPatternId: o.validationPatternId || f.validationPatternId,
        isRequired: o.required,
        isReadOnly: o.readOnly,
        ...(o.info ? { infoText: o.info } : {}),
        classification: { ...f.classification, securityLevel: (o.securityLevel || f.classification.securityLevel) as CatalogField['classification']['securityLevel'], category: (o.category || f.classification.category) as CatalogField['classification']['category'] },
      };
      return { field: merged, overridden: true };
    });
    const defaultNames = new Set(defaultFields.map((f) => f.name));
    const added = Object.values(overrides).filter((o) => !defaultNames.has(o.name)).map((o) => ({
      field: {
        id: `${selId}__${o.name}`, isActive: true, status: 'active', createdAt: now, updatedAt: now,
        entityId: selId, name: o.name, displayName: o.label, dataType: o.dataType as CatalogField['dataType'],
        controlType: o.controlType as CatalogField['controlType'], nullable: !o.required,
        isPrimaryKey: o.isPrimaryKey, isForeignKey: o.isForeignKey, validationPatternId: o.validationPatternId,
        classification: { securityLevel: o.securityLevel as CatalogField['classification']['securityLevel'], scope: 'family', category: o.category as CatalogField['classification']['category'], retention: 'lifetime', temporal: 'current' },
        isRequired: o.required, isReadOnly: o.readOnly, criticality: 'medium' as const,
        search: { quickSearchable: false, advancedSearchable: true, quickView: false },
        ...(o.info ? { infoText: o.info } : {}),
      } as CatalogField,
      overridden: true,
    }));
    return [...base, ...added];
  }, [defaultFields, overrides, selId]);

  const regexOf = (f: CatalogField) => (f.validationPatternId ? patternById.get(f.validationPatternId)?.pattern ?? '' : '');
  const rows = fields.map((x) => x.field);
  const isOverridden = (id: string) => fields.find((x) => x.field.id === id)?.overridden ?? false;

  const openEdit = (f: CatalogField) => {
    const o = overrides[f.name];
    setEditing({
      name: f.name, label: f.displayName, dataType: f.dataType,
      controlType: o?.controlType || f.controlType || 'text',
      validationPatternId: o?.validationPatternId || f.validationPatternId || '',
      category: o?.category || f.classification.category, required: o?.required ?? f.isRequired,
      readOnly: o?.readOnly ?? f.isReadOnly,
      isPrimaryKey: o?.isPrimaryKey ?? f.isPrimaryKey, isForeignKey: o?.isForeignKey ?? f.isForeignKey, isUnique: o?.isUnique ?? false,
      securityLevel: o?.securityLevel || f.classification.securityLevel,
      info: o?.info || (f.infoText ?? ''), defaultValue: o?.defaultValue || '',
    });
    setMsg('');
  };
  const save = async () => {
    if (!editing || !selected) return;
    const name = editing.name.trim();
    if (editing.isNew && !/^[a-zA-Z0-9_]+$/.test(name)) { setMsg('Field name must be letters/numbers/underscore (no spaces).'); return; }
    try {
      await api.admin.setField(region, selected.id, {
        name, label: editing.label, dataType: editing.dataType, controlType: editing.controlType,
        validationPatternId: editing.validationPatternId, category: editing.category, required: editing.required,
        readOnly: editing.readOnly, isPrimaryKey: editing.isPrimaryKey, isForeignKey: editing.isForeignKey, isUnique: editing.isUnique,
        securityLevel: editing.securityLevel, info: editing.info, defaultValue: editing.defaultValue,
      });
      setMsg(editing.isNew ? `Added field ${name}.` : `Saved override for ${name}.`); setEditing(null); await loadOverrides(region, selected.id);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not save.'); }
  };
  const resetToDefault = async () => {
    if (!editing || !selected) return;
    try { await api.admin.deleteField(region, selected.id, `${selected.id}__${editing.name}`); setMsg(`Reset ${editing.name} to default.`); setEditing(null); await loadOverrides(region, selected.id); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not reset.'); }
  };

  const yn = (b: boolean) => (b ? 'Yes' : '—');
  const columns: GridDataSource<CatalogField>['columns'] = [
    { key: 'name', header: 'Name' },
    { key: 'displayName', header: 'Label' },
    { key: 'dataType', header: 'Type' },
    { key: 'controlType', header: 'Control' },
    { key: 'validation', header: 'Validation (regex)', value: (f) => regexOf(f), sortable: false },
    { key: 'required', header: 'Required', value: (f) => yn(f.isRequired) },
    { key: 'readOnly', header: 'Read-only', value: (f) => yn(f.isReadOnly) },
    { key: 'key', header: 'Key', value: (f) => [f.isPrimaryKey ? 'PK' : '', f.isForeignKey ? 'FK' : ''].filter(Boolean).join(' ') || '—', sortable: false },
    { key: 'securityLevel', header: 'Sensitivity', value: (f) => f.classification.securityLevel },
    { key: 'category', header: 'Importance', value: (f) => f.classification.category },
    { key: 'compliance', header: 'Compliance', value: (f) => (f.compliance?.pii ? `${f.compliance.regimes.join('+')}` : '—'), sortable: false },
    { key: 'status', header: 'Status', value: (f) => f.status },
    { key: 'edit', header: '', value: () => '', sortable: false },
  ];
  const src: GridDataSource<CatalogField> = useMemo(() => ({ columns, rows }), [rows]);

  const entityBtn = (e: CatalogEntity): React.CSSProperties => ({
    display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer', fontSize: 13, fontWeight: e.id === selId ? 700 : 500,
    padding: '7px 11px', borderRadius: 9, marginBottom: 3, border: `1px solid ${e.id === selId ? 'var(--accent)' : 'transparent'}`,
    background: e.id === selId ? 'rgba(99,102,241,.16)' : 'transparent', color: e.id === selId ? '#fff' : 'var(--text-secondary)',
  });
  const chip = (active: boolean): React.CSSProperties => ({
    fontSize: 12.5, fontWeight: 600, padding: '6px 12px', borderRadius: 9, cursor: 'pointer',
    border: `1px solid ${active ? 'var(--accent)' : 'var(--glass-border)'}`, background: active ? 'var(--accent)' : 'var(--glass)', color: active ? '#fff' : 'var(--text-secondary)',
  });
  const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--glass-border)', background: '#fff', color: '#1f2937', fontSize: 13 };
  const btnP: React.CSSProperties = { fontSize: 13, fontWeight: 600, padding: '8px 14px', borderRadius: 9, border: 'none', cursor: 'pointer', background: 'var(--accent)', color: '#fff' };
  const btnS: React.CSSProperties = { fontSize: 12.5, fontWeight: 600, padding: '6px 11px', borderRadius: 8, cursor: 'pointer', border: '1px solid var(--glass-border)', background: 'var(--glass)', color: 'var(--text-secondary)' };

  return (
    <main>
      <h1 className="admin-h1">Entity Model</h1>
      <p className="admin-lead">
        The live OneFabric model behind the Information Library — one <strong>entity per record type</strong>
        per jurisdiction. Each field row is <strong>editable</strong>: override the defaults for this fabric
        (control, validation pattern, importance, required, sensitivity, info). {entities.length} entities ·
        {snapshot.fields.length} fields. {canEdit ? '' : ` (Editing is restricted to the platform admin${adminEmail ? ` — sign in as ${adminEmail}` : ''}.)`}
      </p>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}>
        <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Jurisdiction</span>
        {REGIONS.map((r) => <button key={r} type="button" style={chip(r === region)} onClick={() => setRegion(r)}>{r}</button>)}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 300px) 1fr', gap: 18, alignItems: 'start' }}>
        <div className="admin-card" style={{ padding: 12, maxHeight: '70vh', overflowY: 'auto' }}>
          {entities.map((e) => (
            <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button type="button" style={{ ...entityBtn(e), flex: 1 }} onClick={() => setSelId(e.id)}>
                {e.displayName}{authoredIds.has(e.id) && <span style={{ fontSize: 10, fontWeight: 700, color: '#7C5CFC', marginLeft: 6 }}>authored</span>}
              </button>
              {canEdit && authoredIds.has(e.id) && (
                <button type="button" style={{ ...btnS, padding: '5px 8px' }} title="Delete entity" onClick={() => setConfirmEntity(e)}>✕</button>
              )}
            </div>
          ))}
          {canEdit && (
            newEntity ? (
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input style={inp} placeholder="entity id (e.g. e_membership)" value={newEntity.id} onChange={(e) => setNewEntity({ ...newEntity, id: e.target.value })} />
                <input style={inp} placeholder="Label" value={newEntity.label} onChange={(e) => setNewEntity({ ...newEntity, label: e.target.value })} />
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" style={btnP} onClick={addEntity}>Add</button>
                  <button type="button" style={btnS} onClick={() => setNewEntity(null)}>Cancel</button>
                </div>
              </div>
            ) : (
              <button type="button" style={{ ...btnS, width: '100%', marginTop: 8 }} onClick={() => setNewEntity({ id: '', label: '' })}>+ Add entity</button>
            )
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {selected && (
            <div className="admin-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: 17 }}>{selected.displayName}</h2>
                <code style={{ fontSize: 12 }}>{selected.id}</code>
                <Pill label={selected.defaultClassification.securityLevel} tone={SEC_TONE[selected.defaultClassification.securityLevel] ?? 'grey'} />
                <span style={{ flex: 1 }} />
                {canEdit && <button type="button" style={btnP} onClick={openNewField}>+ Add field</button>}
              </div>
              <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, fontSize: 13, color: 'var(--text-secondary)' }}>
                <Fact label="Data source" value="Information Library" />
                <Fact label="Fields" value={String(defaultFields.length)} />
                <Fact label="Overrides (this fabric)" value={String(Object.keys(overrides).length)} />
                <Fact label="Status" value={`${selected.status}${selected.isActive ? ' · active' : ''}`} />
              </div>
            </div>
          )}

          {editing && (
            <div style={{ position: 'fixed', inset: 0, zIndex: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(8,12,24,.6)', padding: 20 }} onClick={() => setEditing(null)}>
            <div className="admin-card" style={{ padding: 18, maxWidth: 680, width: '100%', maxHeight: '88vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
              <h3 style={{ margin: '0 0 4px', fontSize: 15 }}>{editing.isNew ? `Add field (${region})` : <>Override field — <code>{editing.name}</code> ({region})</>}</h3>
              {!canEdit && <p style={{ margin: '0 0 10px', fontSize: 12, color: '#9A6700' }}>Editing is restricted to the platform admin{adminEmail ? ` — sign in as ${adminEmail}` : ''}.</p>}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {editing.isNew && <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600 }}>Field name (no spaces)</span><input style={inp} value={editing.name} placeholder="e.g. accountNumber" onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>}
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600 }}>Label</span><input style={inp} value={editing.label} onChange={(e) => setEditing({ ...editing, label: e.target.value })} /></label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600 }}>Control type</span><select style={inp} value={editing.controlType} onChange={(e) => setEditing({ ...editing, controlType: e.target.value })}>{CONTROL_TYPES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600 }}>Validation pattern</span><select style={inp} value={editing.validationPatternId} onChange={(e) => setEditing({ ...editing, validationPatternId: e.target.value })}><option value="">(default)</option>{patternOptions.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}</select></label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600 }}>Importance</span><select style={inp} value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value, required: e.target.value === 'primary' })}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600 }}>Sensitivity</span><select style={inp} value={editing.securityLevel} onChange={(e) => setEditing({ ...editing, securityLevel: e.target.value })}>{SECURITY.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
                <div style={{ display: 'flex', gap: 16, alignItems: 'end', flexWrap: 'wrap', gridColumn: '1 / -1' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={editing.required} onChange={(e) => setEditing({ ...editing, required: e.target.checked })} /> Required</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={editing.readOnly} onChange={(e) => setEditing({ ...editing, readOnly: e.target.checked })} /> Read-only</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={editing.isPrimaryKey} onChange={(e) => setEditing({ ...editing, isPrimaryKey: e.target.checked })} /> Primary key</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={editing.isForeignKey} onChange={(e) => setEditing({ ...editing, isForeignKey: e.target.checked })} /> Foreign key</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={editing.isUnique} onChange={(e) => setEditing({ ...editing, isUnique: e.target.checked })} /> Unique</label>
                </div>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600 }}>Default value</span><input style={inp} value={editing.defaultValue} placeholder="(optional)" onChange={(e) => setEditing({ ...editing, defaultValue: e.target.value })} /></label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, gridColumn: '1 / -1' }}><span style={{ fontSize: 12, fontWeight: 600 }}>Info / help text</span><input style={inp} value={editing.info} onChange={(e) => setEditing({ ...editing, info: e.target.value })} /></label>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button type="button" style={btnP} onClick={save}>{editing.isNew ? 'Add field' : 'Save override'}</button>
                {!editing.isNew && <button type="button" style={btnS} onClick={resetToDefault}>Reset to default</button>}
                <button type="button" style={btnS} onClick={() => setEditing(null)}>Cancel</button>
              </div>
            </div>
            </div>
          )}

          <ThemeProvider>
            <DataGrid
              source={src}
              title={`Fields — ${selected?.displayName ?? '—'}`}
              theme="graphite"
              pageSize={20}
              rowKey={(f) => f.id}
              searchPlaceholder="Search fields…"
              allowViewToggle={false}
              cellRenderers={{
                dataType: (f) => <code style={{ fontSize: 12.5 }}>{f.dataType}</code>,
                controlType: (f) => <code style={{ fontSize: 12.5 }}>{f.controlType ?? '—'}</code>,
                validation: (f) => { const re = regexOf(f); return re ? <code style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{re}</code> : <span style={{ color: '#98A2B3' }}>—</span>; },
                securityLevel: (f) => <Pill label={f.classification.securityLevel} tone={SEC_TONE[f.classification.securityLevel] ?? 'grey'} />,
                category: (f) => <Pill label={f.classification.category} tone={f.classification.category === 'primary' ? 'blue' : 'grey'} />,
                compliance: (f) => (f.compliance?.pii ? <Chips items={[...f.compliance.regimes, ...(f.compliance.special ? ['special'] : [])]} tone={f.compliance.special ? 'red' : 'amber'} /> : <span style={{ color: '#98A2B3' }}>—</span>),
                edit: (f) => (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {isOverridden(f.id) ? <span title="Overridden / authored for this fabric" style={{ width: 7, height: 7, borderRadius: 999, background: '#7C5CFC', display: 'inline-block' }} /> : null}
                    <button type="button" style={btnS} title="Edit / override" onClick={() => openEdit(f)}>Edit</button>
                    {canEdit && isOverridden(f.id) && <button type="button" style={{ ...btnS, color: '#B11F1F' }} title="Delete this field/override" onClick={() => setConfirmField(f)}>Delete</button>}
                  </span>
                ),
              }}
            />
          </ThemeProvider>
          {msg && <div style={{ fontSize: 13, color: msg.includes('Could not') ? '#F97066' : '#067647' }}>{msg}</div>}
        </div>
      </div>

      {confirmEntity && (
        <ConfirmDelete title={`Delete entity “${confirmEntity.displayName}”`}
          detail="Removes this authored entity and its field definitions for this fabric. Records already filed are not deleted."
          onCancel={() => setConfirmEntity(null)} onConfirm={() => deleteEntity(confirmEntity)} />
      )}
      {confirmField && (
        <ConfirmDelete title={`Delete field “${confirmField.displayName}”`}
          detail="Removes this field's authored definition/override for this fabric (the code default, if any, returns)."
          onCancel={() => setConfirmField(null)} onConfirm={() => deleteField(confirmField)} />
      )}
    </main>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.04em', opacity: .7 }}>{label}</div>
      <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>{value}</div>
    </div>
  );
}
