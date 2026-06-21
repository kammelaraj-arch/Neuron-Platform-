// OneFabric catalog of the Information Library — each record TYPE (passport, aadhaar,
// electricity, mortgage, …) is modelled as its own clean CatalogEntity with typed,
// jurisdiction-aware CatalogFields. This is the catalogue-driven "separate entity per type"
// model: the taxonomy (info-library.ts) gives the entities; the per-type/per-jurisdiction
// schema (record-fields.ts) gives their fields. One generated snapshot the whole platform
// can browse, validate and (in time) route storage/queries through — no business data.

import type {
  CatalogEntity, CatalogField, CatalogSnapshot, CatalogOrganisation, DataSource,
  ControlType, FieldDataType, RegionCode, Classification, Criticality, ValidationPattern,
} from '@anvaya/contracts';
import { INFO_LIBRARY } from './info-library';
import { recordFields, type RecordField } from './record-fields';
import { fieldRegex } from './field-validation';

const T = 1_700_000_000_000;
// Every catalog record carries the full auditable base: lifecycle status + who/when created
// & updated (CatalogRecordBase). Generated entries are authored by the catalog generator.
const base = (id: string) => ({
  id, isActive: true, status: 'active' as const,
  createdAt: T, createdBy: 'system:catalog', updatedAt: T, updatedBy: 'system:catalog',
});

/** The Information Library, treated as one internal OneFabric data source. */
export const INFO_SOURCE_ID = 'ds_info_library';

/**
 * Catalog entity id for a record type — `e_<type>` (no country suffix). With per-country
 * databases the country is implicit from the cell: the UK cell's `e_passport` holds UK
 * passport fields, the India cell's `e_passport` holds India's. The id is unique within a
 * cell and is what `records.entity_id` references (entity identity lives at the fabric level).
 */
export const entityIdForType = (type: string): string => `e_${type}`;

const ORG: CatalogOrganisation = { ...base('org_anvaya'), name: 'Anvaya', homeRegion: 'UK' };

const infoSource = (region: RegionCode): DataSource => ({
  ...base(INFO_SOURCE_ID), name: 'information_library', displayName: 'Information Library',
  kind: 'internal', organisationId: ORG.id, homeRegion: region,
});

// RecordField.type → catalog control + data types.
export const controlForFieldType = (t: RecordField['type']): ControlType =>
  t === 'textarea' ? 'multilineText' : t === 'select' ? 'dropdown' : t === 'date' ? 'date' : 'text';
export const dataTypeForFieldType = (t: RecordField['type']): FieldDataType =>
  t === 'date' ? 'date' : t === 'textarea' ? 'text' : 'string';

const cls = (securityLevel: Classification['securityLevel']): Classification =>
  ({ securityLevel, scope: 'family', category: 'primary', retention: 'lifetime', temporal: 'current' });

// Privacy regime per jurisdiction — what a regulated personal field falls under.
const REGIME: Record<RegionCode, string> = { IN: 'DPDP', UK: 'UK-GDPR', US: 'CCPA' };

/** Per-field data-protection flag derived from its sensitivity + jurisdiction. Anything above
 *  'public' is personal data regulated under that country's regime; secret/sensitive is
 *  special-category data needing extra protection. */
function complianceFor(securityLevel: Classification['securityLevel'], region: RegionCode) {
  const pii = securityLevel !== 'public';
  return {
    pii,
    regimes: pii ? [REGIME[region] ?? 'GDPR'] : [],
    special: securityLevel === 'secret' || securityLevel === 'sensitive',
  };
}

/** Project one capture field into a catalogued CatalogField belonging to a specific entity.
 *  Every field carries a mandatory regex via validationPatternId (resolved in the snapshot). */
export function recordFieldToCatalogField(rf: RecordField, entityId: string, region: RegionCode, sensitive: boolean): CatalogField {
  return {
    ...base(`${entityId}__${rf.key}`),
    entityId, name: rf.key, displayName: rf.label,
    dataType: dataTypeForFieldType(rf.type), controlType: controlForFieldType(rf.type),
    nullable: true, isPrimaryKey: false, isForeignKey: false,
    validationPatternId: fieldRegex(rf, region).id,
    classification: cls(sensitive ? 'secret' : 'personal'),
    jurisdiction: region,
    isRequired: false, isReadOnly: false,
    criticality: (sensitive ? 'high' : 'medium') as Criticality,
    search: { quickSearchable: false, advancedSearchable: true, quickView: false },
    compliance: complianceFor(sensitive ? 'secret' : 'personal', region),
  };
}

/** Build the ValidationPattern registry referenced by a set of fields (their regexes). */
function validationPatternsFor(rfs: { rf: RecordField }[], region: RegionCode): ValidationPattern[] {
  const byId = new Map<string, ValidationPattern>();
  for (const { rf } of rfs) {
    const r = fieldRegex(rf, region);
    if (!byId.has(r.id)) byId.set(r.id, { ...base(r.id), pattern: r.pattern, title: r.title, description: r.title });
  }
  return [...byId.values()];
}

const entity = (id: string, name: string, displayName: string, sensitive: boolean): CatalogEntity => ({
  ...base(id), name, displayName, dataSourceId: INFO_SOURCE_ID, pkField: 'id', kind: 'primary',
  defaultClassification: cls(sensitive ? 'secret' : 'personal'), auditEnabled: true,
});

/** Every record type available in the given jurisdiction, as a flat {type,label,sensitive,category}. */
function typesForRegion(region: RegionCode): { type: string; label: string; sensitive: boolean; category: string }[] {
  const seen = new Set<string>();
  const out: { type: string; label: string; sensitive: boolean; category: string }[] = [];
  for (const cat of INFO_LIBRARY) {
    for (const t of cat.types) {
      if (t.regions && !t.regions.includes(region)) continue; // region-restricted (Aadhaar→IN…)
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      out.push({ type: t.id, label: t.label, sensitive: !!t.sensitive, category: cat.label });
    }
  }
  return out;
}

/** The whole Information Library as a OneFabric CatalogSnapshot for a jurisdiction — ONE
 *  entity (`e_<type>`) per record type, carrying that country's fields. (Per-country DBs make
 *  the country implicit, so there's no base/country split or suffix.) */
export function infoLibrarySnapshot(region: RegionCode): CatalogSnapshot {
  const entities: CatalogEntity[] = [];
  const fields: CatalogField[] = [];
  const usedRfs: { rf: RecordField }[] = [];
  for (const t of typesForRegion(region)) {
    const id = entityIdForType(t.type);
    entities.push(entity(id, t.type, t.label, t.sensitive));
    for (const f of recordFields(t.type, region)) {
      fields.push(recordFieldToCatalogField(f, id, region, t.sensitive));
      usedRfs.push({ rf: f });
    }
  }
  return { organisation: ORG, dataSources: [infoSource(region)], entities, fields, relationships: [], validationPatterns: validationPatternsFor(usedRfs, region) };
}

/** All catalogued entities for a jurisdiction (one per record type). */
export function infoLibraryEntities(region: RegionCode): CatalogEntity[] {
  return infoLibrarySnapshot(region).entities;
}

/** The catalogued fields belonging to one ENTITY id, in the given jurisdiction. */
export function infoLibraryFields(entityId: string, region: RegionCode): CatalogField[] {
  return infoLibrarySnapshot(region).fields.filter((f) => f.entityId === entityId);
}
