import { describe, it, expect } from 'vitest';
import type { CatalogSnapshot } from '@anvaya/contracts';
import { entitiesForSource, fieldsForEntity, summariseSource } from './catalog';

const T = 1_700_000_000_000;
const rec = { isActive: true, status: 'active' as const, createdAt: T, updatedAt: T };
const cls = { securityLevel: 'personal' as const, scope: 'family' as const, category: 'primary' as const, retention: 'lifetime' as const, temporal: 'current' as const };

const snap: CatalogSnapshot = {
  organisation: { ...rec, id: 'org', name: 'Org', homeRegion: 'IN' },
  dataSources: [
    { ...rec, id: 'ds_internal', name: 'internal', displayName: 'Internal', kind: 'internal', organisationId: 'org', homeRegion: 'IN' },
    { ...rec, id: 'ds_drive', name: 'drive', displayName: 'Drive', kind: 'drive', organisationId: 'org', homeRegion: 'IN' },
  ],
  entities: [
    { ...rec, id: 'e_person', name: 'person', displayName: 'Person', dataSourceId: 'ds_internal', pkField: 'id', kind: 'primary', defaultClassification: cls, auditEnabled: true },
    { ...rec, id: 'e_doc', name: 'document', displayName: 'Document', dataSourceId: 'ds_drive', pkField: 'id', kind: 'primary', defaultClassification: cls, auditEnabled: true },
  ],
  fields: [
    { ...rec, id: 'f1', entityId: 'e_person', name: 'a', displayName: 'A', dataType: 'string', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls, isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
    { ...rec, id: 'f2', entityId: 'e_person', name: 'b', displayName: 'B', dataType: 'string', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls, isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
    { ...rec, id: 'f3', entityId: 'e_doc', name: 'title', displayName: 'Title', dataType: 'string', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls, isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  ],
  relationships: [],
  validationPatterns: [],
};

describe('catalog selectors', () => {
  it('lists entities for a source', () => {
    expect(entitiesForSource(snap, 'ds_internal').map((e) => e.id)).toEqual(['e_person']);
  });
  it('lists fields for an entity', () => {
    expect(fieldsForEntity(snap, 'e_person')).toHaveLength(2);
  });
  it('summarises entity + field counts under a source', () => {
    expect(summariseSource(snap, 'ds_internal')).toEqual({ entities: 1, fields: 2 });
    expect(summariseSource(snap, 'ds_drive')).toEqual({ entities: 1, fields: 1 });
  });
});
