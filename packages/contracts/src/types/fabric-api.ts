// OneFabric — raw, strongly-typed programmatic API surface.
//
// Beyond the metadata-driven UI, OneFabric exposes a typed query/command API so
// applications (the "App-Dev APIs / HUB" ecosystem) access data programmatically
// with full type safety. Governance is NOT optional and NOT client-side: the
// server enforces permissions/masking/audit on every call, and results come back
// as permission-resolved ControlContracts — never raw, unguarded rows. The same
// authority that powers the UI powers the API.
//
// "Strong type built in" has two layers:
//   1. This API surface is fully typed (below).
//   2. Per-tenant entity row types are GENERATED from the catalog
//      (CatalogEntity/CatalogField → TypeScript), so callers get compile-time-safe
//      field names/types. The generic params here carry those generated types.

import type { ControlContract } from '../control-contract';

export const FabricOp = {
  eq: 'eq',
  ne: 'ne',
  gt: 'gt',
  lt: 'lt',
  gte: 'gte',
  lte: 'lte',
  contains: 'contains',
  in: 'in',
} as const;
export type FabricOp = (typeof FabricOp)[keyof typeof FabricOp];

export interface FabricFilter {
  field: string; // CatalogField.name
  op: FabricOp;
  value: unknown;
}

export interface FabricSort {
  field: string;
  direction: 'asc' | 'desc';
}

export interface FabricQuery {
  entity: string; // CatalogEntity.name
  select?: string[]; // CatalogField.name[] — omitted = catalog default projection
  where?: FabricFilter[];
  orderBy?: FabricSort[];
  limit?: number;
  offset?: number;
  /** Temporal query: state as-of this instant (epoch ms). Uses validFrom/validTo. */
  asOf?: number;
}

// A returned record: every field is a ControlContract — already permission-resolved,
// masked/redacted as the server decided. There is no path to raw plaintext the
// viewer isn't entitled to.
export interface FabricRecord {
  entity: string;
  recordId: string;
  fields: ControlContract[];
}

export interface FabricResult {
  records: FabricRecord[];
  total: number;
}

export const FabricMutation = {
  create: 'create',
  update: 'update',
  delete: 'delete',
} as const;
export type FabricMutation = (typeof FabricMutation)[keyof typeof FabricMutation];

export interface FabricCommand {
  type: FabricMutation;
  entity: string;
  recordId?: string; // required for update/delete
  changes?: Record<string, unknown>; // field name → new value (server validates + authorises)
  purpose?: string; // recorded in the audit log
}

export interface FabricCommandResult {
  ok: boolean;
  recordId?: string;
  /** Id of the hash-chained audit entry written for this command. */
  auditEntryId?: string;
}

/**
 * The OneFabric API contract. Implemented by the server; consumers receive a typed
 * client. Generic params are filled by catalog-generated entity types for end-to-end
 * type safety. Every method is governance-enforced and audited server-side.
 */
export interface FabricApi {
  query(query: FabricQuery): Promise<FabricResult>;
  get(entity: string, recordId: string): Promise<FabricRecord | null>;
  command(command: FabricCommand): Promise<FabricCommandResult>;
}
