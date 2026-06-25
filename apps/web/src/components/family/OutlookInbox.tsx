'use client';

// Outlook-style mail client. Read + layout phase: account pills (no wasted side column), search,
// hover/select checkboxes + select-all, paging, mobile-first (list <-> reading toggle), and a
// reading pane (action bar + full body in a sandboxed iframe + attachments). Write actions
// (reply/forward/compose/delete/move) arrive in the write-enabled phase.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, ApiError, type MailMessage, type MailDetail, type MailAttachment } from '@/lib/api';
import { senderName, isRenewalEmail } from '@/lib/mail-insights';
import { MailCompose, type ComposeMode } from './MailCompose';

type MailFolder = 'inbox' | 'sent' | 'drafts' | 'junk' | 'archive' | 'deleted';
type FocusFilter = 'all' | 'focused' | 'other';
const FOLDERS: Array<{ id: MailFolder; label: string }> = [
  { id: 'inbox', label: 'Inbox' }, { id: 'sent', label: 'Sent' }, { id: 'drafts', label: 'Drafts' },
  { id: 'junk', label: 'Junk' }, { id: 'archive', label: 'Archive' }, { id: 'deleted', label: 'Deleted' },
];
const PAGE = 30;
const AV_COLORS = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6'];
function avatarColor(s: string): string { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return AV_COLORS[Math.abs(h) % AV_COLORS.length]!; }
function initials(name: string): string { const p = name.trim().split(/\s+/).filter(Boolean); return (p.length >= 2 ? p[0]![0]! + p[1]![0]! : (p[0]?.[0] ?? '?')).toUpperCase(); }
function fmtSize(n: number): string { return !n ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`; }
function fmtFull(iso: string): string { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> { return Promise.race([p, new Promise<never>((_, r) => setTimeout(() => r(new Error(`Timed out after ${Math.round(ms / 1000)}s — the server took too long.`)), ms))]); }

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
  const [page, setPage] = useState(1);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [anyConnected, setAnyConnected] = useState(false);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  const [selId, setSelId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MailDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErr, setDetailErr] = useState('');
  const [note, setNote] = useState('');
  const [compose, setCompose] = useState<ComposeMode | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // folderSel is either a well-known folder id ('inbox'…) or a custom folder 'cf:<connId>:<folderId>'.
  const [folderSel, setFolderSel] = useState<string>('inbox');
  const [focus, setFocus] = useState<FocusFilter>('all');
  const [folderAccounts, setFolderAccounts] = useState<Array<{ connId: string; account: string | null; provider: string; folders: Array<{ id: string; name: string }> }>>([]);

  const mailQuery = useCallback((sel: string) => {
    if (sel.startsWith('cf:')) { const rest = sel.slice(3); const i = rest.indexOf(':'); return { connId: rest.slice(0, i), folderId: rest.slice(i + 1) }; }
    return { folder: sel };
  }, []);

  // Load (and refresh) the current folder. Used on the 60s poll, manual refresh, and after sending —
  // so new mail appears without reloading the page. Keeps the current selection.
  const loadMail = useCallback(async (showSpinner = false) => {
    if (!apiEnabled()) return;
    if (showSpinner) setRefreshing(true);
    try { const mail = await api.connect.mailAll(mailQuery(folderSel)); setMsgs(mail.messages); setErr(''); }
    catch { setErr('Could not load your mail just now.'); }
    finally { if (showSpinner) setRefreshing(false); }
  }, [folderSel, mailQuery]);

  // Accounts + their custom folders, once.
  useEffect(() => {
    if (!apiEnabled()) { setLoading(false); return; }
    api.connect.accounts().then((a) => { setAccounts(a); setAnyConnected(a.length > 0); }).catch(() => { /* none */ });
    api.connect.folders().then((r) => setFolderAccounts(r.accounts)).catch(() => { /* optional */ });
  }, []);

  // Load whenever the folder changes (and on mount). Clears the open message when switching folders.
  useEffect(() => {
    if (!apiEnabled()) { setLoading(false); return; }
    setSelId(null); setCompose(null); setPage(1);
    (async () => {
      try { const mail = await api.connect.mailAll(mailQuery(folderSel)); setMsgs(mail.messages); setErr(''); }
      catch { setErr('Could not load your mail just now.'); setMsgs([]); }
      finally { setLoading(false); }
    })();
  }, [folderSel, mailQuery]);

  // Keep the list fresh without a manual reload: poll every 25s AND refresh the moment the tab
  // regains focus / becomes visible (so returning to Anvaya shows new mail at once). Skipped while
  // composing so a refresh can't disrupt a half-written message.
  useEffect(() => {
    const tick = () => { if (!compose && (typeof document === 'undefined' || document.visibilityState !== 'hidden')) void loadMail(false); };
    const id = setInterval(tick, 25_000);
    const onVisible = () => { if (document.visibilityState === 'visible') tick(); };
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(id); window.removeEventListener('focus', tick); document.removeEventListener('visibilitychange', onVisible); };
  }, [loadMail, compose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const focusOn = folderSel === 'inbox' && focus !== 'all';
    return (msgs ?? []).filter((m) =>
      (!filter || (m.account ?? null) === filter)
      && (!focusOn || (m.classification ?? 'focused') === focus)
      && (!q || `${m.from} ${m.subject} ${m.snippet}`.toLowerCase().includes(q)));
  }, [msgs, filter, search, folderSel, focus]);

  useEffect(() => { setPage(1); }, [filter, search]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const pageItems = useMemo(() => filtered.slice((page - 1) * PAGE, page * PAGE), [filtered, page]);
  const groups = useMemo(() => {
    const now = new Date(); const map = new Map<string, MailMessage[]>();
    for (const m of pageItems) { const b = bucketOf(m.date, now); (map.get(b) ?? map.set(b, []).get(b)!).push(m); }
    return BUCKETS.filter((b) => map.has(b)).map((b) => ({ bucket: b, items: map.get(b)! }));
  }, [pageItems]);

  useEffect(() => {
    if (!selId) { setDetail(null); return; }
    const m = (msgs ?? []).find((x) => x.id === selId); if (!m) return;
    let live = true; setDetailLoading(true); setDetailErr(''); setDetail(null);
    // Generous client cap: the server bounds each provider call to ~12s, so a real failure
    // surfaces as a SPECIFIC server error well before this fires (this is only a last-resort net).
    withTimeout(api.connect.message({ account: m.account ?? null, id: m.id, ...(m.connId ? { connId: m.connId } : {}) }), 35000)
      .then((d) => { if (live) setDetail(d); })
      .catch((e) => { if (live) setDetailErr(e instanceof ApiError ? `Couldn’t open: ${e.message}` : e instanceof Error ? e.message : 'Could not open this message.'); })
      .finally(() => { if (live) setDetailLoading(false); });
    return () => { live = false; };
  }, [selId, msgs]);

  const toggleCheck = (id: string, e: React.MouseEvent) => { e.stopPropagation(); setChecked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; }); };
  const allOnPageChecked = pageItems.length > 0 && pageItems.every((m) => checked.has(m.id));
  const toggleAll = () => setChecked((s) => { const n = new Set(s); if (allOnPageChecked) pageItems.forEach((m) => n.delete(m.id)); else pageItems.forEach((m) => n.add(m.id)); return n; });

  // Fetch an attachment's bytes and turn them into a blob URL (the browser builds the file).
  const attachmentUrl = async (a: MailAttachment): Promise<{ url: string } | null> => {
    if (!detail) return null;
    const connId = (msgs ?? []).find((x) => x.id === detail.id)?.connId;
    const { dataBase64 } = await api.connect.attachment({ account: detail.account, id: detail.id, attachmentId: a.id, ...(connId ? { connId } : {}) });
    const bytes = Uint8Array.from(atob(dataBase64), (c) => c.charCodeAt(0));
    return { url: URL.createObjectURL(new Blob([bytes], { type: a.mime })) };
  };
  const downloadAttachment = async (a: MailAttachment) => {
    try {
      const r = await attachmentUrl(a); if (!r) return;
      const link = document.createElement('a'); link.href = r.url; link.download = a.name; link.click();
      setTimeout(() => URL.revokeObjectURL(r.url), 10000);
    } catch { setNote('Could not download the attachment.'); }
  };
  const openAttachment = async (a: MailAttachment) => {
    try {
      const r = await attachmentUrl(a); if (!r) return;
      window.open(r.url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(r.url), 60000);
    } catch { setNote('Could not open the attachment.'); }
  };
  const soon = (what: string) => setNote(`${what} arrives in the next update.`);

  const onSent = (msg: string) => { setCompose(null); setNote(msg); void loadMail(true); };
  const saveSender = async () => {
    if (!detail) return;
    const m = detail.from.match(/<([^>]+)>/);
    const email = (m ? m[1]! : detail.from).trim();
    if (!email) { setNote('No sender email to save.'); return; }
    try {
      const r = await api.contacts.fromEmail({ name: senderName(detail.from), email, account: detail.account });
      setNote(r.deduped ? `${email} is already in your contacts.` : `Saved ${email} to your contacts.`);
    } catch (e) { setNote(e instanceof ApiError ? e.message : 'Could not save the contact.'); }
  };
  const deleteCurrent = async () => {
    if (!detail || deleting) return;
    setDeleting(true);
    try {
      await api.connect.deleteMail({ connId: detail.connId, account: detail.account, id: detail.id });
      setMsgs((prev) => (prev ?? []).filter((m) => m.id !== detail.id));
      setSelId(null); setDetail(null); setNote('Moved to Trash.');
    } catch (e) { setNote(e instanceof ApiError ? e.message : 'Could not delete — the account may need reconnecting to grant access.'); }
    finally { setDeleting(false); }
  };

  if (loading) return <div className="dash-empty">Loading your messages…</div>;
  if (!anyConnected) {
    return <div className="dash-empty">Connect your email so Anvaya can surface bills, renewals and documents here. <Link href="/app/connections">Connect an account →</Link></div>;
  }

  const acctLabel = (a: { account: string | null; provider: string }) => a.account || (a.provider === 'google' ? 'Gmail' : a.provider === 'microsoft' ? 'Outlook' : a.provider);
  const now = new Date();
  // reply / reply-all / forward render inline in the reading pane; 'compose' (New) is the modal.
  const inlineCompose = compose && compose !== 'compose' ? compose : null;

  return (
    <div className={`mail-shell ${selId || compose ? 'reading' : ''}`}>
      {/* LIST */}
      <div className="mail-list">
        <div className="mail-pills">
          <button type="button" className={`mail-pill ${filter === null ? 'on' : ''}`} onClick={() => setFilter(null)}><Icon name="inbox" size={13} /> All</button>
          {accounts.map((a) => (
            <button key={a.id} type="button" className={`mail-pill ${filter === (a.account ?? null) ? 'on' : ''}`} onClick={() => setFilter(a.account ?? null)} title={acctLabel(a)}><Icon name="mail" size={13} /> <span>{acctLabel(a)}</span></button>
          ))}
        </div>
        <div className="mail-folderbar">
          <select data-util className="mail-folder" value={folderSel} onChange={(e) => setFolderSel(e.target.value)} aria-label="Folder">
            <optgroup label="All accounts">
              {FOLDERS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </optgroup>
            {folderAccounts.filter((a) => a.folders.length > 0).map((a) => (
              <optgroup key={a.connId} label={a.account || (a.provider === 'google' ? 'Gmail' : 'Outlook')}>
                {a.folders.map((f) => <option key={f.id} value={`cf:${a.connId}:${f.id}`}>{f.name}</option>)}
              </optgroup>
            ))}
          </select>
          {folderSel === 'inbox' && (
            <div className="mail-focus">
              {(['focused', 'other', 'all'] as FocusFilter[]).map((f) => (
                <button type="button" key={f} className={`mail-focus-tab ${focus === f ? 'on' : ''}`} onClick={() => { setFocus(f); setPage(1); }}>{f === 'focused' ? 'Focused' : f === 'other' ? 'Other' : 'All'}</button>
              ))}
            </div>
          )}
        </div>
        <div className="mail-toolbar">
          <button type="button" className="mail-checkall" onClick={toggleAll} title="Select all on this page" aria-label="Select all">
            <span className={`mail-cbox ${allOnPageChecked ? 'on' : ''}`}>{allOnPageChecked ? <Icon name="check" size={12} color="#fff" /> : null}</span>
          </button>
          <div className="mail-search"><Icon name="search" size={14} color="#8A94A6" /><input data-util type="text" placeholder="Search mail" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <button type="button" className="mail-refresh" onClick={() => loadMail(true)} disabled={refreshing} title="Refresh" aria-label="Refresh">{refreshing ? '…' : '↻'}</button>
          <button type="button" className="mail-compose" onClick={() => { setSelId(null); setCompose('compose'); }} title="New message"><Icon name="add" size={14} color="#fff" /> <span>New</span></button>
        </div>
        {checked.size > 0 && (
          <div className="mail-bulkbar">
            <span>{checked.size} selected</span>
            <button type="button" onClick={() => soon('Bulk actions (delete / move / mark)')}>Delete</button>
            <button type="button" onClick={() => soon('Bulk actions (delete / move / mark)')}>Move</button>
            <button type="button" onClick={() => setChecked(new Set())}>Clear</button>
          </div>
        )}
        {err ? <div className="dash-empty">{err}</div> : filtered.length === 0 ? <div className="dash-empty">No messages.</div> : (
          <div className="mail-rows">
            {groups.map((g) => (
              <div key={g.bucket}>
                <div className="mail-group">{g.bucket}</div>
                {g.items.map((m) => (
                  <div key={m.id} className={`mail-row ${m.id === selId ? 'sel' : ''} ${checked.has(m.id) ? 'checked' : ''}`} onClick={() => setSelId(m.id)} role="button" tabIndex={0}>
                    <button type="button" className="mail-check" onClick={(e) => toggleCheck(m.id, e)} aria-label="Select message">
                      <span className={`mail-cbox ${checked.has(m.id) ? 'on' : ''}`}>{checked.has(m.id) ? <Icon name="check" size={12} color="#fff" /> : null}</span>
                    </button>
                    <span className="mail-av" style={{ background: avatarColor(m.from) }}>{initials(senderName(m.from))}</span>
                    <span className="mail-row-main">
                      <span className="mail-row-top"><b className={m.unread ? 'unread' : ''}>{senderName(m.from)}</b><span className="mail-row-date">{rowDate(m.date, now)}</span></span>
                      <span className="mail-row-subj">{m.subject || '(no subject)'}{isRenewalEmail(m) ? <span className="mail-tag">renewal</span> : null}</span>
                      <span className="mail-row-snip">{m.snippet}</span>
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        {totalPages > 1 && (
          <div className="mail-paging">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>‹ Prev</button>
            <span>{page} / {totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next ›</button>
          </div>
        )}
      </div>

      {/* READING PANE */}
      <div className="mail-read">
        <div className="mail-actionbar">
          <button type="button" className="mail-back" onClick={() => setSelId(null)} aria-label="Back"><Icon name="expand_more" size={16} /></button>
          <button type="button" className="mail-action" disabled={!detail} onClick={() => setCompose('reply')}>Reply</button>
          <button type="button" className="mail-action" disabled={!detail} onClick={() => setCompose('reply_all')}>Reply all</button>
          <button type="button" className="mail-action" disabled={!detail} onClick={() => setCompose('forward')}>Forward</button>
          <button type="button" className="mail-action" disabled={!detail || deleting} onClick={deleteCurrent}>{deleting ? 'Deleting…' : 'Delete'}</button>
          <button type="button" className="mail-action" disabled={!detail} onClick={saveSender}>Save contact</button>
          <button type="button" className="mail-action" disabled={!detail} onClick={() => soon('Share')}>Share</button>
        </div>
        {note && <div className="mail-note" onClick={() => setNote('')}>{note}</div>}
        {/* New message composes INLINE in this pane too (same surface as reply/forward — no popup). */}
        {compose === 'compose' ? (
          <MailCompose mode="compose" accounts={accounts} inline {...(detail?.connId ? { defaultConnId: detail.connId } : {})} onClose={() => setCompose(null)} onSent={onSent} />
        ) : !selId ? <div className="dash-empty" style={{ margin: 'auto' }}>Select a message to read it, or hit New to compose.</div>
          : detailLoading ? <div className="dash-empty" style={{ margin: 'auto' }}>Opening…</div>
          : detailErr ? <div className="dash-empty" style={{ margin: 'auto', color: '#B42318' }}>{detailErr}</div>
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
                      <span key={a.id} className="mail-att" title={`${a.name} (${fmtSize(a.size)})`}>
                        <button type="button" className="mail-att-open" onClick={() => openAttachment(a)}><Icon name="paperclip" size={13} /> <span>{a.name}</span> <span className="mail-att-size">{fmtSize(a.size)}</span></button>
                        <button type="button" className="mail-att-dl" onClick={() => downloadAttachment(a)} title="Download" aria-label="Download">⬇</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {/* Reply / reply-all / forward edit INLINE here (Outlook-style); the message stays above. */}
              {inlineCompose ? (
                <MailCompose mode={inlineCompose} original={detail} accounts={accounts} inline {...(detail.connId ? { defaultConnId: detail.connId } : {})} onClose={() => setCompose(null)} onSent={onSent} />
              ) : (
                <iframe title="message body" sandbox="" className="mail-body" srcDoc={detail.bodyHtml || `<!doctype html><meta charset="utf-8"><body style="font-family:system-ui,-apple-system,sans-serif;font-size:14px;color:#1F2A3D;white-space:pre-wrap;word-break:break-word;padding:6px">${escapeHtml(detail.bodyText)}</body>`} />
              )}
            </>
          ) : null}
      </div>
    </div>
  );
}

function escapeHtml(s: string): string { return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)); }
