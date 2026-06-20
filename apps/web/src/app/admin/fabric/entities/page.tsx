'use client';

// Entity Model — a DYNAMIC, live view of the OneFabric Information-Library entity model:
// each record type as a catalogued entity, with the base → per-country inheritance tree,
// every entity's fields, and its relationships. Built straight from infoLibrarySnapshot so it
// never drifts from the code. Read-only; jurisdiction-switchable.

import { useMemo, useState } from 'react';
import { ThemeProvider, DataGrid } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { CatalogEntity, CatalogField, RegionCode } from '@anvaya/contracts';
import { fieldsForEntity } from '@anvaya/domain';
import { infoLibrarySnapshot } from '../../../../lib/info-catalog';
import { Pill, Chips, type Tone } from '../../../../components/cells';

const SEC_TONE: Record<string, Tone> = { public: 'grey', personal: 'blue', confidential: 'amber', secret: 'red', sensitive: 'red' };
const CRIT_TONE: Record<string, Tone> = { low: 'grey', medium: 'blue', high: 'amber', critical: 'red' };
const REGIONS: RegionCode[] = ['IN', 'UK', 'US'];

export default function EntityModelPage() {
  const [region, setRegion] = useState<RegionCode>('UK');
  const snapshot = useMemo(() => infoLibrarySnapshot(region), [region]);

  // Inheritance tree: top-level = entities with no parent (base + uniform); children grouped
  // under their parent (the per-country specialisations).
  const tops = snapshot.entities.filter((e) => !e.parentId);
  const childrenOf = (id: string) => snapshot.entities.filter((e) => e.parentId === id);

  const [selId, setSelId] = useState(tops[0]?.id ?? '');
  const selected = snapshot.entities.find((e) => e.id === selId) ?? tops[0];
  const ownFields = useMemo(() => (selected ? fieldsForEntity(snapshot, selected.id) : []), [snapshot, selected]);
  const parent = selected?.parentId ? snapshot.entities.find((e) => e.id === selected.parentId) : undefined;
  const parentFields = parent ? fieldsForEntity(snapshot, parent.id) : [];
  const kids = selected ? childrenOf(selected.id) : [];

  const patternById = useMemo(() => new Map(snapshot.validationPatterns.map((v) => [v.id, v])), [snapshot]);
  const regexOf = (f: CatalogField) => (f.validationPatternId ? patternById.get(f.validationPatternId)?.pattern ?? '' : '');

  const yn = (b: boolean) => (b ? 'Yes' : '—');
  const columns: GridDataSource<CatalogField>['columns'] = [
    { key: 'name', header: 'Name' },
    { key: 'displayName', header: 'Label' },
    { key: 'dataType', header: 'Type' },
    { key: 'controlType', header: 'Control' },
    { key: 'validation', header: 'Validation (regex)', value: (f) => regexOf(f), sortable: false },
    { key: 'required', header: 'Required', value: (f) => yn(f.isRequired) },
    { key: 'readOnly', header: 'Read-only', value: (f) => yn(f.isReadOnly) },
    { key: 'nullable', header: 'Nullable', value: (f) => yn(f.nullable) },
    { key: 'securityLevel', header: 'Sensitivity', value: (f) => f.classification.securityLevel },
    { key: 'compliance', header: 'Compliance', value: (f) => (f.compliance?.pii ? `${f.compliance.regimes.join('+')}${f.compliance.special ? ' (special)' : ''}` : '—'), sortable: false },
    { key: 'temporal', header: 'Temporal', value: (f) => f.classification.temporal },
    { key: 'criticality', header: 'Criticality' },
    { key: 'jurisdiction', header: 'Jurisdiction', value: (f) => f.jurisdiction ?? '' },
    { key: 'status', header: 'Status', value: (f) => f.status },
    { key: 'updated', header: 'Updated', value: (f) => `${f.updatedBy ?? ''} ${new Date(f.updatedAt).toISOString().slice(0, 10)}` },
  ];
  const src: GridDataSource<CatalogField> = useMemo(() => ({ columns, rows: ownFields }), [ownFields]);

  const chip = (active: boolean): React.CSSProperties => ({
    fontSize: 12.5, fontWeight: 600, padding: '6px 12px', borderRadius: 9, cursor: 'pointer',
    border: `1px solid ${active ? 'var(--accent)' : 'var(--glass-border)'}`,
    background: active ? 'var(--accent)' : 'var(--glass)', color: active ? '#fff' : 'var(--text-secondary)',
  });
  const entityBtn = (e: CatalogEntity, child = false): React.CSSProperties => ({
    display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer',
    fontSize: 13, fontWeight: e.id === selId ? 700 : 500, marginLeft: child ? 16 : 0,
    padding: '7px 11px', borderRadius: 9, marginBottom: 3,
    border: `1px solid ${e.id === selId ? 'var(--accent)' : 'transparent'}`,
    background: e.id === selId ? 'rgba(99,102,241,.16)' : 'transparent',
    color: e.id === selId ? '#fff' : 'var(--text-secondary)',
  });

  const counts = { entities: snapshot.entities.length, fields: snapshot.fields.length, types: tops.length };

  return (
    <main>
      <h1 className="admin-h1">Entity Model</h1>
      <p className="admin-lead">
        The live OneFabric model behind the Information Library — every record type as a
        catalogued <strong>entity</strong> with typed fields. Documents that differ by country
        are an abstract <strong>base entity</strong> (shared fields) with a <strong>per-country
        entity</strong> that inherits it and adds only the country deltas. Switch jurisdiction to
        see the country variants. {counts.entities} entities · {counts.fields} fields.
      </p>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}>
        <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Jurisdiction</span>
        {REGIONS.map((r) => (
          <button key={r} type="button" style={chip(r === region)} onClick={() => setRegion(r)}>{r}</button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 300px) 1fr', gap: 18, alignItems: 'start' }}>
        {/* Inheritance tree */}
        <div className="admin-card" style={{ padding: 12, maxHeight: '70vh', overflowY: 'auto' }}>
          {tops.map((e) => (
            <div key={e.id}>
              <button type="button" style={entityBtn(e)} onClick={() => setSelId(e.id)}>
                {e.displayName}
              </button>
              {childrenOf(e.id).map((c) => (
                <button key={c.id} type="button" style={entityBtn(c, true)} onClick={() => setSelId(c.id)}>
                  ↳ {c.displayName}
                </button>
              ))}
            </div>
          ))}
        </div>

        {/* Selected entity detail */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {selected && (
            <div className="admin-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: 17 }}>{selected.displayName}</h2>
                <code style={{ fontSize: 12 }}>{selected.id}</code>
                <Pill label={selected.defaultClassification.securityLevel} tone={SEC_TONE[selected.defaultClassification.securityLevel] ?? 'grey'} />
              </div>
              <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, fontSize: 13, color: 'var(--text-secondary)' }}>
                <Fact label="Data source" value="Information Library" />
                <Fact label="Own fields" value={String(ownFields.length)} />
                {parent
                  ? <Fact label="Inherits from" value={`${parent.displayName} (+${parentFields.length} fields)`} />
                  : <Fact label="Inherited by" value={kids.length ? `${kids.length} country entit${kids.length === 1 ? 'y' : 'ies'}` : '—'} />}
                <Fact label="Effective fields" value={String(ownFields.length + parentFields.length)} />
                <Fact label="Status" value={`${selected.status}${selected.isActive ? ' · active' : ''}`} />
                <Fact label="Temporal" value={selected.defaultClassification.temporal} />
                <Fact label="Created" value={`${selected.createdBy ?? '—'} · ${new Date(selected.createdAt).toISOString().slice(0, 10)}`} />
                <Fact label="Updated" value={`${selected.updatedBy ?? '—'} · ${new Date(selected.updatedAt).toISOString().slice(0, 10)}`} />
              </div>
              {/* Relationships */}
              <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {parent && <Chips items={[`inherits → ${parent.id}`]} tone="blue" />}
                {kids.length > 0 && <Chips items={kids.map((k) => `specialised by → ${k.id}`)} tone="grey" />}
                <Chips items={['held by → Person (HOLDS)', 'filed in → Circle']} tone="grey" />
              </div>
            </div>
          )}

          <ThemeProvider>
            <DataGrid
              source={src}
              title={parent ? `Country-specific fields (added on top of ${parent.displayName})` : 'Fields'}
              theme="graphite"
              pageSize={12}
              rowKey={(f) => f.id}
              searchPlaceholder="Search fields…"
              allowViewToggle={false}
              cellRenderers={{
                dataType: (f) => <code style={{ fontSize: 12.5 }}>{f.dataType}</code>,
                controlType: (f) => <code style={{ fontSize: 12.5 }}>{f.controlType ?? '—'}</code>,
                validation: (f) => {
                  const re = regexOf(f);
                  return re ? <code style={{ fontSize: 11.5, color: 'var(--text-secondary)' }} title={patternById.get(f.validationPatternId ?? '')?.title ?? ''}>{re}</code> : <span style={{ color: '#98A2B3' }}>—</span>;
                },
                securityLevel: (f) => <Pill label={f.classification.securityLevel} tone={SEC_TONE[f.classification.securityLevel] ?? 'grey'} />,
                compliance: (f) => (f.compliance?.pii
                  ? <Chips items={[...f.compliance.regimes, ...(f.compliance.special ? ['special'] : [])]} tone={f.compliance.special ? 'red' : 'amber'} />
                  : <span style={{ color: '#98A2B3' }}>—</span>),
                criticality: (f) => <Pill label={f.criticality} tone={CRIT_TONE[f.criticality] ?? 'grey'} />,
              }}
            />
          </ThemeProvider>
        </div>
      </div>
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
