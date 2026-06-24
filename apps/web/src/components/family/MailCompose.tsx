'use client';

// Outlook-style composer for compose / reply / reply-all / forward. Body is a contentEditable
// rich-text surface with a formatting toolbar. To/Cc/Bcc are fully editable chip fields with
// autocomplete from saved Contacts (a chip is GREEN when it's a known saved contact). The server
// quotes the original and carries forward attachments; we send the explicit recipients the user set.

import { useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, type MailDetail, type MailAttachment } from '@/lib/api';
import { senderName } from '@/lib/mail-insights';

export type ComposeMode = 'compose' | 'reply' | 'reply_all' | 'forward';
interface Acct { id: string; account: string | null; provider: string }
interface Suggestion { name: string; email: string }

const exec = (cmd: string, val?: string) => document.execCommand(cmd, false, val);
const emailOf = (s: string): string => { const m = s.match(/<([^>]+)>/); return (m ? m[1]! : s).trim().toLowerCase(); };
const splitAddrs = (s: string): string[] => s.split(/[,;]/).map((x) => x.trim()).filter(Boolean);

// A chip-based recipient field with saved-contact autocomplete. Chips for known contacts are green.
function RecipientField({ label, value, onChange, suggestions, known, onRemoveField }: {
  label: string; value: string[]; onChange: (v: string[]) => void; suggestions: Suggestion[]; known: Set<string>; onRemoveField?: () => void;
}) {
  const [text, setText] = useState('');
  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    if (!q) return [];
    const have = new Set(value.map(emailOf));
    return suggestions.filter((s) => !have.has(s.email) && (s.name.toLowerCase().includes(q) || s.email.includes(q))).slice(0, 6);
  }, [text, suggestions, value]);

  const commit = (raw: string) => { const v = raw.trim().replace(/[,;]$/, '').trim(); if (v) onChange([...value, v]); setText(''); };
  const add = (s: Suggestion) => { onChange([...value, s.name ? `${s.name} <${s.email}>` : s.email]); setText(''); };

  return (
    <div className="mc-row mc-recip">
      <span>{label}</span>
      <div className="mc-chips">
        {value.map((r, i) => (
          <span key={`${r}-${i}`} className={`mc-chip ${known.has(emailOf(r)) ? 'saved' : ''}`} title={known.has(emailOf(r)) ? 'Saved contact' : emailOf(r)}>
            {senderName(r) || r}<button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove">×</button>
          </span>
        ))}
        <div className="mc-recip-input">
          <input data-util type="text" value={text} placeholder={value.length ? '' : 'name@example.com or a contact…'}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ',' || e.key === ';') && text.trim()) { e.preventDefault(); commit(text); } else if (e.key === 'Backspace' && !text && value.length) { onChange(value.slice(0, -1)); } }}
            onBlur={() => { if (text.trim()) commit(text); }} />
          {matches.length > 0 && (
            <div className="mc-suggest">
              {matches.map((s) => (
                <button type="button" key={s.email} onMouseDown={(e) => { e.preventDefault(); add(s); }}>
                  <b>{s.name || s.email}</b>{s.name ? <span>{s.email}</span> : null}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {onRemoveField && <button type="button" className="mc-cc" onClick={onRemoveField}>✕</button>}
    </div>
  );
}

export function MailCompose({ mode, original, accounts, defaultConnId, inline, onClose, onSent }: {
  mode: ComposeMode;
  original?: MailDetail | null;
  accounts: Acct[];
  defaultConnId?: string;
  /** Render inside the reading pane (Outlook-style) instead of a modal popup. */
  inline?: boolean;
  onClose: () => void;
  onSent: (msg: string) => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const self = (original?.account ?? '').toLowerCase();

  // Prefill recipients like Outlook: reply→sender; reply-all→sender + everyone else (minus you);
  // forward/compose→empty (you choose).
  const initTo = mode === 'reply' || mode === 'reply_all' ? (original?.from ? [original.from] : []) : [];
  const initCc = mode === 'reply_all'
    ? [...splitAddrs(original?.to ?? ''), ...splitAddrs(original?.cc ?? '')].filter((a) => emailOf(a) !== self && emailOf(a) !== emailOf(original?.from ?? ''))
    : [];

  const [to, setTo] = useState<string[]>(initTo);
  const [cc, setCc] = useState<string[]>(initCc);
  const [bcc, setBcc] = useState<string[]>([]);
  const [showCc, setShowCc] = useState(initCc.length > 0);
  const [showBcc, setShowBcc] = useState(false);
  const [subject, setSubject] = useState(mode === 'compose' ? '' : (original?.subject ?? ''));
  const [connId, setConnId] = useState(defaultConnId ?? accounts[0]?.id ?? '');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const [contacts, setContacts] = useState<Suggestion[]>([]);
  const [showOrig, setShowOrig] = useState(false);

  useEffect(() => {
    let live = true;
    api.contacts.list().then((r) => {
      if (!live) return;
      const flat: Suggestion[] = [];
      for (const c of r.contacts) for (const e of c.emails) flat.push({ name: c.name || '', email: e.toLowerCase() });
      setContacts(flat);
    }).catch(() => { /* contacts optional */ });
    return () => { live = false; };
  }, []);
  const known = useMemo(() => new Set(contacts.map((c) => c.email)), [contacts]);

  const isReply = mode === 'reply' || mode === 'reply_all';
  const fwdAtts = mode === 'forward' ? (original?.attachments ?? []) : [];
  const title = mode === 'compose' ? 'New message' : mode === 'forward' ? 'Forward' : mode === 'reply_all' ? 'Reply all' : 'Reply';
  const acctLabel = (a: Acct) => a.account || (a.provider === 'google' ? 'Gmail' : a.provider === 'microsoft' ? 'Outlook' : a.provider);
  const join = (xs: string[]) => xs.join(', ');

  const submit = async () => {
    setErr(''); setSending(true);
    const html = body.current?.innerHTML ?? '';
    try {
      if (!to.length) { setErr(mode === 'forward' ? 'Add who to forward to.' : 'Add at least one recipient.'); setSending(false); return; }
      if (mode === 'compose') {
        await api.connect.send({ connId, to: join(to), cc: join(cc) || undefined, bcc: join(bcc) || undefined, subject: subject.trim(), html });
      } else {
        await api.connect.reply({ connId: original?.connId, account: original?.account ?? null, id: original!.id, mode, html, to: join(to), cc: join(cc), bcc: join(bcc) });
      }
      onSent(mode === 'compose' ? 'Message sent.' : mode === 'forward' ? 'Forwarded.' : 'Reply sent.');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Could not send.');
      setSending(false);
    }
  };

  // The provider whose token needs send permission (for the one-click reconnect on a 403).
  const provider = mode === 'compose' ? (accounts.find((a) => a.id === connId)?.provider ?? '') : (original?.provider ?? '');
  const needsReconnect = /reconnect|permission|\b403\b/i.test(err);
  const reconnect = async () => {
    if (!provider) return;
    try { const { url } = await api.connect.start(provider); window.location.href = url; }
    catch { setErr('Could not start reconnect — open Settings → Email config to reconnect.'); }
  };

  const card = (
    <div className={`mc-card ${inline ? 'mc-inline' : ''}`} onClick={(e) => e.stopPropagation()}>
      <div className="mc-head"><b>{title}</b><button type="button" className="mc-x" onClick={onClose} aria-label="Close">✕</button></div>

      <div className="mc-fields">
        <label className="mc-row"><span>From</span>
          <select data-util value={connId} onChange={(e) => setConnId(e.target.value)} disabled={isReply || mode === 'forward'}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{acctLabel(a)}</option>)}
          </select>
          <span className="mc-addcc">
            {!showCc && <button type="button" className="mc-cc" onClick={() => setShowCc(true)}>Cc</button>}
            {!showBcc && <button type="button" className="mc-cc" onClick={() => setShowBcc(true)}>Bcc</button>}
          </span>
        </label>
        <RecipientField label="To" value={to} onChange={setTo} suggestions={contacts} known={known} />
        {showCc && <RecipientField label="Cc" value={cc} onChange={setCc} suggestions={contacts} known={known} onRemoveField={() => { setCc([]); setShowCc(false); }} />}
        {showBcc && <RecipientField label="Bcc" value={bcc} onChange={setBcc} suggestions={contacts} known={known} onRemoveField={() => { setBcc([]); setShowBcc(false); }} />}
        <label className="mc-row"><span>Subject</span><input data-util type="text" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={isReply} placeholder="Subject" /></label>
      </div>

      {fwdAtts.length > 0 && (
        <div className="mc-fwd-atts">
          <span className="mc-fwd-label">Attachments (forwarded):</span>
          {fwdAtts.map((a: MailAttachment) => <span key={a.id} className="mc-att-chip">📎 {a.name}</span>)}
        </div>
      )}

      <div className="mc-tools">
        <select data-util title="Font size" defaultValue="3" onChange={(e) => { exec('fontSize', e.target.value); }} aria-label="Font size">
          <option value="1">Small</option><option value="3">Normal</option><option value="5">Large</option><option value="6">X-Large</option>
        </select>
        <span className="mc-sep" />
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('bold'); }} title="Bold" style={{ fontWeight: 800 }}>B</button>
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('italic'); }} title="Italic" style={{ fontStyle: 'italic' }}>I</button>
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('underline'); }} title="Underline" style={{ textDecoration: 'underline' }}>U</button>
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('strikeThrough'); }} title="Strikethrough" style={{ textDecoration: 'line-through' }}>S</button>
        <label className="mc-color" title="Text colour">A<input data-util type="color" defaultValue="#1f2a3d" onChange={(e) => exec('foreColor', e.target.value)} /></label>
        <label className="mc-color mc-hl" title="Highlight">▌<input data-util type="color" defaultValue="#fff2a8" onChange={(e) => exec('hiliteColor', e.target.value)} /></label>
        <span className="mc-sep" />
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('insertUnorderedList'); }} title="Bulleted list">•≡</button>
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('insertOrderedList'); }} title="Numbered list">1≡</button>
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('outdent'); }} title="Decrease indent">⇤</button>
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('indent'); }} title="Increase indent">⇥</button>
        <span className="mc-sep" />
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('justifyLeft'); }} title="Align left">⯇</button>
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('justifyCenter'); }} title="Align centre">≡</button>
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('justifyRight'); }} title="Align right">⯈</button>
        <span className="mc-sep" />
        <button type="button" onMouseDown={(e) => { e.preventDefault(); const u = prompt('Link URL'); if (u) exec('createLink', u); }} title="Insert link">🔗</button>
        <button type="button" onMouseDown={(e) => { e.preventDefault(); exec('removeFormat'); }} title="Clear formatting">⦰</button>
      </div>

      <div ref={body} className="mc-body" contentEditable suppressContentEditableWarning data-util role="textbox" aria-label="Message body" aria-multiline="true" />

      {original && mode !== 'compose' && (
        <div className="mc-orig">
          <button type="button" className="mc-orig-toggle" onClick={() => setShowOrig((o) => !o)}>{showOrig ? '▾ Hide previous message' : '▸ Show previous message'}</button>
          {showOrig && (
            <iframe title="previous message" sandbox="" className="mc-orig-body"
              srcDoc={original.bodyHtml || `<!doctype html><meta charset="utf-8"><body style="font-family:system-ui,-apple-system,sans-serif;font-size:13px;color:#475467;white-space:pre-wrap;word-break:break-word;padding:8px">${(original.bodyText || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))}</body>`} />
          )}
        </div>
      )}

      {err && <div className="mc-err">{err}{needsReconnect && provider && <button type="button" className="mc-reconnect" onClick={reconnect}>Reconnect now →</button>}</div>}
      <div className="mc-foot">
        <button type="button" className="mc-send" disabled={sending} onClick={submit}>{sending ? 'Sending…' : 'Send'}</button>
        <button type="button" className="mc-cancel" onClick={onClose} disabled={sending}>Discard</button>
        <span className="mc-hint">{isReply || mode === 'forward' ? 'The original message is quoted automatically.' : ''}</span>
      </div>
    </div>
  );
  // Inline (reply/forward) renders straight into the reading pane; modal (New message) overlays.
  return inline ? card : <div className="mc-backdrop" onClick={onClose}>{card}</div>;
}
