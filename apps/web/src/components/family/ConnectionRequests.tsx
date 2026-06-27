'use client';

// Incoming connection requests + a LEGALLY-COMPLIANT informed-consent screen. The recipient sees
// WHO is asking (name + photo + claimed relationship), exactly WHAT each side will be able to see
// (Basic by default), and the full terms — and must explicitly consent before connecting. Sensitive
// records (IDs, documents, finance, DOB) are never shared by a connection; only the stated level is.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, type IncomingRequest } from '@/lib/api';

const relText = (r?: string) => (r ? r.replace(/_of$/, '').replace(/_/g, ' ') : 'a connection');

function initials(name: string): string {
  const p = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? '?') + (p.length > 1 ? p[p.length - 1]![0]! : '')).toUpperCase();
}

const BASIC_ITEMS = ['Name', 'Your relationship to each other', 'Profile photo'];
const FULL_EXTRA = ['Contact details (phone, email)', 'Address', 'Languages'];
const NEVER_ITEMS = ['ID & passport numbers', 'Documents & scans', 'Date of birth', 'Bank & financial details'];

function Avatar({ name, photo, size = 44 }: { name: string; photo?: string; size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, background: 'linear-gradient(135deg,#EAF0FB,#EDE9FE)', display: 'grid', placeItems: 'center' }}>
      {photo ? <img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontWeight: 700, color: '#5B5BD6', fontSize: size / 3 }}>{initials(name)}</span>}
    </div>
  );
}

function ConsentModal({ req, onClose, onAccepted }: { req: IncomingRequest; onClose: () => void; onAccepted: () => void }) {
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const theyShareFull = req.shareLevel === 'full';

  const accept = async () => {
    if (!consent || busy) return;
    setBusy(true); setErr('');
    try { await api.requests.accept(req.id); onAccepted(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not connect. Please try again.'); setBusy(false); }
  };

  return (
    <div className="anv-modal-backdrop" onClick={onClose}>
      <div className="anv-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
        <div className="anv-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Avatar name={req.fromName} {...(req.fromPhoto ? { photo: req.fromPhoto } : {})} />
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 760, color: '#101828' }}>{req.fromName}</h3>
              <div style={{ fontSize: 12.5, color: '#667085' }}>wants to connect as your <b style={{ textTransform: 'capitalize' }}>{relText(req.relationship)}</b></div>
            </div>
          </div>
          <button type="button" className="anv-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={16} /></button>
        </div>

        <div className="anv-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ margin: 0, fontSize: 13, color: '#475467', lineHeight: 1.5 }}>
            Before you connect, here’s exactly what each of you will be able to see. You can change what you share, or disconnect, at any time.
          </p>

          <div style={{ borderRadius: 12, border: '1px solid #A6F4C5', background: '#ECFDF3', padding: 14 }}>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#067647', marginBottom: 6 }}>{req.fromName} will share with you ({theyShareFull ? 'Full profile' : 'Basic'})</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#1F4D33', lineHeight: 1.6 }}>
              {[...BASIC_ITEMS, ...(theyShareFull ? FULL_EXTRA : [])].map((i) => <li key={i}>{i}</li>)}
            </ul>
          </div>

          <div style={{ borderRadius: 12, border: '1px solid #D6E4FF', background: '#F5F8FF', padding: 14 }}>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#3538CD', marginBottom: 6 }}>You will share with {req.fromName} (Basic — to start)</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#293B66', lineHeight: 1.6 }}>
              {BASIC_ITEMS.map((i) => <li key={i}>{i}</li>)}
            </ul>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#B42318', margin: '10px 0 6px' }}>Never shared by a connection</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#7A271A', lineHeight: 1.6 }}>
              {NEVER_ITEMS.map((i) => <li key={i}>{i}</li>)}
            </ul>
          </div>

          <div style={{ fontSize: 11.5, color: '#667085', lineHeight: 1.6 }}>
            <b>Terms.</b> Connecting creates a mutual link in your family networks and shares only the information shown above, at the <b>Basic</b> level by default. Sensitive records (identity numbers, documents, dates of birth and financial details) are <b>never</b> shared by a connection — only by a separate, explicit, per-item share that you control. You may revoke this connection at any time, which stops all future sharing. By continuing you confirm the stated relationship is accurate and consent to the sharing described, under Anvaya’s{' '}
            <Link href="/privacypolicy" target="_blank" style={{ color: '#3538CD', fontWeight: 600 }}>Privacy Policy</Link> and{' '}
            <Link href="/tc" target="_blank" style={{ color: '#3538CD', fontWeight: 600 }}>Terms</Link>.
          </div>

          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
            <input data-util type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 3, width: 16, height: 16 }} />
            <span style={{ fontSize: 12.5, color: '#1F2A3D', fontWeight: 600 }}>I understand what will be shared and consent to connect with {req.fromName}.</span>
          </label>
          {err && <p style={{ margin: 0, fontSize: 12.5, color: '#B42318', fontWeight: 600 }}>{err}</p>}
        </div>

        <div className="anv-modal-foot">
          <button type="button" className="anv-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={accept} disabled={!consent || busy}>
            {busy ? 'Connecting…' : 'Accept & connect'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConnectionRequests() {
  const [reqs, setReqs] = useState<IncomingRequest[]>([]);
  const [busy, setBusy] = useState('');
  const [reviewing, setReviewing] = useState<IncomingRequest | null>(null);

  const load = useCallback(() => {
    if (!apiEnabled()) return;
    api.requests.incoming().then(setReqs).catch(() => undefined);
  }, []);
  useEffect(() => { load(); }, [load]);

  const decline = async (id: string) => {
    setBusy(id);
    try { await api.requests.decline(id); setReqs((r) => r.filter((x) => x.id !== id)); }
    catch { /* leave it */ } finally { setBusy(''); }
  };
  const afterAccept = (id: string) => { setReqs((r) => r.filter((x) => x.id !== id)); setReviewing(null); };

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
            <Avatar name={r.fromName} {...(r.fromPhoto ? { photo: r.fromPhoto } : {})} />
            <div style={{ flex: 1, minWidth: 160 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#101828' }}>{r.fromName}</div>
              <div style={{ fontSize: 12.5, color: '#667085' }}>Wants to connect as your <b style={{ textTransform: 'capitalize' }}>{relText(r.relationship)}</b></div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="anv-btn" onClick={() => decline(r.id)} disabled={busy === r.id}>Decline</button>
              <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={() => setReviewing(r)} disabled={busy === r.id}>Review &amp; accept</button>
            </div>
          </div>
        ))}
      </div>
      {reviewing && <ConsentModal req={reviewing} onClose={() => setReviewing(null)} onAccepted={() => afterAccept(reviewing.id)} />}
    </section>
  );
}
