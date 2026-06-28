'use client';

// The records filed under a selected Information-Library type, shown INLINE (not a modal):
// current versions with their fields + attachments, plus version history. Actions per the
// brief: ADD a new item, RENEW (supersede with a new version — old one moves to History),
// and DELETE (when the information was entered wrongly — releases any national-ID lock).
// Reads GET /records?...&history=1; modern, mobile-friendly card layout.

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { RegionCode } from '@anvaya/contracts';
import { api, apiEnabled, ApiError, type RecordItem, type TemplateLayout } from '@/lib/api';
import { entityIdForType } from '@/lib/info-catalog';
import { useOnboarding } from '@/context/onboarding';
import { GuidancePanel } from './GuidancePanel';
import { AddRecordModal } from './AddRecordModal';
import { ConfirmDelete } from './ConfirmDelete';
import { RecordDetail } from './RecordDetail';
import { RecordQuickCard } from './RecordQuickCard';

export function RecordTypePanel({ category, type, label, onChanged, personId, personLabel, country, canEdit = true }: {
  category: string; type: string; label: string; onChanged?: () => void;
  // Member-scoped: when set, this panel shows and files documents AGAINST one family member.
  personId?: string; personLabel?: string; country?: RegionCode;
  // Server-authoritative CRUD gate for this type (false ⇒ view-only: no add/renew/delete).
  canEdit?: boolean;
}) {
  const { region } = useOnboarding();
  const [items, setItems] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState<{ supersedesId?: string; data?: Record<string, unknown>; title?: string } | null>(null);
  const [confirming, setConfirming] = useState<RecordItem | null>(null);
  const [viewing, setViewing] = useState<RecordItem | null>(null);
  const [unlocking, setUnlocking] = useState<RecordItem | null>(null);
  const [template, setTemplate] = useState<TemplateLayout | null>(null);
  const [msg, setMsg] = useState('');

  // Digital Locker: a person-private record requires the Security PIN to open (second factor).
  const openRecord = (it: RecordItem) => { if (it.ownerScope === 'person') setUnlocking(it); else setViewing(it); };

  const load = useCallback(() => {
    if (!apiEnabled()) { setLoading(false); return; }
    setLoading(true);
    api.records.list(category, type, true)
      // Member-scoped panels show only that member's documents; when a COUNTRY profile is in view,
      // further scope to that country's records (a person's India profile vs UK profile). The
      // shared (family) panel shows everything for the type.
      .then((rows) => setItems(personId ? rows.filter((r) => r.personId === personId && (!country || r.country === country)) : rows))
      .catch(() => undefined).finally(() => setLoading(false));
  }, [category, type, personId, country]);
  useEffect(() => { load(); }, [load]);
  // The admin-built quick-card layout for this type (if any) drives how records display.
  useEffect(() => {
    if (!apiEnabled()) return;
    void api.templates.quickCard(entityIdForType(type), region).then((r) => setTemplate(r.template?.layout ?? null)).catch(() => setTemplate(null));
  }, [type, region]);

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
        {canEdit && (
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={() => setAdding({})}>
            <Icon name="add" size={15} color="#fff" /> Add {label}
          </button>
        )}
      </div>

      <GuidancePanel type={type} country={(country ?? region) as RegionCode} label={label} />

      {!apiEnabled() ? (
        <div className="lib2-empty">Sign in with the live app to view and file documents here.</div>
      ) : loading ? (
        <div className="lib2-empty">Loading…</div>
      ) : current.length === 0 ? (
        <div className="lib2-empty">
          <p style={{ margin: '0 0 14px', fontSize: 14 }}>Nothing filed under <b>{label}</b> yet.</p>
          {canEdit ? (
            <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={() => setAdding({})}>
              <Icon name="add" size={15} color="#fff" /> Add your first {label}
            </button>
          ) : (
            <p style={{ margin: 0, fontSize: 12.5, color: '#8A94A6' }}>You have view-only access to this person’s {label.toLowerCase()}.</p>
          )}
        </div>
      ) : (
        current.map((it) => (
          <RecordCard key={it.id} item={it} region={region} label={label} template={template}
            onView={() => openRecord(it)}
            {...(canEdit ? { onRenew: () => setAdding({ supersedesId: it.id, data: it.data, title: it.title }), onDelete: () => setConfirming(it) } : {})} />
        ))
      )}

      {historic.length > 0 && (
        <>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--fam-ink-3)', textTransform: 'uppercase', letterSpacing: '.05em', margin: '16px 0 8px' }}>History ({historic.length})</div>
          {historic.map((it) => <RecordCard key={it.id} item={it} region={region} label={label} template={template} historic onView={() => openRecord(it)} />)}
        </>
      )}
      {msg && <p style={{ fontSize: 12.5, color: '#B42318', fontWeight: 600 }}>{msg}</p>}

      {adding && (
        <AddRecordModal category={category} type={type} label={label} supersedesId={adding.supersedesId}
          {...(adding.data ? { initialData: adding.data } : {})} {...(adding.title ? { initialTitle: adding.title } : {})}
          {...(personId ? { personId } : {})} {...(personLabel ? { personLabel } : {})} {...(country ? { country } : {})}
          onClose={() => setAdding(null)} onSaved={afterSave} />
      )}
      {confirming && (
        <ConfirmDelete title={confirming.title} detail="Use this only when the information was entered wrongly. Any national-ID lock it held is released."
          requireOtp={confirming.ownerScope === 'person'}
          onCancel={() => setConfirming(null)} onConfirm={() => doDelete(confirming)} />
      )}
      {unlocking && (
        <ConfirmDelete title={`Open “${unlocking.title}”`} confirmLabel="Open" requireOtp
          detail="This item is in your Digital Locker — private to you. Enter your Security PIN (and authenticator code, if set up) to open it."
          onCancel={() => setUnlocking(null)} onConfirm={() => { const it = unlocking; setUnlocking(null); setViewing(it); }} />
      )}
      {viewing && (
        <RecordDetail item={viewing} label={label} template={template}
          onClose={() => setViewing(null)} onSaved={() => { load(); onChanged?.(); }}
          {...(canEdit && viewing.status !== 'historic' ? {
            onRenew: () => { setAdding({ supersedesId: viewing.id, data: viewing.data, title: viewing.title }); setViewing(null); },
            onDelete: () => { setConfirming(viewing); setViewing(null); },
          } : {})} />
      )}
    </div>
  );
}

function RecordCard({ item, region, label, template, historic, busy, onView, onRenew, onDelete }: {
  item: RecordItem; region: RegionCode; label: string; template?: TemplateLayout | null; historic?: boolean; busy?: boolean; onView?: () => void; onRenew?: () => void; onDelete?: () => void;
}) {
  return (
    <div className={`lib2-rec${historic ? ' is-historic' : ''}`} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="lib2-rec-top">
        <b>{item.title}</b>
        {item.ownerScope === 'person' && (
          <span title="Digital Locker — private to you (Security PIN to open)" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10.5, fontWeight: 700, color: '#6366F1', background: 'rgba(99,102,241,.12)', borderRadius: 999, padding: '2px 8px' }}>
            <Icon name="shield-lock" size={12} color="#6366F1" /> Locker
          </span>
        )}
        <span className={`lib2-badge ${historic ? 'old' : 'cur'}`}>{historic ? `v${item.version ?? 1} · old` : `v${item.version ?? 1} · current`}</span>
        {onView && <button type="button" className="anv-btn" onClick={onView}><Icon name="search" size={13} /> View</button>}
        {onRenew && <button type="button" className="anv-btn" onClick={onRenew}><Icon name="refresh" size={13} /> Renew</button>}
        {onDelete && <button type="button" className="anv-btn" disabled={busy} onClick={onDelete} title="Delete (wrong information)"><Icon name="delete" size={13} color="#B11F1F" /></button>}
      </div>
      {/* The full document-styled quick card, inline — all fields + the document photo/scan. */}
      <div style={{ cursor: onView ? 'pointer' : 'default' }} onClick={onView}>
        <RecordQuickCard item={item} region={(item.country as RegionCode) || region} label={label} template={template} compact />
      </div>
    </div>
  );
}
