import { describe, it, expect } from 'vitest';
import type { Connection, ConnectorProvider } from '@anvaya/contracts';
import { connectorLabel, defaultAuthForKind, oauthScopesFor, providerByKind, isSyncable, nextSyncDueAt, redactConfig, draftConnection } from './connector';

const T = 1_700_000_000_000;
const rec = { isActive: true, status: 'active' as const, createdAt: T, updatedAt: T };

const conn = (over: Partial<Connection> = {}): Connection => ({
  ...rec, id: 'cn1', name: 'n', displayName: 'n', kind: 'onedrive', providerId: 'p1', circleId: 'c1',
  dataSourceId: 'ds1', authKind: 'oauth2', config: {}, homeRegion: 'IN', syncMode: 'on_demand', ...over,
});

describe('connector helpers', () => {
  it('labels and default auth by kind', () => {
    expect(connectorLabel('rest_api')).toBe('REST API');
    expect(defaultAuthForKind('gmail')).toBe('oauth2');
    expect(defaultAuthForKind('rest_api')).toBe('api_key');
    expect(defaultAuthForKind('sql_database')).toBe('basic');
    expect(defaultAuthForKind('internal')).toBe('none');
  });

  it('oauth scopes are read-only and per-kind', () => {
    expect(oauthScopesFor('onedrive')).toContain('Files.Read.All');
    expect(oauthScopesFor('rest_api')).toEqual([]);
  });

  it('isSyncable gates on credentials unless auth none', () => {
    expect(isSyncable(conn())).toBe(false); // oauth2 with no creds
    expect(isSyncable(conn({ credentialsRef: { handle: 'secret://IN/c1/tok', region: 'IN' } }))).toBe(true);
    expect(isSyncable(conn({ authKind: 'none' }))).toBe(true);
    expect(isSyncable(conn({ status: 'archived', credentialsRef: { handle: 'x', region: 'IN' } }))).toBe(false);
  });

  it('nextSyncDueAt only for scheduled modes', () => {
    expect(nextSyncDueAt(conn({ syncMode: 'on_demand' }), T)).toBeUndefined();
    expect(nextSyncDueAt(conn({ syncMode: 'batch', syncIntervalMinutes: 60, lastSyncedAt: T }), T)).toBe(T + 3_600_000);
  });

  it('redactConfig masks secret-looking keys only', () => {
    expect(redactConfig({ baseUrl: 'https://x', apiKey: 'abc', folder: '/Docs', authToken: 'zzz' }))
      .toEqual({ baseUrl: 'https://x', apiKey: '••••', folder: '/Docs', authToken: '••••' });
  });

  it('providerByKind + draftConnection from a provider', () => {
    const providers: ConnectorProvider[] = [{ ...rec, id: 'p_od', key: 'onedrive', displayName: 'OneDrive', kind: 'onedrive', authKind: 'oauth2', regions: ['IN'] }];
    const p = providerByKind(providers, 'onedrive')!;
    const draft = draftConnection(p, { id: 'cn_new', circleId: 'c1', dataSourceId: 'ds1', region: 'IN', name: 'Asha OneDrive', now: T });
    expect(draft.providerId).toBe('p_od');
    expect(draft.authKind).toBe('oauth2');
    expect(draft.status).toBe('draft');
    expect(draft.credentialsRef).toBeUndefined(); // no creds until OAuth consent
    expect(isSyncable(draft)).toBe(false);
  });
});
