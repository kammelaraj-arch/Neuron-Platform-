'use client';

// Outlook-style 3-pane mail reader. Pane 1: accounts rail · Pane 2: Outlook-style message list
// (avatar · sender/subject/preview · date, grouped by day, click-to-open — no checkboxes) ·
// Pane 3: reading pane (full body in a sandboxed iframe + attachment download). Read-only here.

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, ApiError, type MailMessage, type MailDetail, type MailAttachment } from '@/lib/api';
import { senderName, isRenewalEmail } from '@/lib/mail-insights';

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`Timed out after ${Math.round(ms / 1000)}s — the server took too long.`)), ms))]);
}

const AV_COLORS = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6'];
function avatarColor(s: string): string { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return AV_COLORS[Math.abs(h) % AV_COLORS.length]!; }
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
  return (parts[0]?.[0] ?? '?').toUpperCase();
}
function fmtSize(n: number): string { return !n ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`; }
function fmtFull(iso: string): string { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }

const BUCKETS = ['Today', 'Yesterday', 'This week', 'This month', 'Earlier'] as const;
function bucketOf(iso: string, now: Date): string {
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return 'Earlier';
  const t = new Date(now); t.setHours(0, 0, 0, 0);
  const y = new Date(t); y.setDate(y.getDate() - 1);
  const w = new Date(t); w.setDate(w.getDate() - 7);
  const m = new Date(t); m.setDate(1);
  if (d >= t) return 'Today'; if (d >= y) return 'Yesterday'; if (d >= w) return 'This week'; if (d >= m) return 'This month'; return 'Earlier';
}
function rowDate(iso: string, now: Date): string {
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return '';
  const b = bucketOf(iso, now);
  if (b === 'Today' || b === 'Yesterday') return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (b === 'This week') return d.toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
}

export function OutlookInbox() {
  const [msgs, setMsgs] = useState<MailMessage[] | null>(null);
  const [accounts, setAccounts] = useState<Array<{ id: string; account: string | null; provider: string }>>([]);
  const [filter, setFilter] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [anyConnected, setAnyConnected] = useState(false);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  const [selId, setSelId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MailDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErr, setDetailErr] = useState('');

  useEffect(() => {
    if (!apiEnabled()) { setLoading(false); return; }
    (async () => {
      const accts = await api.connect.accounts().catch(() => [] as Array<{ id: string; account: string | null; provider: string }>);
      setAccounts(accts); setAnyConnected(accts.length > 0);
      try { const mail = await api.connect.mailAll(); setMsgs(mail.messages); }
      catch { setErr('Could not load your mail just now.'); setMsgs([]); }
      finally { setLoading(false); }
    })();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (msgs ?? []).filter((m) =>
      (!filter || (m.account ?? null) === filter) &&
      (!q || `${m.from} ${m.subject} ${m.snippet}`.toLowerCase().includes(q)));
  }, [msgs, filter, search]);

  const groups = useMemo(() => {
    const now = new Date();
    const map = new Map<string, MailMessage[]>();
    for (const m of filtered) { const b = bucketOf(m.date, now); (map.get(b) ?? map.set(b, []).get(b)!).push(m); }
    return BUCKETS.filter((b) => map.has(b)).map((b) => ({ bucket: b, items: map.get(b)! }));
  }, [filtered]);

  useEffect(() => {
    if (!selId) { setDetail(null); return; }
    const m = (msgs ?? []).find((x) => x.id === selId); if (!m) return;
    let live = true; setDetailLoading(true); setDetailErr(''); setDetail(null);
    withTimeout(api.connect.message({ account: m.account ?? null, id: m.id }), 30000)
      .then((d) => { if (live) setDetail(d); })
      .catch((e) => { if (live) setDetailErr(e instanceof ApiError ? `Couldn’t open: ${e.message}` : (e instanceof Error ? e.message : 'Could not open this message.')); })
      .finally(() => { if (live) setDetailLoading(false); });
    return () => { live = false; };
  }, [selId, msgs]);

  const downloadAttachment = async (a: MailAttachment) => {
    if (!detail) return;
    try {
      const { dataBase64 } = await api.connect.attachment({ account: detail.account, id: detail.id, attachmentId: a.id });
      const bytes = Uint8Array.from(atob(dataBase64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: a.mime }));
      const link = document.createElement('a'); link.href = url; link.download = a.name; link.click(); URL.revokeObjectURL(url);
    } catch { /* ignore */ }
  };

  if (loading) return <div className="dash-empty">Loading your messages…</div>;
  if (!anyConnected) {
    return (
      <div className="dash-empty">
        Connect your email so Anvaya can surface bills, renewals and documents here.{' '}
        <Link href="/app/connections">Connect an account →</Link>
      </div>
    );
  }

  const acctLabel = (a: { account: string | null; provider: string }) => a.account || (a.provider === 'google' ? 'Gmail' : a.provider === 'microsoft' ? 'Outlook' : a.provider);
  const now = new Date();
  const reading = msgs?.find((m) => m.id === selId);

  return (
    <div className="mail-shell">
      {/* Pane 1 — accounts */}
      <aside className="mail-rail">
        <button type="button" className={`mail-rail-item ${filter === null ? 'on' : ''}`} onClick={() => setFilter(null)}>
          <Icon name="inbox" size={15} /> All inboxes
        </button>
        {accounts.map((a) => (
          <button key={a.id} type="button" className={`mail-rail-item ${filter === (a.account ?? null) ? 'on' : ''}`} onClick={() => setFilter(a.account ?? null)} title={acctLabel(a)}>
            <Icon name="mail" size={15} /> <span className="mail-rail-label">{acctLabel(a)}</span>
          </button>
        ))}
      </aside>

      {/* Pane 2 — Outlook-style message list */}
      <div className="mail-list">
        <div className="mail-search">
          <Icon name="search" size={14} color="#8A94A6" />
          <input data-util type="text" placeholder="Search mail" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {err ? <div className="dash-empty">{err}</div> : filtered.length === 0 ? <div className="dash-empty">No messages.</div> : (
          <div className="mail-rows">
            {groups.map((g) => (
              <div key={g.bucket}>
                <div className="mail-group">{g.bucket}</div>
                {g.items.map((m) => (
                  <button type="button" key={m.id} className={`mail-row ${m.id === selId ? 'sel' : ''}`} onClick={() => setSelId(m.id)}>
                    <span className="mail-av" style={{ background: avatarColor(m.from) }}>{initials(senderName(m.from))}</span>
                    <span className="mail-row-main">
                      <span className="mail-row-top">
                        <b className={m.unread ? 'unread' : ''}>{senderName(m.from)}</b>
                        <span className="mail-row-date">{rowDate(m.date, now)}</span>
                      </span>
                      <span className="mail-row-subj">{m.subject || '(no subject)'}{isRenewalEmail(m) ? <span className="mail-tag">renewal</span> : null}</span>
                      <span className="mail-row-snip">{m.snippet}</span>
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pane 3 — reading pane */}
      <div className="mail-read">
        {!selId ? <div className="dash-empty" style={{ margin: 'auto' }}>Select a message to read it.</div>
          : detailLoading ? <div className="dash-empty" style={{ margin: 'auto' }}>Opening…</div>
          : detailErr ? <div className="dash-empty" style={{ margin: 'auto' }}>{detailErr}</div>
          : detail ? (
            <>
              <div className="mail-read-head">
                <h2>{detail.subject || '(no subject)'}</h2>
                <div className="mail-read-from">
                  <span className="mail-av sm" style={{ background: avatarColor(detail.from) }}>{initials(senderName(detail.from))}</span>
                  <span><b>{senderName(detail.from)}</b>{detail.to ? <span className="mail-read-to"> to {detail.to}</span> : ''}<br /><span className="mail-read-date">{fmtFull(detail.date)}{detail.account ? ` · ${detail.account}` : ''}</span></span>
                </div>
                {detail.attachments.length > 0 && (
                  <div className="mail-atts">
                    {detail.attachments.map((a) => (
                      <button key={a.id} type="button" className="mail-att" onClick={() => downloadAttachment(a)} title={`${a.name} (${fmtSize(a.size)})`}>
                        <Icon name="paperclip" size={13} /> <span>{a.name}</span> <span className="mail-att-size">{fmtSize(a.size)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <iframe title="message body" sandbox="" className="mail-body"
                srcDoc={detail.bodyHtml || `<!doctype html><meta charset="utf-8"><body style="font-family:system-ui,-apple-system,sans-serif;font-size:14px;color:#1F2A3D;white-space:pre-wrap;word-break:break-word;padding:6px">${escapeHtml(detail.bodyText)}</body>`} />
            </>
          ) : reading ? <div className="dash-empty" style={{ margin: 'auto' }}>Opening…</div> : null}
      </div>
    </div>
  );
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
