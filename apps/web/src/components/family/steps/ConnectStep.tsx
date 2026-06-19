'use client';

// Onboarding step — Connect accounts. The signup→connect moment: pick a provider, grant
// access (simulated OAuth here; real handshake is M2 server-side), and your drive/email
// becomes a connected source. Reuses the providers + draftConnection + isSyncable helpers.

import { useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { Connection, ConnectorProvider } from '@anvaya/contracts';
import { ageOfMajority } from '@anvaya/contracts';
import { connectorLabel, draftConnection, isSyncable } from '@anvaya/domain';
import { SEED_PROVIDERS } from '@/app/admin/fabric/fabric-demo';
import { useOnboarding } from '@/context/onboarding';

let SEQ = 0;
const ICON_FOR = (kind: string) => (kind === 'gmail' || kind === 'outlook_mail' || kind === 'imap_email' ? 'fact_check' : kind === 'rest_api' || kind === 'sql_database' ? 'security' : 'folder');

export function ConnectStep() {
  const { account, region, connections, addConnection } = useOnboarding();
  const [busy, setBusy] = useState<string | null>(null);
  const available = SEED_PROVIDERS.filter((p) => p.regions.includes(region));
  const connectedKinds = new Set(connections.map((c) => c.kind));

  // Simulated OAuth consent → mint a vault credential handle + create the connection.
  const connect = (provider: ConnectorProvider) => {
    if (!account) return;
    setBusy(provider.id);
    const n = ++SEQ;
    const dataSourceId = `ds_${provider.key}_${n}`;
    const draft = draftConnection(provider, { id: `cn_${n}_${Math.random().toString(36).slice(2, 6)}`, circleId: account.circle.circleId, dataSourceId, region, name: `My ${provider.displayName}`, now: Date.now() });
    const connected: Connection = {
      ...draft, status: 'active', syncMode: 'near_real_time', syncIntervalMinutes: 60, lastSyncStatus: 'succeeded', lastSyncedAt: Date.now(),
      ...(provider.authKind !== 'none' ? { credentialsRef: { handle: `secret://${region}/${account.circle.circleId}/${provider.key}_token`, region } } : {}),
    };
    setTimeout(() => { addConnection(connected); setBusy(null); }, 500);
  };

  return (
    <div>
      <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800, color: '#101828' }}>Connect your accounts</h2>
      <p style={{ margin: '0 0 16px', fontSize: 14, color: '#475467', maxWidth: 600 }}>
        Connect the places your family’s information already lives — your drive and email — so Anvaya
        can organise it for you. Your access token is stored in your region’s vault; we only keep a
        reference, and nothing leaves your region.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
        {available.map((p) => {
          const done = connectedKinds.has(p.kind);
          return (
            <button key={p.id} type="button" className="anv-btn" onClick={() => connect(p)} disabled={busy !== null || done}
              style={{ minWidth: 170, justifyContent: 'flex-start', opacity: done ? 0.6 : 1 }}>
              <Icon name={ICON_FOR(p.kind)} size={16} color={done ? '#1B7A3D' : '#0A6CE0'} />
              {busy === p.id ? 'Connecting…' : done ? `${p.displayName} ✓` : `Connect ${p.displayName}`}
            </button>
          );
        })}
      </div>

      {connections.length === 0 ? (
        <div className="anv-card" style={{ padding: 22, textAlign: 'center', color: '#667085', fontSize: 14 }}>
          No accounts connected yet — connecting one is optional, you can always do it later.
        </div>
      ) : (
        <div className="anv-card" style={{ padding: 6 }}>
          <table className="anv-grid" style={{ width: '100%' }}>
            <thead><tr>
              <th style={{ textAlign: 'left', padding: '10px 12px' }}>Connection</th>
              <th style={{ textAlign: 'left', padding: '10px 12px' }}>Type</th>
              <th style={{ textAlign: 'left', padding: '10px 12px' }}>Status</th>
              <th style={{ textAlign: 'left', padding: '10px 12px' }}>Credential</th>
            </tr></thead>
            <tbody>
              {connections.map((c) => (
                <tr key={c.id}>
                  <td style={{ padding: '10px 12px', fontWeight: 600 }}>{c.displayName}</td>
                  <td style={{ padding: '10px 12px', color: '#475467' }}>{connectorLabel(c.kind)}</td>
                  <td style={{ padding: '10px 12px' }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: isSyncable(c) ? '#1B7A3D' : '#B11F1F' }}>{isSyncable(c) ? 'Connected' : 'Needs auth'}</span>
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    {c.credentialsRef ? <code style={{ fontSize: 11.5 }}>{c.credentialsRef.handle}</code> : <span style={{ color: '#98A2B3', fontSize: 12 }}>—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="anv-card" style={{ padding: 16, marginTop: 18, background: 'linear-gradient(135deg,rgba(10,132,255,0.05),rgba(94,92,230,0.05))', border: '1px solid rgba(94,92,230,0.2)' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <Icon name="security" size={18} color="#5B3FBF" />
          <div style={{ fontSize: 12.5, color: '#475467', lineHeight: 1.55 }}>
            <b style={{ color: '#101828' }}>You only connect your own accounts.</b> You get access to a
            family member’s accounts in just two ways, and never silently:
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              <li><b>An adult grants you consent</b> — e.g. your father delegates his inbox. It’s scoped, audited, and he can revoke it any time.</li>
              <li><b>A minor child (under {ageOfMajority(region)} in {region})</b> — as parent/guardian you have full access by default, which steps down to consent-based when they come of age.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
