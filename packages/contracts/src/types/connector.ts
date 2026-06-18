// OneFabric connectors — the two-tier integration model.
//
// TIER 1 — ConnectorProvider (PLATFORM-managed, operator FabricAdmin): the catalogue of
//   supported integration TYPES (OneDrive, Google Drive, Gmail, Outlook, REST API, SQL).
//   Defines auth method + OAuth app config + the region cells it's available in. Authored
//   once by the operator.
// TIER 2 — Connection (TENANT instance): created when a signed-in family connects THEIR
//   account. An OAuth consent mints a token stored as a SecretRef in the family's region
//   vault; we create a per-circle DataSource + a Connection referencing the provider +
//   credential handle. Sync then ingests into the catalog → facts.
//
// STRUCTURE only — credentials are NEVER inlined; they ride on SecretRef (handle only,
// the region vault resolves the value at call time). Ties to FunctionCategory.integration.

import type { CatalogRecordBase, RegionCode } from './catalog';
import type { SecretRef } from './secrets';

// What kind of system a connector talks to.
export const ConnectorKind = {
  gmail: 'gmail',
  outlook_mail: 'outlook_mail',
  imap_email: 'imap_email',
  gdrive: 'gdrive',
  onedrive: 'onedrive',
  rest_api: 'rest_api',
  sql_database: 'sql_database',
  internal: 'internal',
} as const;
export type ConnectorKind = (typeof ConnectorKind)[keyof typeof ConnectorKind];

export const ConnectorAuthKind = {
  oauth2: 'oauth2',
  api_key: 'api_key',
  basic: 'basic',
  none: 'none',
} as const;
export type ConnectorAuthKind = (typeof ConnectorAuthKind)[keyof typeof ConnectorAuthKind];

// How fresh the data is kept (mirrors the virtualization/federation tiers).
export const SyncMode = {
  realtime: 'realtime',
  near_real_time: 'near_real_time',
  batch: 'batch',
  on_demand: 'on_demand',
} as const;
export type SyncMode = (typeof SyncMode)[keyof typeof SyncMode];

export const SyncStatus = {
  idle: 'idle',
  syncing: 'syncing',
  succeeded: 'succeeded',
  failed: 'failed',
  stalled: 'stalled',
} as const;
export type SyncStatus = (typeof SyncStatus)[keyof typeof SyncStatus];

/**
 * TIER 1 — a supported integration type, defined once by the operator. The OAuth app
 * config's client secret is a SecretRef (never inline). `regions` lists the cells the
 * provider may be used in.
 */
export interface ConnectorProvider extends CatalogRecordBase {
  /** Stable key, e.g. 'onedrive', 'gmail'. */
  key: string;
  displayName: string;
  kind: ConnectorKind;
  authKind: ConnectorAuthKind;
  /** OAuth2 application config (present when authKind === 'oauth2'). */
  oauth?: {
    clientId: string;
    clientSecretRef: SecretRef; // handle only — vault resolves it
    scopes: string[];
    redirectUri: string;
  };
  /** Region cells this provider is available in. */
  regions: RegionCode[];
}

/**
 * TIER 2 — a tenant's live connection to one of their accounts. Bound to a circle + a
 * registered DataSource, with its credential held by reference in the circle's region
 * vault. Carries sync configuration + last-run status.
 */
export interface Connection extends CatalogRecordBase {
  name: string;
  displayName: string;
  kind: ConnectorKind;
  /** The platform ConnectorProvider this connection instantiates. */
  providerId: string;
  /** The circle (family/tenant) that owns this connection. */
  circleId: string;
  /** The registered DataSource this connection feeds. */
  dataSourceId: string;
  authKind: ConnectorAuthKind;
  /** Credential handle (the OAuth token / api key lives in the region vault). */
  credentialsRef?: SecretRef;
  /** NON-secret connection settings (folder, baseUrl, host, …). Never secrets. */
  config: Record<string, string>;
  homeRegion: RegionCode;
  syncMode: SyncMode;
  syncIntervalMinutes?: number;
  lastSyncedAt?: number;
  lastSyncStatus?: SyncStatus;
  lastError?: string;
}
