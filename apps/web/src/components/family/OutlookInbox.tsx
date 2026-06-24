'use client';

// Outlook-style 3-pane mail reader, built on the control library (DataGrid for the message list).
// Pane 1: accounts/folders rail · Pane 2: message list (grid) · Pane 3: reading pane (full body +
// attachments). Read-only in this phase; the body renders inside a sandboxed iframe (no scripts).

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { DataGrid, ThemeProvider, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import { api, apiEnabled, type MailMessage, type MailDetail, type MailAttachment } from '@/lib/api';
import { senderName, isRenewalEmail } from '@/lib/mail-insights';

function fmtDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function fmtSize(n: number): string {
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function OutlookInbox() {
  const [msgs, setMsgs] = useState<MailMessage[] | null>(null);
  const [accounts, setAccounts] = useState<Array<{ id: string; account: string | null; provider: string }>>([]);
  const [filter, setFilter] = useState<string | null>(null);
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
      setAccounts(accts);
      setAnyConnected(accts.length > 0);
      try { const mail = await api.connect.mailAll(); setMsgs(mail.messages); }
      catch { setErr('Could not load your mail just now.'); setMsgs([]); }
      finally { setLoading(false); }
    })();
  }, []);

  const filtered = useMemo(() => (msgs ?? []).filter((m) => !filter || (m.account ?? null) === filter), [msgs, filter]);

  // Open the selected message in the reading pane.
  useEffect(() => {
    if (!selId) { setDetail(null); return; }
    const m = (msgs ?? []).find((x) => x.id === selId);
    if (!m) return;
    let live = true;
    setDetailLoading(true); setDetailErr(''); setDetail(null);
    api.connect.message({ account: m.account ?? null, id: m.id })
      .then((d) => { if (live) setDetail(d); })
      .catch(() => { if (live) setDetailErr('Could not open this message.'); })
      .finally(() => { if (live) setDetailLoading(false); });
    return () => { live = false; };
  }, [selId, msgs]);

  const source: GridDataSource<MailMessage> = {
    columns: [
      { key: 'from', header: 'From', value: (m) => senderName(m.from) },
      { key: 'subject', header: 'Subject', value: (m) => m.subject || '(no subject)' },
      { key: 'date', header: 'Date', value: (m) => m.date || '' },
    ],
    rows: filtered,
  };

  const downloadAttachment = async (a: MailAttachment) => {
    if (!detail) return;
    try {
      const { dataBase64 } = await api.connect.attachment({ account: detail.account, id: detail.id, attachmentId: a.id });
      const bytes = Uint8Array.from(atob(dataBase64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: a.mime }));
      const link = document.createElement('a');
      link.href = url; link.download = a.name; link.click();
      URL.revokeObjectURL(url);
    } catch { /* surfaced inline below if needed */ }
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

  return (
    <div className="mail-shell">
      {/* Pane 1 — accounts / folders */}
      <aside className="mail-rail">
        <button type="button" className={`mail-rail-item ${filter === null ? 'on' : ''}`} onClick={() => setFilter(null)}>
          <Icon name="inbox" size={15} /> All inboxes
        </button>
        {accounts.map((a) => (
          <button key={a.id} type="button" className={`mail-rail-item ${filter === (a.account ?? null) ? 'on' : ''}`} onClick={() => setFilter(a.account ?? null)} title={acctLabel(a)}>
            <Icon name={a.provider === 'google' ? 'mail' : 'mail'} size={15} /> <span className="mail-rail-label">{acctLabel(a)}</span>
          </button>
        ))}
      </aside>

      {/* Pane 2 — message list (control-library DataGrid) */}
      <div className="mail-list">
        {err ? <div className="dash-empty">{err}</div> : (
          <ThemeProvider>
            <DataGrid
              source={source}
              theme="cloud"
              pageSize={12}
              selection="single"
              rowKey={(m) => m.id}
              onSelectionChange={(keys) => setSelId(keys[0] ?? null)}
              searchPlaceholder="Search mail"
              emptyLabel="No messages"
              cellRenderers={{
                from: (m) => (
                  <span style={{ fontWeight: m.unread ? 700 : 500 }}>
                    {senderName(m.from)}{isRenewalEmail(m) ? <span className="mail-tag">renewal</span> : null}
                  </span>
                ),
                date: (m) => <span style={{ color: '#8A94A6', fontSize: 12.5 }}>{fmtDate(m.date)}</span>,
              }}
            />
          </ThemeProvider>
        )}
      </div>

      {/* Pane 3 — reading pane */}
      <div className="mail-read">
        {!selId ? (
          <div className="dash-empty" style={{ margin: 'auto' }}>Select a message to read it.</div>
        ) : detailLoading ? (
          <div className="dash-empty" style={{ margin: 'auto' }}>Opening…</div>
        ) : detailErr ? (
          <div className="dash-empty" style={{ margin: 'auto' }}>{detailErr}</div>
        ) : detail ? (
          <>
            <div className="mail-read-head">
              <h2>{detail.subject || '(no subject)'}</h2>
              <div className="mail-read-meta"><b>{senderName(detail.from)}</b>{detail.to ? ` → ${detail.to}` : ''}</div>
              <div className="mail-read-date">{fmtDate(detail.date)}{detail.account ? ` · ${detail.account}` : ''}</div>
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
            <iframe
              title="message body"
              sandbox=""
              className="mail-body"
              srcDoc={detail.bodyHtml || `<!doctype html><meta charset="utf-8"><body style="font-family:system-ui,-apple-system,sans-serif;font-size:14px;color:#1F2A3D;white-space:pre-wrap;word-break:break-word;padding:4px">${escapeHtml(detail.bodyText)}</body>`}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
