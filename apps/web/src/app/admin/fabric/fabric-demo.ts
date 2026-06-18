// DEMONSTRATION data for the FabricAdmin consoles — NOT real records. Clearly labelled
// demo state, processed through the real @anvaya/domain fabric helpers. In production
// these come from the OneFabric server (providers are operator-authored; sources +
// connections are per-tenant; the catalog is served by the FabricApi).

import type {
  ConnectorProvider, Connection, DataSource, CatalogSnapshot, CatalogEntity, CatalogField, Classification,
} from '@anvaya/contracts';
import { PERSON_FIELDS } from '../library/demo';

export const DEMO_ORG = 'org_oneness_demo';
export const DEMO_CIRCLE = 'c_mehta';
const T = Date.UTC(2026, 0, 1);
const rec = (id: string) => ({ id, isActive: true, status: 'active' as const, createdAt: T, updatedAt: T });
const cls: Classification = { securityLevel: 'personal', scope: 'family', category: 'primary', retention: 'lifetime', temporal: 'current' };

// --- TIER 1: Connector Providers (operator-authored catalogue of integration types) ---
export const SEED_PROVIDERS: ConnectorProvider[] = [
  { ...rec('cp_onedrive'), key: 'onedrive', displayName: 'OneDrive', kind: 'onedrive', authKind: 'oauth2', regions: ['IN', 'UK', 'US'],
    oauth: { clientId: 'anv-od-client', clientSecretRef: { handle: 'secret://global/providers/onedrive_client', region: 'IN' }, scopes: ['Files.Read.All', 'offline_access'], redirectUri: 'https://anvaya.one/connect/onedrive/callback' } },
  { ...rec('cp_gdrive'), key: 'gdrive', displayName: 'Google Drive', kind: 'gdrive', authKind: 'oauth2', regions: ['IN', 'UK', 'US'],
    oauth: { clientId: 'anv-gd-client', clientSecretRef: { handle: 'secret://global/providers/gdrive_client', region: 'IN' }, scopes: ['https://www.googleapis.com/auth/drive.readonly'], redirectUri: 'https://anvaya.one/connect/gdrive/callback' } },
  { ...rec('cp_gmail'), key: 'gmail', displayName: 'Gmail', kind: 'gmail', authKind: 'oauth2', regions: ['IN', 'UK', 'US'],
    oauth: { clientId: 'anv-gm-client', clientSecretRef: { handle: 'secret://global/providers/gmail_client', region: 'IN' }, scopes: ['https://www.googleapis.com/auth/gmail.readonly'], redirectUri: 'https://anvaya.one/connect/gmail/callback' } },
  { ...rec('cp_outlook'), key: 'outlook_mail', displayName: 'Outlook Mail', kind: 'outlook_mail', authKind: 'oauth2', regions: ['UK', 'US'],
    oauth: { clientId: 'anv-ol-client', clientSecretRef: { handle: 'secret://global/providers/outlook_client', region: 'UK' }, scopes: ['Mail.Read', 'offline_access'], redirectUri: 'https://anvaya.one/connect/outlook/callback' } },
  { ...rec('cp_rest'), key: 'rest_api', displayName: 'REST API', kind: 'rest_api', authKind: 'api_key', regions: ['IN', 'UK', 'US'] },
  { ...rec('cp_sql'), key: 'sql_database', displayName: 'SQL database', kind: 'sql_database', authKind: 'basic', regions: ['IN'] },
];

// --- Registered data sources (incl. Anvaya's own internal store) ---
export const SEED_SOURCES: DataSource[] = [
  { ...rec('ds_internal'), name: 'anvaya_store', displayName: 'Anvaya store (internal)', kind: 'internal', organisationId: DEMO_ORG, homeRegion: 'IN' },
  { ...rec('ds_asha_od'), name: 'asha_onedrive', displayName: "Asha's OneDrive", kind: 'drive', organisationId: DEMO_ORG, homeRegion: 'IN', sourceLocation: 'graph.microsoft.com' },
  { ...rec('ds_asha_gmail'), name: 'asha_gmail', displayName: "Asha's Gmail", kind: 'mailbox', organisationId: DEMO_ORG, homeRegion: 'IN', sourceLocation: 'gmail.googleapis.com' },
  { ...rec('ds_bank_api'), name: 'bank_api', displayName: 'Bank statements API', kind: 'api', organisationId: DEMO_ORG, homeRegion: 'IN', sourceLocation: 'https://api.examplebank.in' },
];

// --- TIER 2: tenant Connections (a connected OneDrive + Gmail, an API key conn, etc.) ---
export const SEED_CONNECTIONS: Connection[] = [
  { ...rec('cn_asha_od'), name: "Asha's OneDrive", displayName: "Asha's OneDrive", kind: 'onedrive', providerId: 'cp_onedrive', circleId: DEMO_CIRCLE, dataSourceId: 'ds_asha_od', authKind: 'oauth2', credentialsRef: { handle: 'secret://IN/c_mehta/onedrive_refresh', region: 'IN' }, config: { folder: '/Family' }, homeRegion: 'IN', syncMode: 'near_real_time', syncIntervalMinutes: 60, lastSyncedAt: T + 2 * 3_600_000, lastSyncStatus: 'succeeded' },
  { ...rec('cn_asha_gmail'), name: "Asha's Gmail", displayName: "Asha's Gmail", kind: 'gmail', providerId: 'cp_gmail', circleId: DEMO_CIRCLE, dataSourceId: 'ds_asha_gmail', authKind: 'oauth2', config: {}, homeRegion: 'IN', syncMode: 'batch', syncIntervalMinutes: 1440, lastSyncStatus: 'idle' },
  { ...rec('cn_bank'), name: 'Bank statements', displayName: 'Bank statements', kind: 'rest_api', providerId: 'cp_rest', circleId: DEMO_CIRCLE, dataSourceId: 'ds_bank_api', authKind: 'api_key', credentialsRef: { handle: 'secret://IN/c_mehta/bank_api_key', region: 'IN' }, config: { baseUrl: 'https://api.examplebank.in', apiKey: 'shouldNotShow' }, homeRegion: 'IN', syncMode: 'on_demand', lastSyncStatus: 'failed', lastError: 'HTTP 401 — token expired' },
];

// --- Catalog snapshot for the explorer (reuses the person fields from the library demo) ---
const DOC_FIELDS: CatalogField[] = [
  { ...rec('df_title'), entityId: 'e_document', name: 'title', displayName: 'Title', dataType: 'string', nullable: false, isPrimaryKey: false, isForeignKey: false, classification: cls, isRequired: true, isReadOnly: false, criticality: 'medium', search: { quickSearchable: true, advancedSearchable: true, quickView: true } },
  { ...rec('df_kind'), entityId: 'e_document', name: 'doc_type', displayName: 'Type', dataType: 'string', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls, isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: true, advancedSearchable: true, quickView: true } },
  { ...rec('df_year'), entityId: 'e_document', name: 'year', displayName: 'Year', dataType: 'integer', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls, isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: false, advancedSearchable: true, quickView: false } },
];

const ENTITIES: CatalogEntity[] = [
  { ...rec('e_person'), name: 'person', displayName: 'Person', dataSourceId: 'ds_internal', pkField: 'id', kind: 'primary', defaultClassification: cls, auditEnabled: true },
  { ...rec('e_document'), name: 'document', displayName: 'Document', dataSourceId: 'ds_asha_od', pkField: 'id', kind: 'primary', defaultClassification: cls, auditEnabled: true },
];

export const DEMO_SNAPSHOT: CatalogSnapshot = {
  organisation: { ...rec(DEMO_ORG), name: 'Mehta family (demo)', homeRegion: 'IN' },
  dataSources: SEED_SOURCES,
  entities: ENTITIES,
  // person fields come straight from the control-library demo (entityId 'e_person')
  fields: [...PERSON_FIELDS, ...DOC_FIELDS],
  relationships: [],
  validationPatterns: [],
};
