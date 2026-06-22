'use client';

// Floating basket button + share drawer. Lists the fields the user has added, then shares the
// selection with a person/org through the channel they choose: this app (internal share — M2),
// any installed app (Web Share API → WhatsApp, etc.), email, text/SMS, or copy. The shared
// content is the selected "Label: value" lines the user explicitly basketed.

import { useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { useShareBasket } from '@/context/share-basket';
import { recordFileUrl } from '@/lib/api';

export function ShareBasketBar() {
  const { items, remove, clear } = useShareBasket();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');

  if (items.length === 0 && !open) {
    return null;
  }

  // Text body = the field/data items (documents are attached as files, not text).
  const body = () => {
    const lines = items.filter((i) => i.kind !== 'document').map((i) => `${i.label}: ${i.value}`).join('\n');
    return `${lines}${lines ? '\n\n' : ''}— shared from Anvaya`;
  };
  // Fetch the basketed document files (authenticated) as File objects for Web Share.
  const gatherFiles = async (): Promise<File[]> => {
    const out: File[] = [];
    for (const it of items) {
      for (const f of it.files ?? []) {
        try {
          const r = await fetch(recordFileUrl(f.id), { credentials: 'include' });
          if (r.ok) { const b = await r.blob(); out.push(new File([b], f.name || 'document', { type: f.mime || b.type })); }
        } catch { /* skip a file that won't load */ }
      }
    }
    return out;
  };
  const webShare = async () => {
    setMsg('');
    try {
      const files = await gatherFiles();
      const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void>; canShare?: (d: ShareData) => boolean };
      const withFiles: ShareData = { title: 'Information from Anvaya', text: body(), files };
      if (nav.share && files.length && nav.canShare?.(withFiles)) { await nav.share(withFiles); return; }
      if (nav.share) { await nav.share({ title: 'Information from Anvaya', text: body() }); if (files.length) setMsg('Shared the details. This channel can’t attach files — use “Apps…” on a device that supports file sharing, or View scan to send the document.'); return; }
      await navigator.clipboard?.writeText(body());
    } catch { /* cancelled */ }
  };
  const enc = encodeURIComponent(body());
  const hasDocs = items.some((i) => i.kind === 'document');
  const whatsapp = () => window.open(`https://wa.me/?text=${enc}`, '_blank', 'noopener,noreferrer');
  const email = () => { window.location.href = `mailto:?subject=${encodeURIComponent('Information from Anvaya')}&body=${enc}`; };
  const sms = () => { window.location.href = `sms:?&body=${enc}`; };
  const copy = async () => { try { await navigator.clipboard?.writeText(body()); } catch { /* noop */ } };

  return (
    <>
      {/* Floating basket button */}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label="Share basket"
        style={{ position: 'fixed', right: 18, bottom: 18, zIndex: 50, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '11px 16px', borderRadius: 999, border: 'none', cursor: 'pointer', background: '#4F46E5', color: '#fff', boxShadow: '0 6px 20px rgba(79,70,229,.4)', fontSize: 14, fontWeight: 600 }}>
        <Icon name="cart" size={18} color="#fff" /> Share basket{items.length ? ` · ${items.length}` : ''}
      </button>

      {open && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'flex', justifyContent: 'flex-end' }}>
          <div onClick={() => setOpen(false)} style={{ position: 'absolute', inset: 0, background: 'rgba(16,24,40,.35)' }} />
          <aside style={{ position: 'relative', width: 'min(420px, 92vw)', height: '100%', background: '#fff', boxShadow: '-8px 0 30px rgba(0,0,0,.18)', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 18px', borderBottom: '1px solid #EAECF0' }}>
              <Icon name="cart" size={18} color="#4F46E5" />
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, flex: 1 }}>Share basket</h3>
              <button type="button" className="anv-btn" onClick={() => setOpen(false)} aria-label="Close"><Icon name="close" size={14} /></button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
              {items.length === 0 ? (
                <p style={{ fontSize: 13, color: '#667085' }}>Your basket is empty. On any field that has a value, tap the basket icon to add it here — then share the selection with a person or organisation.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {items.map((i) => (
                    <div key={i.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 12px', border: '1px solid #EAECF0', borderRadius: 10 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, color: '#667085' }}>{i.label}{i.kind === 'document' ? ' · document' : ''}</div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: '#101828', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {i.kind === 'document' ? `📎 ${(i.files?.length ?? 0)} file${(i.files?.length ?? 0) === 1 ? '' : 's'}` : i.value.startsWith('data:') ? '(image)' : i.value}
                        </div>
                      </div>
                      <button type="button" className="anv-btn" onClick={() => remove(i.id)} aria-label="Remove"><Icon name="close" size={13} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div style={{ borderTop: '1px solid #EAECF0', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#667085', textTransform: 'uppercase', letterSpacing: '.04em' }}>Share with…</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button type="button" className="anv-btn" onClick={() => void webShare()}><Icon name="share" size={15} /> Apps…</button>
                  <button type="button" className="anv-btn" onClick={whatsapp}><Icon name="mail" size={15} /> WhatsApp</button>
                  <button type="button" className="anv-btn" onClick={email}><Icon name="mail" size={15} /> Email</button>
                  <button type="button" className="anv-btn" onClick={sms}><Icon name="phone" size={15} /> Text / SMS</button>
                  <button type="button" className="anv-btn" onClick={() => void copy()}><Icon name="fact_check" size={15} /> Copy</button>
                  <button type="button" className="anv-btn" onClick={clear}><Icon name="delete" size={15} /> Clear</button>
                </div>
                {msg && <p style={{ fontSize: 11.5, color: '#9A6700', margin: 0 }}>{msg}</p>}
                {hasDocs && <p style={{ fontSize: 11, color: '#667085', margin: 0 }}>Documents attach via <strong>Apps…</strong> (Web Share). Email/WhatsApp/SMS send the details text only.</p>}
                <p style={{ fontSize: 11, color: '#98A2B3', margin: 0 }}>Sharing inside Anvaya with a person or circle (with consent &amp; expiry) arrives with secure sharing.</p>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
