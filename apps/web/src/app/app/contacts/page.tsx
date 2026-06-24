'use client';

// Contacts — the family address book of EXTERNAL people/organisations (family members live under
// "Family members"). Each contact is PERSONAL by default (only you see it) and can be shared with
// the whole family with one toggle. Live against the contacts API; until you add one it shows an
// honest empty state. No invented data.

import { useEffect, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, ApiError, type Contact } from '@/lib/api';

export default function ContactsPage() {
  const [rows, setRows] = useState<Contact[] | null>(null);
  const [err, setErr] = useState('');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!apiEnabled()) { setRows([]); return; }
    try { const r = await api.contacts.list(); setRows(r.contacts); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not load your contacts.'); setRows([]); }
  };
  useEffect(() => { void load(); }, []);

  const add = async () => {
    if (!name.trim() && !email.trim() && !phone.trim()) return;
    setBusy(true); setErr('');
    try {
      await api.contacts.create({ name: name.trim(), organisation: org.trim(), emails: email.trim() ? [email.trim()] : [], phones: phone.trim() ? [phone.trim()] : [], shared });
      setName(''); setOrg(''); setEmail(''); setPhone(''); setShared(false); setAdding(false);
      await load();
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not save the contact.'); }
    finally { setBusy(false); }
  };

  const toggleShare = async (c: Contact) => {
    try { await api.contacts.update(c.id, { shared: !c.shared }); await load(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not update the contact.'); }
  };
  const remove = async (c: Contact) => {
    try { await api.contacts.remove(c.id); await load(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not delete the contact.'); }
  };

  return (
    <div>
      <h1 className="fam-h1">Contacts</h1>
      <p className="fam-lead">Your address book of people and companies outside the family. Each contact is private to you by default — share one with the family whenever you want.</p>

      <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '8px 0 12px' }}>
        <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={() => setAdding((v) => !v)}>
          <Icon name="add" size={15} color="#fff" /> {adding ? 'Close' : 'Add contact'}
        </button>
      </div>

      {adding && (
        <div className="anv-card" style={{ padding: 14, display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 14 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#475467', flex: 1, minWidth: 160 }}>Name
            <input data-util className="anv-input" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#475467', flex: 1, minWidth: 140 }}>Company
            <input data-util className="anv-input" placeholder="Organisation" value={org} onChange={(e) => setOrg(e.target.value)} /></label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#475467', flex: 1, minWidth: 160 }}>Email
            <input data-util className="anv-input" type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#475467', minWidth: 130 }}>Phone
            <input data-util className="anv-input" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#475467' }}>
            <input data-util type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} /> Share with family
          </label>
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} disabled={busy} onClick={add}>
            <Icon name="add" size={15} color="#fff" /> {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      )}

      {err && <div className="anv-card" style={{ padding: 12, marginBottom: 12, color: '#B42318' }}>{err}</div>}

      {rows === null ? <div className="dash-empty">Loading your contacts…</div>
        : rows.length === 0 ? <div className="dash-empty">No contacts yet. Add one above, or open a message in your Inbox and choose “Save contact”.</div>
        : (
          <div className="anv-card" style={{ padding: 6 }}>
            <table className="anv-grid" style={{ width: '100%' }}>
              <thead><tr>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Name</th>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Company</th>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Email</th>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Phone</th>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Visibility</th>
                <th style={{ padding: '10px 12px' }} />
              </tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td style={{ padding: '10px 12px', fontWeight: 600 }}>{c.name || '—'}</td>
                    <td style={{ padding: '10px 12px', color: '#475467' }}>{c.organisation || '—'}</td>
                    <td style={{ padding: '10px 12px', color: '#475467' }}>{c.emails.join(', ') || '—'}</td>
                    <td style={{ padding: '10px 12px', color: '#475467' }}>{c.phones.join(', ') || '—'}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <button type="button" className="anv-btn" onClick={() => toggleShare(c)} title="Toggle sharing" style={{ fontSize: 11.5, fontWeight: 700, color: c.shared ? '#1B7A3D' : '#5B6472' }}>
                        {c.shared ? 'Family' : 'Private'}
                      </button>
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                      <button type="button" className="anv-btn" onClick={() => remove(c)} aria-label="Delete" title="Delete"><Icon name="delete" size={14} color="#B11F1F" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
}
