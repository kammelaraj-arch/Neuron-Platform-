'use client';

// Incoming connection requests — shows WHO is asking to connect (their name + photo + the
// relationship they claim + how much they'll share), so the recipient decides before accepting.
// Accept confirms the link; Decline rejects it. Only renders when there are pending requests.

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, type IncomingRequest } from '@/lib/api';

const relText = (r?: string) => (r ? r.replace(/_of$/, '').replace(/_/g, ' ') : 'a connection');

function initials(name: string): string {
  const p = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? '?') + (p.length > 1 ? p[p.length - 1]![0]! : '')).toUpperCase();
}

export function ConnectionRequests() {
  const [reqs, setReqs] = useState<IncomingRequest[]>([]);
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    if (!apiEnabled()) return;
    api.requests.incoming().then(setReqs).catch(() => undefined);
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (id: string, accept: boolean) => {
    setBusy(id);
    try { await (accept ? api.requests.accept(id) : api.requests.decline(id)); setReqs((r) => r.filter((x) => x.id !== id)); }
    catch { /* leave it; they can retry */ } finally { setBusy(''); }
  };

  if (!reqs.length) return null;

  return (
    <section className="anv-card" style={{ padding: 18, marginBottom: 18, border: '1px solid #D6E4FF', background: '#F7FAFF' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <Icon name="share" size={16} color="#3538CD" />
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 740, color: '#1F2A3D' }}>Connection requests</h3>
        <span style={{ fontSize: 11.5, color: '#3538CD', background: '#E0EAFF', borderRadius: 999, padding: '1px 8px', fontWeight: 700 }}>{reqs.length}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {reqs.map((r) => (
          <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 12, background: '#fff', border: '1px solid var(--fam-line,#E4E7EC)', flexWrap: 'wrap' }}>
            <div style={{ width: 44, height: 44, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, background: 'linear-gradient(135deg,#EAF0FB,#EDE9FE)', display: 'grid', placeItems: 'center' }}>
              {r.fromPhoto ? <img src={r.fromPhoto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontWeight: 700, color: '#5B5BD6', fontSize: 15 }}>{initials(r.fromName)}</span>}
            </div>
            <div style={{ flex: 1, minWidth: 160 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#101828' }}>{r.fromName}</div>
              <div style={{ fontSize: 12.5, color: '#667085' }}>
                Wants to connect as your <b style={{ textTransform: 'capitalize' }}>{relText(r.relationship)}</b>
                {' · '}<span>shares {r.shareLevel === 'full' ? 'full profile' : 'basic info'}</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="anv-btn" onClick={() => act(r.id, false)} disabled={busy === r.id}>Decline</button>
              <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={() => act(r.id, true)} disabled={busy === r.id}>
                {busy === r.id ? '…' : 'Accept'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
