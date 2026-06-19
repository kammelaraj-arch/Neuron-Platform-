'use client';

// A library type's filed items — current records with their attachments, plus the version
// HISTORY (superseded records kept for the record). "Add" files a new item; "Renew" on a
// current item supersedes it with a new version (the old one moves to History). Reads from
// the backend (GET /records?...&history=1); attachments open via the authed file URL.

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, recordFileUrl, type RecordItem } from '@/lib/api';
import { AddRecordModal } from './AddRecordModal';

export function RecordTypeModal({ category, type, label, onClose, onChanged }: {
  category: string; type: string; label: string;
  onClose: () => void; onChanged: () => void;
}) {
  const [items, setItems] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState<{ supersedesId?: string } | null>(null);

  const load = useCallback(() => {
    if (!apiEnabled()) { setLoading(false); return; }
    setLoading(true);
    api.records.list(category, type, true).then((r) => setItems(r)).catch(() => undefined).finally(() => setLoading(false));
  }, [category, type]);

  useEffect(() => { load(); }, [load]);

  const current = items.filter((i) => (i.status ?? 'current') === 'current');
  const historic = items.filter((i) => i.status === 'historic');

  const afterSave = () => { setAdding(null); load(); onChanged(); };

  return (
    <div className="anv-modal-backdrop" onClick={onClose}>
      <div className="anv-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 600 }}>
        <div className="anv-modal-head">
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--fam-accent)', textTransform: 'uppercase', letterSpacing: '.05em' }}>{category.replace(/_/g, ' ')}</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 760, color: '#101828' }}>{label}</h3>
          </div>
          <button type="button" className="anv-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={16} /></button>
        </div>

        <div className="anv-modal-body">
          {!apiEnabled() ? (
            <p style={{ fontSize: 13, color: '#667085' }}>Sign in with the live app to view and file documents here.</p>
          ) : loading ? (
            <p style={{ fontSize: 13, color: '#8A94A6' }}>Loading…</p>
          ) : current.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '18px 8px', color: '#667085' }}>
              <p style={{ margin: 0, fontSize: 13.5 }}>Nothing filed under {label} yet.</p>
            </div>
          ) : (
            current.map((it) => <RecordRow key={it.id} item={it} onRenew={() => setAdding({ supersedesId: it.id })} />)
          )}

          {historic.length > 0 && (
            <div style={{ marginTop: 6 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#8A94A6', textTransform: 'uppercase', letterSpacing: '.05em', margin: '4px 0 8px' }}>History ({historic.length})</div>
              {historic.map((it) => <RecordRow key={it.id} item={it} historic />)}
            </div>
          )}
        </div>

        <div className="anv-modal-foot">
          <button type="button" className="anv-btn" onClick={onClose}>Close</button>
          <button type="button" className="anv-btn anv-btn-primary" onClick={() => setAdding({})} style={{ border: 'none' }}>
            <Icon name="add" size={15} color="#fff" /> Add {label}
          </button>
        </div>
      </div>

      {adding && (
        <AddRecordModal category={category} type={type} label={label} supersedesId={adding.supersedesId} onClose={() => setAdding(null)} onSaved={afterSave} />
      )}
    </div>
  );
}

function RecordRow({ item, historic, onRenew }: { item: RecordItem; historic?: boolean; onRenew?: () => void }) {
  const entries = Object.entries(item.data ?? {}).filter(([k]) => k !== 'notes').slice(0, 6);
  return (
    <div style={{ border: '1px solid var(--fam-line)', borderRadius: 13, padding: '12px 14px', marginBottom: 8, background: historic ? '#FAFBFD' : '#fff', opacity: historic ? 0.85 : 1 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <b style={{ fontSize: 14, color: '#101828', flex: 1 }}>{item.title}</b>
        <span style={{ fontSize: 11, fontWeight: 700, color: historic ? '#8A94A6' : '#067647', background: historic ? '#F1F3F6' : '#ECFDF3', borderRadius: 999, padding: '2px 9px' }}>{historic ? `v${item.version ?? 1} · old` : `v${item.version ?? 1} · current`}</span>
        {onRenew && <button type="button" className="anv-btn" onClick={onRenew}>Renew →</button>}
      </div>
      {entries.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: '4px 14px', marginTop: 8 }}>
          {entries.map(([k, v]) => (
            <div key={k} style={{ fontSize: 12 }}><span style={{ color: '#98A2B3' }}>{k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}: </span><b style={{ color: '#344054' }}>{String(v)}</b></div>
          ))}
        </div>
      )}
      {item.files && item.files.length > 0 && (
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {item.files.map((f) => (
            <a key={f.id} href={recordFileUrl(f.id)} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#3538CD', textDecoration: 'none', background: '#F4F7FF', borderRadius: 8, padding: '5px 9px' }}>
              <Icon name="image" size={13} color="#3538CD" /> {f.name}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
