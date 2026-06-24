'use client';

// Outlook-style composer used for compose / reply / reply-all / forward. The body is a
// contentEditable rich-text surface with a small formatting toolbar (bold/italic/underline/lists/
// link) — the server quotes the original and computes recipients for reply/forward, so for those
// modes the client only sends the user's HTML (+ the To field for forward/compose).

import { useRef, useState } from 'react';
import { api, ApiError, type MailDetail } from '@/lib/api';
import { senderName } from '@/lib/mail-insights';

export type ComposeMode = 'compose' | 'reply' | 'reply_all' | 'forward';
interface Acct { id: string; account: string | null; provider: string }

const exec = (cmd: string, val?: string) => document.execCommand(cmd, false, val);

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
  const isReply = mode === 'reply' || mode === 'reply_all';
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [showCc, setShowCc] = useState(false);
  const [subject, setSubject] = useState(mode === 'compose' ? '' : (original?.subject ?? ''));
  const [connId, setConnId] = useState(defaultConnId ?? accounts[0]?.id ?? '');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');

  const title = mode === 'compose' ? 'New message' : mode === 'forward' ? 'Forward' : mode === 'reply_all' ? 'Reply all' : 'Reply';
  const acctLabel = (a: Acct) => a.account || (a.provider === 'google' ? 'Gmail' : a.provider === 'microsoft' ? 'Outlook' : a.provider);

  const submit = async () => {
    setErr(''); setSending(true);
    const html = body.current?.innerHTML ?? '';
    try {
      if (mode === 'compose') {
        if (!to.trim()) { setErr('Add at least one recipient.'); setSending(false); return; }
        await api.connect.send({ connId, to: to.trim(), cc: cc.trim() || undefined, subject: subject.trim(), html });
      } else if (mode === 'forward') {
        if (!to.trim()) { setErr('Add who to forward to.'); setSending(false); return; }
        await api.connect.reply({ connId: original?.connId, account: original?.account ?? null, id: original!.id, mode: 'forward', html, to: to.trim() });
      } else {
        await api.connect.reply({ connId: original?.connId, account: original?.account ?? null, id: original!.id, mode, html });
      }
      onSent(mode === 'compose' ? 'Message sent.' : mode === 'forward' ? 'Forwarded.' : 'Reply sent.');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Could not send.');
      setSending(false);
    }
  };

  const card = (
      <div className={`mc-card ${inline ? 'mc-inline' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="mc-head"><b>{title}</b><button type="button" className="mc-x" onClick={onClose} aria-label="Close">✕</button></div>

        <div className="mc-fields">
          <label className="mc-row"><span>From</span>
            <select data-util value={connId} onChange={(e) => setConnId(e.target.value)} disabled={isReply || mode === 'forward'}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{acctLabel(a)}</option>)}
            </select>
          </label>
          {isReply ? (
            <div className="mc-row"><span>To</span><div className="mc-to-fixed">{original ? senderName(original.from) : ''}{mode === 'reply_all' ? ' + all recipients' : ''}</div></div>
          ) : (
            <label className="mc-row"><span>To</span><input data-util type="text" value={to} onChange={(e) => setTo(e.target.value)} placeholder="name@example.com, …" />
              {mode === 'compose' && !showCc && <button type="button" className="mc-cc" onClick={() => setShowCc(true)}>Cc</button>}
            </label>
          )}
          {mode === 'compose' && showCc && <label className="mc-row"><span>Cc</span><input data-util type="text" value={cc} onChange={(e) => setCc(e.target.value)} placeholder="name@example.com, …" /></label>}
          <label className="mc-row"><span>Subject</span><input data-util type="text" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={isReply || mode === 'forward'} placeholder="Subject" /></label>
        </div>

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

        {err && <div className="mc-err">{err}</div>}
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
