// OneFabric catalog of the Information Library — each record TYPE (passport, aadhaar,
// electricity, mortgage, …) is modelled as its own clean CatalogEntity with typed,
// jurisdiction-aware CatalogFields. This is the catalogue-driven "separate entity per type"
// model: the taxonomy (info-library.ts) gives the entities; the per-type/per-jurisdiction
// schema (record-fields.ts) gives their fields. One generated snapshot the whole platform
// can browse, validate and (in time) route storage/queries through — no business data.

import type {
  CatalogEntity, CatalogField, CatalogSnapshot, CatalogOrganisation, DataSource,
  ControlType, FieldDataType, RegionCode, Classification, Criticality,
} from '@anvaya/contracts';
import { INFO_LIBRARY } from './info-library';
import { recordFields, isJurisdictionalType, type RecordField } from './record-fields';

const T = 1_700_000_000_000;
const base = (id: string) => ({ id, isActive: true, status: 'active' as const, createdAt: T, updatedAt: T });

/** The Information Library, treated as one internal OneFabric data source. */
export const INFO_SOURCE_ID = 'ds_info_library';

/**
 * Stable catalog entity id for a record type. Documents whose OFFICIAL form differs by
 * country are catalogued as a SEPARATE entity per country (e_passport_uk vs e_passport_in);
 * uniform documents share one entity (e_electricity). This is the "separate entities per
 * country where necessary" rule.
 */
export const entityIdForType = (type: string, region: RegionCode): string =>
  isJurisdictionalType(type) ? `e_${type}_${region.toLowerCase()}` : `e_${type}`;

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

/** Project one capture field into a catalogued CatalogField belonging to its entity. */
export function recordFieldToCatalogField(rf: RecordField, type: string, region: RegionCode, sensitive: boolean): CatalogField {
  const entityId = entityIdForType(type, region);
  return {
    ...base(`${entityId}__${rf.key}`),
    entityId, name: rf.key, displayName: rf.label,
    dataType: dataTypeForFieldType(rf.type), controlType: controlForFieldType(rf.type),
    nullable: true, isPrimaryKey: false, isForeignKey: false,
    classification: cls(sensitive ? 'secret' : 'personal'),
    jurisdiction: region,
    isRequired: false, isReadOnly: false,
    criticality: (sensitive ? 'high' : 'medium') as Criticality,
    search: { quickSearchable: false, advancedSearchable: true, quickView: false },
  };
}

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

/** A CatalogEntity per record type for the given jurisdiction (country-specific where the
 *  official document varies, e.g. "Passport (UK)"). */
export function infoLibraryEntities(region: RegionCode): CatalogEntity[] {
  return typesForRegion(region).map((t) => ({
    ...base(entityIdForType(t.type, region)),
    name: t.type,
    displayName: isJurisdictionalType(t.type) ? `${t.label} (${region})` : t.label,
    dataSourceId: INFO_SOURCE_ID,
    pkField: 'id', kind: 'primary',
    defaultClassification: cls(t.sensitive ? 'secret' : 'personal'),
    auditEnabled: true,
  }));
}

/** The catalogued fields of one record type, in the given jurisdiction. */
export function infoLibraryFields(type: string, region: RegionCode): CatalogField[] {
  const sensitive = typesForRegion(region).find((t) => t.type === type)?.sensitive ?? false;
  return recordFields(type, region).map((rf) => recordFieldToCatalogField(rf, type, region, sensitive));
}

/** The whole Information Library as a OneFabric CatalogSnapshot for a jurisdiction. */
export function infoLibrarySnapshot(region: RegionCode): CatalogSnapshot {
  const entities = infoLibraryEntities(region);
  const fields = entities.flatMap((e) => infoLibraryFields(e.name, region));
  return {
    organisation: ORG,
    dataSources: [infoSource(region)],
    entities,
    fields,
    relationships: [],
    validationPatterns: [],
  };
}
