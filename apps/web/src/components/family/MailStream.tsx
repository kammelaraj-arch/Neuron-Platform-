'use client';

// Live mailbox stream — reads recent messages (metadata + snippet only) from the family's
// connected email accounts (Gmail / Outlook) via the connect API, newest first. Flags likely
// bills/renewals so they can surface as reminders. Read-only; nothing is stored client-side or
// invented — until an account is connected it shows an honest connect state.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, apiEnabled, type MailMessage } from '@/lib/api';

type Msg = MailMessage & { account?: string };

function Ico({ d, size = 17 }: { d: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

// Subjects/snippets that look like a bill, renewal or due date — surfaced as reminders.
const RENEWAL_RX = /\b(renew(al|s|ing)?|expir(e|es|ing|y)|due|overdue|invoice|bill|statement|payment|premium|policy)\b/i;
const initial = (s: string) => (s.replace(/[<>"]/g, '').trim()[0] || '?').toUpperCase();
const when = (iso: string) => { const t = Date.parse(iso); if (Number.isNaN(t)) return ''; const d = new Date(t); const days = Math.floor((Date.now() - t) / 86400000); return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? `${days}d ago` : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };

export function MailStream() {
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [anyConnected, setAnyConnected] = useState(false);
  const [sources, setSources] = useState<Array<{ account: string | null; provider: string; count: number; error?: string }>>([]);
  const [debug, setDebug] = useState<{ region: string; circleId: string; rowsForCircle: number; rowsInRegion: number; circlesInRegion: string[] } | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!apiEnabled()) { setLoading(false); return; }
    (async () => {
      // Fetch accounts and mail INDEPENDENTLY, so a mail-fetch error no longer masquerades as
      // "not connected" (the two used to share one Promise.all).
      const accts = await api.connect.accounts().catch(() => [] as Array<{ id: string }>);
      setAnyConnected(accts.length > 0);
      try {
        const mail = await api.connect.mailAll();
        setMsgs(mail.messages as Msg[]);
        setSources(mail.sources ?? []);
        setDebug(mail.debug ?? null);
      } catch { setErr('Could not load your mail just now.'); setMsgs([]); }
      finally { setLoading(false); }
    })();
  }, []);

  // A small diagnostic line so an unexpected empty/not-connected state reveals where the reader is
  // looking vs where connections actually live.
  const diag = debug ? (
    <p style={{ margin: '8px 0 0', fontSize: 11, color: '#8A94A6' }}>
      region {debug.region} · circle {debug.circleId || '—'} · here {debug.rowsForCircle} · in-region {debug.rowsInRegion}
      {debug.rowsInRegion > debug.rowsForCircle && debug.circlesInRegion.length > 0 ? ` · stored under ${debug.circlesInRegion.join(', ')}` : ''}
    </p>
  ) : null;

  if (loading) return <div className="dash-empty">Loading your messages…</div>;
  if (!anyConnected) {
    return (
      <div className="dash-empty">
        Connect your email so Anvaya can surface bills, renewals and documents here.{' '}
        <Link href="/app/connections">Connect an account →</Link>
        {diag}
      </div>
    );
  }
  if (err) return <div className="dash-empty">{err}</div>;
  if (msgs && msgs.length === 0) {
    const failed = sources.filter((s) => s.error);
    return (
      <div className="dash-empty">
        No recent messages found in your connected accounts.
        {failed.length > 0 && (
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12.5, color: '#B42318' }}>
            {failed.map((s, i) => (
              <li key={i}>{s.provider}{s.account ? ` (${s.account})` : ''}: {s.error}</li>
            ))}
          </ul>
        )}
        {diag}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {(msgs ?? []).map((m) => {
        const flag = RENEWAL_RX.test(`${m.subject} ${m.snippet}`);
        return (
          <div key={m.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '11px 6px', borderBottom: '1px solid var(--fam-line,#EEF0F4)' }}>
            <span style={{ flexShrink: 0, width: 34, height: 34, borderRadius: '50%', background: 'linear-gradient(135deg,#6366F1,#0A84FF)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14 }}>{initial(m.from)}</span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: m.unread ? 700 : 600, fontSize: 13.5, color: '#101828', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.from || 'Unknown sender'}</span>
                {m.unread && <span style={{ flexShrink: 0, width: 7, height: 7, borderRadius: '50%', background: '#0A84FF' }} />}
                {flag && <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: '#B54708', background: '#FFFAEB', borderRadius: 6, padding: '1px 6px' }}>RENEWAL?</span>}
                <span style={{ marginLeft: 'auto', flexShrink: 0, fontSize: 11.5, color: '#98A2B3' }}>{when(m.date)}</span>
              </div>
              <div style={{ fontSize: 13, color: '#344054', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.subject || '(no subject)'}</div>
              <div style={{ fontSize: 12, color: '#98A2B3', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.snippet}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
