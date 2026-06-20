'use client';

// Catalog Explorer — browse the OneFabric catalog: data source → entities → fields, with
// each field's governance (classification, jurisdiction, criticality, searchability). The
// tree is read with the real domain selectors over a CatalogSnapshot. Read-only. Demo data.

import { useMemo, useState } from 'react';
import { ThemeProvider, DataGrid } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { CatalogField, CatalogSnapshot, RegionCode } from '@anvaya/contracts';
import { entitiesForSource, fieldsForEntity, summariseSource } from '@anvaya/domain';
import { Pill, Chips, type Tone } from '../../../../components/cells';
import { DEMO_SNAPSHOT } from '../fabric-demo';
import { infoLibrarySnapshot } from '../../../../lib/info-catalog';

const SEC_TONE: Record<string, Tone> = { public: 'grey', personal: 'blue', confidential: 'amber', secret: 'red', sensitive: 'red' };
const CRIT_TONE: Record<string, Tone> = { low: 'grey', medium: 'blue', high: 'amber', critical: 'red' };
const REGIONS: RegionCode[] = ['IN', 'UK', 'US'];

export default function CatalogPage() {
  // The Information Library is catalogued as separate entities per record type, per
  // jurisdiction. Browse it alongside the platform's other sources.
  const [region, setRegion] = useState<RegionCode>('UK');
  const snapshot: CatalogSnapshot = useMemo(() => {
    const info = infoLibrarySnapshot(region);
    return {
      organisation: DEMO_SNAPSHOT.organisation,
      dataSources: [...DEMO_SNAPSHOT.dataSources, ...info.dataSources],
      entities: [...DEMO_SNAPSHOT.entities, ...info.entities],
      fields: [...DEMO_SNAPSHOT.fields, ...info.fields],
      relationships: [...DEMO_SNAPSHOT.relationships, ...info.relationships],
      validationPatterns: [...DEMO_SNAPSHOT.validationPatterns, ...info.validationPatterns],
    };
  }, [region]);

  const sources = snapshot.dataSources;
  const [sourceId, setSourceId] = useState(sources[0]!.id);
  const entities = useMemo(() => entitiesForSource(snapshot, sourceId), [snapshot, sourceId]);
  const [entityId, setEntityId] = useState(entities[0]?.id ?? '');
  const activeEntityId = entities.some((e) => e.id === entityId) ? entityId : (entities[0]?.id ?? '');
  const fields = useMemo(() => fieldsForEntity(snapshot, activeEntityId), [snapshot, activeEntityId]);
  const summary = summariseSource(snapshot, sourceId);

  const columns: GridDataSource<CatalogField>['columns'] = [
    { key: 'displayName', header: 'Field' },
    { key: 'dataType', header: 'Type' },
    { key: 'securityLevel', header: 'Sensitivity', value: (f) => f.classification.securityLevel },
    { key: 'jurisdiction', header: 'Jurisdiction', value: (f) => f.jurisdiction ?? '' },
    { key: 'criticality', header: 'Criticality' },
    { key: 'search', header: 'Searchable', value: () => '', sortable: false },
  ];
  const src: GridDataSource<CatalogField> = useMemo(() => ({ columns, rows: fields }), [fields]);

  const chipBtn = (active: boolean): React.CSSProperties => ({
    fontSize: 13, fontWeight: 600, padding: '7px 13px', borderRadius: 9, cursor: 'pointer',
    border: `1px solid ${active ? 'var(--accent)' : 'var(--glass-border)'}`,
    background: active ? 'var(--accent)' : 'var(--glass)', color: active ? '#fff' : 'var(--text-secondary)',
  });

  return (
    <main>
      <h1 className="admin-h1">Catalog Explorer</h1>
      <p className="admin-lead">
        Browse the OneFabric catalog — every data source’s <strong>entities</strong> and
        <strong> fields</strong>, with the governance each field carries (sensitivity, jurisdiction,
        criticality, searchability). The <strong>Information Library</strong> source catalogues each
        record type (Passport, Aadhaar, Electricity, Mortgage…) as its own entity with typed,
        jurisdiction-aware fields — switch jurisdiction to see how the schema varies by country.
      </p>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        {sources.map((s) => (
          <button key={s.id} type="button" style={chipBtn(s.id === sourceId)} onClick={() => { setSourceId(s.id); const es = entitiesForSource(snapshot, s.id); setEntityId(es[0]?.id ?? ''); }}>
            {s.displayName}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Jurisdiction</span>
          {REGIONS.map((r) => (
            <button key={r} type="button" style={chipBtn(r === region)} onClick={() => setRegion(r)}>{r}</button>
          ))}
        </span>
      </div>
      <p className="admin-note" style={{ marginTop: -2 }}>{summary.entities} entit{summary.entities === 1 ? 'y' : 'ies'} · {summary.fields} field{summary.fields === 1 ? '' : 's'} in this source.</p>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0 14px' }}>
        {entities.map((e) => (
          <button key={e.id} type="button" style={chipBtn(e.id === activeEntityId)} onClick={() => setEntityId(e.id)}>
            {e.displayName}
          </button>
        ))}
        {entities.length === 0 ? <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No entities catalogued for this source yet.</span> : null}
      </div>

      <ThemeProvider>
        <DataGrid
          source={src}
          title={`Fields — ${entities.find((e) => e.id === activeEntityId)?.displayName ?? '—'}`}
          theme="graphite"
          pageSize={12}
          rowKey={(f) => f.id}
          searchPlaceholder="Search fields…"
          allowViewToggle={false}
          cellRenderers={{
            dataType: (f) => <code style={{ fontSize: 12.5 }}>{f.dataType}</code>,
            securityLevel: (f) => <Pill label={f.classification.securityLevel} tone={SEC_TONE[f.classification.securityLevel] ?? 'grey'} />,
            jurisdiction: (f) => (f.jurisdiction ? <Pill label={f.jurisdiction} tone="grey" /> : <span style={{ color: '#98A2B3' }}>—</span>),
            criticality: (f) => <Pill label={f.criticality} tone={CRIT_TONE[f.criticality] ?? 'grey'} />,
            search: (f) => <Chips items={[...(f.search.quickSearchable ? ['quick'] : []), ...(f.search.advancedSearchable ? ['advanced'] : []), ...(f.search.quickView ? ['quick-view'] : [])]} tone="grey" />,
          }}
        />
      </ThemeProvider>
    </main>
  );
}
