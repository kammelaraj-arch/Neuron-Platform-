// Connector domain — pure helpers over ConnectorProvider (platform templates) and
// Connection (tenant instances). Server + UI both use these; no I/O. Credentials are
// only ever referenced by SecretRef, never read here.

import type { Connection, ConnectorProvider, ConnectorKind, ConnectorAuthKind, RegionCode } from '@anvaya/contracts';

const LABELS: Record<ConnectorKind, string> = {
  gmail: 'Gmail', outlook_mail: 'Outlook Mail', imap_email: 'IMAP Email',
  gdrive: 'Google Drive', onedrive: 'OneDrive', rest_api: 'REST API',
  sql_database: 'SQL database', internal: 'Internal store',
};
export function connectorLabel(kind: ConnectorKind): string {
  return LABELS[kind] ?? kind;
}

/** The auth method a kind uses by default. */
export function defaultAuthForKind(kind: ConnectorKind): ConnectorAuthKind {
  switch (kind) {
    case 'gmail': case 'gdrive': case 'outlook_mail': case 'onedrive': return 'oauth2';
    case 'rest_api': return 'api_key';
    case 'imap_email': case 'sql_database': return 'basic';
    case 'internal': return 'none';
    default: return 'api_key';
  }
}

/** Default OAuth scopes requested for a kind (read-only ingest). */
export function oauthScopesFor(kind: ConnectorKind): string[] {
  switch (kind) {
    case 'gdrive': return ['https://www.googleapis.com/auth/drive.readonly'];
    case 'gmail': return ['https://www.googleapis.com/auth/gmail.readonly'];
    case 'onedrive': return ['Files.Read.All', 'offline_access'];
    case 'outlook_mail': return ['Mail.Read', 'offline_access'];
    default: return [];
  }
}

/** Find a provider by the kind it serves. */
export function providerByKind(providers: ConnectorProvider[], kind: ConnectorKind): ConnectorProvider | undefined {
  return providers.find((p) => p.kind === kind && p.isActive);
}

/** Can this connection sync now? Needs credentials unless the kind uses no auth. */
export function isSyncable(c: Pick<Connection, 'isActive' | 'status' | 'authKind' | 'credentialsRef'>): boolean {
  if (!c.isActive || c.status === 'archived' || c.status === 'deprecated') return false;
  if (c.authKind === 'none') return true;
  return c.credentialsRef !== undefined;
}

/** When the next scheduled sync is due (batch / near_real_time only). */
export function nextSyncDueAt(c: Pick<Connection, 'syncMode' | 'syncIntervalMinutes' | 'lastSyncedAt'>, now: number): number | undefined {
  if ((c.syncMode === 'batch' || c.syncMode === 'near_real_time') && c.syncIntervalMinutes) {
    return (c.lastSyncedAt ?? now) + c.syncIntervalMinutes * 60_000;
  }
  return undefined; // on_demand / realtime have no scheduled time
}

const SECRETISH = /(secret|token|password|passwd|key|credential|auth|bearer)/i;
/** Defence-in-depth: mask any secret-looking values before displaying config. */
export function redactConfig(config: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(config)) out[k] = SECRETISH.test(k) ? '••••' : v;
  return out;
}

/** Build a draft Connection for a circle from a provider (no credentials yet). */
export function draftConnection(
  provider: ConnectorProvider,
  opts: { id: string; circleId: string; dataSourceId: string; region: RegionCode; name: string; now: number },
): Connection {
  return {
    id: opts.id,
    name: opts.name,
    displayName: opts.name,
    kind: provider.kind,
    providerId: provider.id,
    circleId: opts.circleId,
    dataSourceId: opts.dataSourceId,
    authKind: provider.authKind,
    config: {},
    homeRegion: opts.region,
    syncMode: 'on_demand',
    isActive: true,
    status: 'draft',
    createdAt: opts.now,
    updatedAt: opts.now,
  };
}
