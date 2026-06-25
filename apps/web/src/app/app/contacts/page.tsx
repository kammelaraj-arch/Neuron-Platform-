'use client';

// Contacts — assembled from the standard control library (no hand-rolled form elements):
// SegmentedControl (People/Companies/All) + DataGrid for the lists; the metadata-driven library
// inputs (MetadataField) for single fields; and ContactPointsControl for the MULTI-VALUED, labelled
// emails/phones (the Outlook/Google-Contacts shape). One editor serves BOTH add and ENRICH (edit) —
// enriching grows the single golden record, never a duplicate. Companies verified live via federation.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeProvider, DataGrid, SegmentedControl, ContactPointsControl, Icon, type ContactPoint } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import { MetadataField, createDefaultRegistry } from '@anvaya/metadata-renderer';
import { recordFieldContract } from '@/lib/record-contracts';
import { api, apiEnabled, ApiError, type Contact, type ContactDetails, type PostalAddress } from '@/lib/api';
import { Pill } from '@/components/cells';

type Tab = 'all' | 'person' | 'company';
const registry = createDefaultRegistry();
const AV = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6'];
const colorOf = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return AV[Math.abs(h) % AV.length]!; };
const initials = (n: string) => { const p = (n || '?').trim().split(/\s+/).filter(Boolean); return (p.length >= 2 ? p[0]![0]! + p[1]![0]! : (p[0]?.[0] ?? '?')).toUpperCase(); };

const EMPTY_ADDR: PostalAddress = { label: 'home', line1: '', line2: '', city: '', state: '', postcode: '', country: '' };
const PHONE_LABELS = ['mobile', 'home', 'work', 'main', 'fax', 'other'];
const EMAIL_LABELS = ['personal', 'work', 'other'];

interface EditState {
  edgeId?: string;            // set when ENRICHING an existing contact
  kind: 'person' | 'company';
  name: string; first: string; last: string;
  emails: ContactPoint[]; phones: ContactPoint[];
  address: PostalAddress;
  jobTitle: string; companyName: string; domains: string; notes: string;
  shared: boolean;
}
const blank = (kind: 'person' | 'company'): EditState => ({ kind, name: '', first: '', last: '', emails: [], phones: [], address: { ...EMPTY_ADDR }, jobTitle: '', companyName: '', domains: '', notes: '', shared: false });

// One single-value field rendered through the control library (metadata-driven, always editable).
function FormField({ fieldKey, label, type, value, onChange }: { fieldKey: string; label: string; type: 'text' | 'email' | 'phone'; value: string; onChange: (v: string) => void }) {
  const contract = useMemo(() => recordFieldContract({ key: fieldKey, label, type }, 'UK', value), [fieldKey, label, type, value]);
  return <MetadataField contract={contract} registry={registry} circleId="contacts" mode="edit" value={value} onChange={(v) => onChange(v == null ? '' : String(v))} />;
}

export default function ContactsPage() {
  const [rows, setRows] = useState<Contact[] | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [edit, setEdit] = useState<EditState | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [dups, setDups] = useState<Array<{ name: string; people: Array<{ id: string; name: string; emails: string[]; phones: string[]; isMember: boolean }> }>>([]);
  const [showDups, setShowDups] = useState(false);

  const load = useCallback(async () => { if (!apiEnabled()) { setRows([]); return; } try { const r = await api.contacts.list(); setRows(r.contacts); } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not load your contacts.'); setRows([]); } }, []);
  const loadDups = useCallback(async () => { if (!apiEnabled()) return; try { const r = await api.contacts.duplicates(); setDups(r.groups); } catch { /* optional */ } }, []);
  useEffect(() => { void load(); void loadDups(); }, [load, loadDups]);

  const openEdit = async (c: Contact) => {
    setErr(''); setNote('');
    try {
      const r = await api.contacts.get(c.id);
      const d = r.details ?? {};
      setEdit({
        edgeId: c.id, kind: r.kind, name: r.name, first: d.nameParts?.first ?? '', last: d.nameParts?.last ?? '',
        emails: d.emails ?? [], phones: d.phones ?? [], address: d.addresses?.[0] ?? { ...EMPTY_ADDR },
        jobTitle: d.jobTitle ?? '', companyName: d.companyName ?? '', domains: (r.domains ?? []).join(', '), notes: d.notes ?? '', shared: r.shared,
      });
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not open the contact.'); }
  };

  const addrFilled = (a: PostalAddress) => Boolean((a.line1 || a.city || a.postcode || '').trim());
  const payload = (e: EditState): ContactDetails & { name?: string; domains?: string[]; shared?: boolean } => ({
    name: e.name.trim() || [e.first, e.last].filter(Boolean).join(' ').trim(),
    nameParts: e.kind === 'person' ? { first: e.first.trim(), last: e.last.trim() } : undefined,
    emails: e.emails, phones: e.phones,
    addresses: addrFilled(e.address) ? [e.address] : [],
    jobTitle: e.jobTitle.trim(), companyName: e.companyName.trim(), notes: e.notes.trim(),
    domains: e.domains.split(',').map((d) => d.trim()).filter(Boolean),
    shared: e.shared,
  });

  const save = async () => {
    if (!edit) return;
    const e = edit;
    if (e.kind === 'person' && !e.name.trim() && !e.first.trim() && !e.emails.length && !e.phones.length) { setErr('Give the contact a name, email or phone.'); return; }
    if (e.kind === 'company' && !e.name.trim() && !e.domains.trim()) { setErr('Give the company a name or a domain.'); return; }
    setBusy(true); setErr('');
    try {
      if (e.edgeId) { await api.contacts.update(e.edgeId, payload(e)); setNote('Saved.'); }
      else if (e.kind === 'person') { const r = await api.contacts.create(payload(e)); setNote(r.deduped ? 'Already in your contacts — enriched the existing person.' : 'Person added.'); }
      else { const r = await api.contacts.createCompany(payload(e)); setNote(r.deduped ? 'Already in your contacts — details updated.' : 'Company added.'); }
      setEdit(null); await load(); await loadDups();
    } catch (er) { setErr(er instanceof ApiError ? er.message : 'Could not save.'); } finally { setBusy(false); }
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

  const isPerson = edit?.kind === 'person';

  return (
    <ThemeProvider>
      <h1 className="fam-h1">Contacts</h1>
      <p className="fam-lead">People and companies your family deals with. Each is stored once — no duplicates — private to you until you share it with the family. Add as many emails, phone numbers and an address as you like; enrich a contact any time.</p>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '10px 0 14px' }}>
        <SegmentedControl ariaLabel="Filter contacts" value={tab} onChange={(v) => setTab(v as Tab)}
          options={[{ value: 'all', label: 'All', count: counts.all }, { value: 'person', label: 'People', count: counts.person }, { value: 'company', label: 'Companies', count: counts.company }]} />
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button type="button" className="anv-btn" onClick={() => { setErr(''); setEdit(blank('person')); }}><Icon name="add" size={14} /> Person</button>
          <button type="button" className="anv-btn anv-btn-primary" onClick={() => { setErr(''); setEdit(blank('company')); }}><Icon name="add" size={14} /> Company</button>
        </span>
      </div>

      {edit && (
        <div className="anv-card" style={{ padding: 16, marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <b style={{ fontSize: 13.5 }}>{edit.edgeId ? 'Edit contact' : isPerson ? 'Add a person' : 'Add a company'}</b>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
            {isPerson ? (
              <>
                <FormField fieldKey="first" label="First name" type="text" value={edit.first} onChange={(v) => setEdit((s) => s && { ...s, first: v })} />
                <FormField fieldKey="last" label="Last name" type="text" value={edit.last} onChange={(v) => setEdit((s) => s && { ...s, last: v })} />
                <FormField fieldKey="name" label="Display name (optional)" type="text" value={edit.name} onChange={(v) => setEdit((s) => s && { ...s, name: v })} />
              </>
            ) : (
              <>
                <FormField fieldKey="name" label="Company name" type="text" value={edit.name} onChange={(v) => setEdit((s) => s && { ...s, name: v })} />
                <FormField fieldKey="domains" label="Website / email domains (comma-separated)" type="text" value={edit.domains} onChange={(v) => setEdit((s) => s && { ...s, domains: v })} />
              </>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
            <div>
              <div className="ct-flabel">Emails</div>
              <ContactPointsControl ariaLabel="Emails" type="email" addLabel="Add email" placeholder="name@example.com" labels={isPerson ? EMAIL_LABELS : ['info', 'support', 'sales', 'other']}
                value={edit.emails} onChange={(v) => setEdit((s) => s && { ...s, emails: v })} />
            </div>
            <div>
              <div className="ct-flabel">Phone numbers</div>
              <ContactPointsControl ariaLabel="Phone numbers" type="tel" addLabel="Add phone" placeholder="+44 …" labels={PHONE_LABELS}
                value={edit.phones} onChange={(v) => setEdit((s) => s && { ...s, phones: v })} />
            </div>
          </div>

          {isPerson && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              <FormField fieldKey="jobTitle" label="Job title" type="text" value={edit.jobTitle} onChange={(v) => setEdit((s) => s && { ...s, jobTitle: v })} />
              <FormField fieldKey="companyName" label="Company" type="text" value={edit.companyName} onChange={(v) => setEdit((s) => s && { ...s, companyName: v })} />
            </div>
          )}

          <div>
            <div className="ct-flabel">Address</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <FormField fieldKey="a_line1" label="Address line 1" type="text" value={edit.address.line1 ?? ''} onChange={(v) => setEdit((s) => s && { ...s, address: { ...s.address, line1: v } })} />
              <FormField fieldKey="a_line2" label="Address line 2" type="text" value={edit.address.line2 ?? ''} onChange={(v) => setEdit((s) => s && { ...s, address: { ...s.address, line2: v } })} />
              <FormField fieldKey="a_city" label="City / town" type="text" value={edit.address.city ?? ''} onChange={(v) => setEdit((s) => s && { ...s, address: { ...s.address, city: v } })} />
              <FormField fieldKey="a_state" label="County / state" type="text" value={edit.address.state ?? ''} onChange={(v) => setEdit((s) => s && { ...s, address: { ...s.address, state: v } })} />
              <FormField fieldKey="a_post" label="Postcode / ZIP / PIN" type="text" value={edit.address.postcode ?? ''} onChange={(v) => setEdit((s) => s && { ...s, address: { ...s.address, postcode: v } })} />
              <FormField fieldKey="a_country" label="Country" type="text" value={edit.address.country ?? ''} onChange={(v) => setEdit((s) => s && { ...s, address: { ...s.address, country: v } })} />
            </div>
          </div>

          <FormField fieldKey="notes" label="Notes" type="text" value={edit.notes} onChange={(v) => setEdit((s) => s && { ...s, notes: v })} />

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#475467' }}>
            Visibility
            <SegmentedControl ariaLabel="Visibility" value={edit.shared ? 'family' : 'private'} onChange={(v) => setEdit((s) => s && { ...s, shared: v === 'family' })}
              options={[{ value: 'private', label: 'Private' }, { value: 'family', label: 'Family' }]} />
          </label>

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="anv-btn anv-btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" className="anv-btn" onClick={() => setEdit(null)}>Cancel</button>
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
            rowActions={[
              { label: 'Edit', icon: 'edit', onClick: (c) => { void openEdit(c); } },
              { label: 'Delete', icon: 'delete', onClick: (c) => remove(c) },
            ]}
          />
        )}
    </ThemeProvider>
  );
}
