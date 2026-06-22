'use client';

// The records filed under a selected Information-Library type, shown INLINE (not a modal):
// current versions with their fields + attachments, plus version history. Actions per the
// brief: ADD a new item, RENEW (supersede with a new version — old one moves to History),
// and DELETE (when the information was entered wrongly — releases any national-ID lock).
// Reads GET /records?...&history=1; modern, mobile-friendly card layout.

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, recordFileUrl, ApiError, type RecordItem } from '@/lib/api';
import { AddRecordModal } from './AddRecordModal';
import { ConfirmDelete } from './ConfirmDelete';

export function RecordTypePanel({ category, type, label, onChanged }: {
  category: string; type: string; label: string; onChanged?: () => void;
}) {
  const [items, setItems] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState<{ supersedesId?: string } | null>(null);
  const [confirming, setConfirming] = useState<RecordItem | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    if (!apiEnabled()) { setLoading(false); return; }
    setLoading(true);
    api.records.list(category, type, true).then(setItems).catch(() => undefined).finally(() => setLoading(false));
  }, [category, type]);
  useEffect(() => { load(); }, [load]);

  const current = items.filter((i) => (i.status ?? 'current') === 'current');
  const historic = items.filter((i) => i.status === 'historic');
  const afterSave = () => { setAdding(null); load(); onChanged?.(); };

  const doDelete = async (it: RecordItem) => {
    if (!apiEnabled()) return;
    setMsg('');
    try { await api.records.remove(it.id); setConfirming(null); load(); onChanged?.(); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not delete.'); }
  };

  return (
    <div>
      <div className="lib2-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="lib2-eyebrow">{category.replace(/_/g, ' ')}</div>
          <h2>{label}</h2>
        </div>
        <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={() => setAdding({})}>
          <Icon name="add" size={15} color="#fff" /> Add {label}
        </button>
      </div>

      {!apiEnabled() ? (
        <div className="lib2-empty">Sign in with the live app to view and file documents here.</div>
      ) : loading ? (
        <div className="lib2-empty">Loading…</div>
      ) : current.length === 0 ? (
        <div className="lib2-empty">
          <p style={{ margin: '0 0 14px', fontSize: 14 }}>Nothing filed under <b>{label}</b> yet.</p>
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={() => setAdding({})}>
            <Icon name="add" size={15} color="#fff" /> Add your first {label}
          </button>
        </div>
      ) : (
        current.map((it) => (
          <RecordCard key={it.id} item={it}
            onRenew={() => setAdding({ supersedesId: it.id })} onDelete={() => setConfirming(it)} />
        ))
      )}

      {historic.length > 0 && (
        <>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--fam-ink-3)', textTransform: 'uppercase', letterSpacing: '.05em', margin: '16px 0 8px' }}>History ({historic.length})</div>
          {historic.map((it) => <RecordCard key={it.id} item={it} historic />)}
        </>
      )}
      {msg && <p style={{ fontSize: 12.5, color: '#B42318', fontWeight: 600 }}>{msg}</p>}

      {adding && (
        <AddRecordModal category={category} type={type} label={label} supersedesId={adding.supersedesId}
          onClose={() => setAdding(null)} onSaved={afterSave} />
      )}
      {confirming && (
        <ConfirmDelete title={confirming.title} detail="Use this only when the information was entered wrongly. Any national-ID lock it held is released."
          onCancel={() => setConfirming(null)} onConfirm={() => doDelete(confirming)} />
      )}
    </div>
  );
}

function RecordCard({ item, historic, busy, onRenew, onDelete }: {
  item: RecordItem; historic?: boolean; busy?: boolean; onRenew?: () => void; onDelete?: () => void;
}) {
  const entries = Object.entries(item.data ?? {}).filter(([k, v]) => k !== 'notes' && v != null && String(v) !== '').slice(0, 8);
  return (
    <div className={`lib2-rec${historic ? ' is-historic' : ''}`}>
      <div className="lib2-rec-top">
        <b>{item.title}</b>
        <span className={`lib2-badge ${historic ? 'old' : 'cur'}`}>{historic ? `v${item.version ?? 1} · old` : `v${item.version ?? 1} · current`}</span>
        {onRenew && <button type="button" className="anv-btn" onClick={onRenew}><Icon name="refresh" size={13} /> Renew</button>}
        {onDelete && <button type="button" className="anv-btn" disabled={busy} onClick={onDelete} title="Delete (wrong information)"><Icon name="delete" size={13} color="#B11F1F" /></button>}
      </div>
      {entries.length > 0 && (
        <div className="lib2-fields">
          {entries.map(([k, v]) => (
            <div key={k} style={{ fontSize: 12 }}>
              <span className="k">{k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}: </span>
              <span className="v">{String(v)}</span>
            </div>
          ))}
        </div>
      )}
      {item.files && item.files.length > 0 && (
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          {item.files.map((f) => (
            <a key={f.id} href={recordFileUrl(f.id)} target="_blank" rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#3538CD', textDecoration: 'none', background: '#F4F7FF', borderRadius: 8, padding: '5px 9px' }}>
              <Icon name="image" size={13} color="#3538CD" /> {f.name}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
