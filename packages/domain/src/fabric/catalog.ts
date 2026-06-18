// Catalog selectors — pure reads over a CatalogSnapshot, used by the Catalog Explorer
// and the server. The catalog is the source→entity→field tree OneFabric exposes.

import type { CatalogSnapshot, CatalogEntity, CatalogField } from '@anvaya/contracts';

/** Entities belonging to a data source. */
export function entitiesForSource(snapshot: CatalogSnapshot, dataSourceId: string): CatalogEntity[] {
  return snapshot.entities.filter((e) => e.dataSourceId === dataSourceId);
}

/** Fields belonging to an entity. */
export function fieldsForEntity(snapshot: CatalogSnapshot, entityId: string): CatalogField[] {
  return snapshot.fields.filter((f) => f.entityId === entityId);
}

/** Count of entities + fields under a data source. */
export function summariseSource(snapshot: CatalogSnapshot, dataSourceId: string): { entities: number; fields: number } {
  const entities = entitiesForSource(snapshot, dataSourceId);
  const entityIds = new Set(entities.map((e) => e.id));
  const fields = snapshot.fields.filter((f) => entityIds.has(f.entityId)).length;
  return { entities: entities.length, fields };
}
