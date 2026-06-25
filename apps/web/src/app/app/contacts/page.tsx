'use client';

// Contacts — assembled from the standard control library (no hand-rolled form elements):
// SegmentedControl (People/Companies/All) + DataGrid (search/sort/paging/row actions) for the
// lists, and the metadata-driven control-library inputs (via MetadataField) for the add form.
// Golden-record model: one de-duplicated Person/Company per real entity; personal by default,
// shareable to the family; companies verified live via federation. Duplicate review + merge inline.

import { useEffect, useMemo, useState } from 'react';
import { ThemeProvider, DataGrid, SegmentedControl, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import { MetadataField, createDefaultRegistry } from '@anvaya/metadata-renderer';
import { recordFieldContract } from '@/lib/record-contracts';
import { api, apiEnabled, ApiError, type Contact } from '@/lib/api';
import { Pill } from '@/components/cells';

type Tab = 'all' | 'person' | 'company';
const registry = createDefaultRegistry();
const AV = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6'];
const colorOf = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return AV[Math.abs(h) % AV.length]!; };
const initials = (n: string) => { const p = (n || '?').trim().split(/\s+/).filter(Boolean); return (p.length >= 2 ? p[0]![0]! + p[1]![0]! : (p[0]?.[0] ?? '?')).toUpperCase(); };

// One add-form field rendered through the control library (metadata-driven, always editable).
function FormField({ fieldKey, label, type, value, onChange }: { fieldKey: string; label: string; type: 'text' | 'email' | 'phone'; value: string; onChange: (v: string) => void }) {
  const contract = useMemo(() => recordFieldContract({ key: fieldKey, label, type }, 'UK', value), [fieldKey, label, type, value]);
  return <MetadataField contract={contract} registry={registry} circleId="contacts" mode="edit" value={value} onChange={(v) => onChange(v == null ? '' : String(v))} />;
}

export default function ContactsPage() {
  const [rows, setRows] = useState<Contact[] | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [adding, setAdding] = useState<'person' | 'company' | null>(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', domain: '', shared: false });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [dups, setDups] = useState<Array<{ name: string; people: Array<{ id: string; name: string; emails: string[]; phones: string[]; isMember: boolean }> }>>([]);
  const [showDups, setShowDups] = useState(false);

  const load = async () => { if (!apiEnabled()) { setRows([]); return; } try { const r = await api.contacts.list(); setRows(r.contacts); } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not load your contacts.'); setRows([]); } };
  const loadDups = async () => { if (!apiEnabled()) return; try { const r = await api.contacts.duplicates(); setDups(r.groups); } catch { /* optional */ } };
  useEffect(() => { void load(); void loadDups(); }, []);

  const reset = () => { setForm({ name: '', email: '', phone: '', domain: '', shared: false }); setAdding(null); };
  const addPerson = async () => {
    if (!form.name.trim() && !form.email.trim() && !form.phone.trim()) return;
    setBusy(true); setErr('');
    try { const r = await api.contacts.create({ name: form.name.trim(), emails: form.email.trim() ? [form.email.trim()] : [], phones: form.phone.trim() ? [form.phone.trim()] : [], shared: form.shared });
      setNote(r.deduped ? 'Already in your contacts — linked to the existing person.' : 'Person added.'); reset(); await load(); await loadDups();
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not save.'); } finally { setBusy(false); }
  };
  const addCompany = async () => {
    if (!form.name.trim() && !form.domain.trim()) return;
    setBusy(true); setErr('');
    try { const r = await api.contacts.createCompany({ name: form.name.trim(), domains: form.domain.trim() ? [form.domain.trim()] : [], shared: form.shared });
      setNote(r.deduped ? 'Already in your contacts.' : 'Company added.'); reset(); await load();
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not save.'); } finally { setBusy(false); }
  };
  const toggleShare = async (c: Contact) => { try { await api.contacts.update(c.id, { shared: !c.shared }); await load(); } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not update.'); } };
  const remove = async (c: Contact) => { try { await api.contacts.remove(c.id); await load(); await loadDups(); } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not delete.'); } };
  const mergeGroup = async (g: { people: Array<{ id: string; isMember: boolean }> }) => {
    const keep = g.people.find((x) => x.isMember) ?? g.people[0];
    if (!keep) return;
    setBusy(true); setErr('');
    try { for (const other of g.people) if (other.id !== keep.id) await api.contacts.merge(keep.id, other.id); setNote('Merged into one golden record.'); await load(); await loadDups(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not merge.'); } finally { setBusy(false); }
  };

  const counts = useMemo(() => ({ all: rows?.length ?? 0, person: (rows ?? []).filter((c) => c.kind === 'person').length, company: (rows ?? []).filter((c) => c.kind === 'company').length }), [rows]);
  const source: GridDataSource<Contact> = useMemo(() => ({
    columns: [
      { key: 'name', header: 'Name', value: (c: Contact) => c.name },
      { key: 'detail', header: 'Details', value: (c: Contact) => (c.kind === 'person' ? [...c.emails, ...c.phones].join(' ') : c.domains.join(' ')) },
      { key: 'visibility', header: 'Visibility', value: (c: Contact) => (c.shared ? 'Family' : 'Private') },
    ],
    rows: (rows ?? []).filter((c) => tab === 'all' || c.kind === tab),
  }), [rows, tab]);

  return (
    <ThemeProvider>
      <h1 className="fam-h1">Contacts</h1>
      <p className="fam-lead">People and companies your family deals with. Each is stored once — no duplicates — private to you until you share it with the family.</p>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '10px 0 14px' }}>
        <SegmentedControl ariaLabel="Filter contacts" value={tab} onChange={(v) => setTab(v as Tab)}
          options={[{ value: 'all', label: 'All', count: counts.all }, { value: 'person', label: 'People', count: counts.person }, { value: 'company', label: 'Companies', count: counts.company }]} />
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button type="button" className="anv-btn" onClick={() => { setAdding('person'); setForm({ name: '', email: '', phone: '', domain: '', shared: false }); }}><Icon name="add" size={14} /> Person</button>
          <button type="button" className="anv-btn anv-btn-primary" onClick={() => { setAdding('company'); setForm({ name: '', email: '', phone: '', domain: '', shared: false }); }}><Icon name="add" size={14} /> Company</button>
        </span>
      </div>

      {adding && (
        <div className="anv-card" style={{ padding: 16, marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <b style={{ fontSize: 13.5 }}>{adding === 'person' ? 'Add a person' : 'Add a company'}</b>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
            <FormField fieldKey="name" label={adding === 'person' ? 'Name' : 'Company name'} type="text" value={form.name} onChange={(v) => setForm((f) => ({ ...f, name: v }))} />
            {adding === 'person' ? (
              <>
                <FormField fieldKey="email" label="Email" type="email" value={form.email} onChange={(v) => setForm((f) => ({ ...f, email: v }))} />
                <FormField fieldKey="phone" label="Phone" type="phone" value={form.phone} onChange={(v) => setForm((f) => ({ ...f, phone: v }))} />
              </>
            ) : (
              <FormField fieldKey="domain" label="Website / email domain" type="text" value={form.domain} onChange={(v) => setForm((f) => ({ ...f, domain: v }))} />
            )}
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#475467' }}>
            Visibility
            <SegmentedControl ariaLabel="Visibility" value={form.shared ? 'family' : 'private'} onChange={(v) => setForm((f) => ({ ...f, shared: v === 'family' }))}
              options={[{ value: 'private', label: 'Private' }, { value: 'family', label: 'Family' }]} />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="anv-btn anv-btn-primary" disabled={busy} onClick={adding === 'person' ? addPerson : addCompany}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" className="anv-btn" onClick={reset}>Cancel</button>
          </div>
        </div>
      )}

      {note && <div className="ct-note" onClick={() => setNote('')}>{note}</div>}
      {err && <div className="ct-note err">{err}</div>}

      {dups.length > 0 && (
        <div className="ct-dups">
          <button type="button" className="ct-dups-head" onClick={() => setShowDups((v) => !v)}>⚠ {dups.length} possible duplicate {dups.length === 1 ? 'person' : 'people'} — {showDups ? 'hide' : 'review & merge'}</button>
          {showDups && (
            <div className="ct-dups-list">
              {dups.map((g, i) => (
                <div key={i} className="ct-dup-group">
                  <div><b style={{ fontSize: 13 }}>{g.name}</b> <span style={{ color: '#8A94A6', fontSize: 12 }}>· {g.people.length} records</span></div>
                  <div className="ct-dup-people">{g.people.map((pp) => <span key={pp.id} className="ct-dup-chip">{pp.emails[0] ?? pp.phones[0] ?? '(no detail)'}{pp.isMember ? ' · member' : ''}</span>)}</div>
                  <button type="button" className="anv-btn anv-btn-primary" disabled={busy} onClick={() => mergeGroup(g)}>Merge into one golden record</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {rows === null ? <div className="dash-empty">Loading your contacts…</div>
        : (rows.length === 0) ? <div className="dash-empty">No contacts yet. Add a person or company above, or open a message in your Inbox and choose “Save contact”.</div>
        : (
          <DataGrid<Contact>
            source={source}
            theme="graphite"
            searchable
            searchPlaceholder="Search contacts"
            pageSize={15}
            rowKey={(c) => c.id}
            emptyLabel="No contacts match."
            cellRenderers={{
              name: (c) => (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                  {c.kind === 'company'
                    ? <span style={{ width: 30, height: 30, borderRadius: 8, background: '#334155', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="fact_check" size={15} color="#fff" /></span>
                    : <span style={{ width: 30, height: 30, borderRadius: 8, background: colorOf(c.name), color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>{initials(c.name)}</span>}
                  <span style={{ fontWeight: 600 }}>{c.name || '(no name)'}</span>
                  {c.kind === 'company' && c.verified ? <Pill label="Verified" tone="green" /> : null}
                  {c.isMember ? <Pill label="Member" tone="blue" /> : null}
                </span>
              ),
              detail: (c) => <span style={{ color: '#475467' }}>{c.kind === 'person' ? ([...c.emails, ...c.phones].join(', ') || '—') : (c.domains.join(', ') || '—')}</span>,
              visibility: (c) => <button type="button" className="anv-btn" style={{ padding: '3px 10px', fontSize: 12 }} onClick={() => toggleShare(c)}>{c.shared ? 'Family' : 'Private'}</button>,
            }}
            rowActions={[{ label: 'Delete', icon: 'delete', onClick: (c) => remove(c) }]}
          />
        )}
    </ThemeProvider>
  );
}
