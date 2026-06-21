'use client';

// My Profile — your record's core identity (rendered through the library controls), a profile
// photo, and MULTIPLE contact points (any number of mobiles, emails, etc., each typed). Plus
// contact import: from the phone (Web Contact Picker, where supported) or a connected email
// account. Saved to the person via PATCH /persons (names in columns; dob/gender/language/photo/
// contacts in attributes).

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@anvaya/ui-web';
import { LibraryField } from '@/components/family/LibraryField';
import type { RecordField } from '@/lib/record-fields';
import { api, apiEnabled, ApiError, type ProfileMe } from '@/lib/api';
import { useOnboarding } from '@/context/onboarding';
import { AlsoKnownAs } from '@/components/family/AlsoKnownAs';

// Core identity, rendered via the control library. Names map to columns; the rest to attributes.
const FIELDS: { group: string; field: RecordField; attr?: boolean }[] = [
  { group: 'About you', field: { key: 'displayName', label: 'Display name' } },
  { group: 'About you', field: { key: 'legalFirstName', label: 'Legal first name(s)' } },
  { group: 'About you', field: { key: 'surname', label: 'Surname' } },
  { group: 'About you', field: { key: 'maritalName', label: 'Marital / former name' } },
  { group: 'About you', field: { key: 'dob', label: 'Date of birth', type: 'date' }, attr: true },
  { group: 'About you', field: { key: 'gender', label: 'Gender', type: 'select', options: ['Female', 'Male', 'Other', 'Prefer not to say'] }, attr: true },
  { group: 'About you', field: { key: 'preferredLanguage', label: 'Preferred language', type: 'select', options: ['English', 'Hindi', 'Bengali', 'Telugu', 'Tamil', 'Gujarati', 'Punjabi', 'Urdu'] }, attr: true },
];

const CONTACT_KINDS = ['Mobile', 'Home phone', 'Work phone', 'Personal email', 'Work email', 'Other'];
// Contact-point fields rendered through the control library (dropdown for the kind, typed
// text for the value) — no raw inputs.
const CONTACT_KIND_FIELD: RecordField = { key: 'contactKind', label: 'Type', type: 'select', options: CONTACT_KINDS };
const CONTACT_PHONE_FIELD: RecordField = { key: 'contactPhone', label: 'Phone', type: 'text' };
const CONTACT_EMAIL_FIELD: RecordField = { key: 'contactEmail', label: 'Email', type: 'text' };
interface ContactPoint { id: string; kind: string; value: string }
const cid = () => Math.random().toString(36).slice(2, 9);

// Downscale an uploaded image to a compact avatar (≤256px, JPEG) before storing.
function toAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 256; const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject; img.src = String(r.result);
    };
    r.onerror = reject; r.readAsDataURL(file);
  });
}

export default function ProfilePage() {
  const { region } = useOnboarding();
  const [me, setMe] = useState<ProfileMe | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [photo, setPhoto] = useState('');
  const [contacts, setContacts] = useState<ContactPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    if (!apiEnabled()) { setLoading(false); return; }
    setLoading(true);
    try {
      const m = await api.profile.me();
      setMe(m);
      const p = m.person; const a = (p?.attributes ?? {}) as Record<string, unknown>;
      setValues({
        displayName: p?.displayName ?? '', legalFirstName: p?.legalFirstName ?? '', surname: p?.surname ?? '',
        maritalName: p?.maritalName ?? '', dob: String(a.dob ?? ''), gender: String(a.gender ?? ''),
        preferredLanguage: String(a.preferredLanguage ?? ''),
      });
      setPhoto(String(a.photo ?? ''));
      setContacts(Array.isArray(a.contacts) ? (a.contacts as ContactPoint[]) : []);
    } catch { /* not signed in */ } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));
  const addContact = (kind: string) => setContacts((c) => [...c, { id: cid(), kind, value: '' }]);
  const setContact = (id: string, patch: Partial<ContactPoint>) => setContacts((c) => c.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const removeContact = (id: string) => setContacts((c) => c.filter((x) => x.id !== id));

  const onPhoto = async (f: File | null) => { if (f) try { setPhoto(await toAvatar(f)); } catch { setMsg('Could not read image'); } };

  // Import contacts from the phone (Web Contact Picker API — Android Chrome etc.).
  const phonePicker = typeof navigator !== 'undefined' && 'contacts' in navigator;
  const importFromPhone = async () => {
    try {
      const nav = navigator as Navigator & { contacts?: { select: (p: string[], o: { multiple: boolean }) => Promise<Array<{ name?: string[]; email?: string[]; tel?: string[] }>> } };
      const picked = await nav.contacts!.select(['name', 'email', 'tel'], { multiple: true });
      const add: ContactPoint[] = [];
      for (const c of picked) {
        for (const t of c.tel ?? []) add.push({ id: cid(), kind: 'Mobile', value: t });
        for (const e of c.email ?? []) add.push({ id: cid(), kind: 'Personal email', value: e });
      }
      if (add.length) { setContacts((cur) => [...cur, ...add]); setMsg(`Imported ${add.length} contact point(s) — review and save.`); }
    } catch { /* user cancelled / unsupported */ }
  };

  const save = async () => {
    if (!me?.person || saving) return;
    setSaving(true); setMsg('');
    try {
      await api.profile.update(me.person.id, {
        displayName: values.displayName, legalFirstName: values.legalFirstName, surname: values.surname, maritalName: values.maritalName,
        attributes: { dob: values.dob, gender: values.gender, preferredLanguage: values.preferredLanguage, photo, contacts: contacts.filter((c) => c.value.trim()) },
      });
      setMsg('Saved.');
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not save.'); } finally { setSaving(false); }
  };

  const groups = useMemo(() => Array.from(new Set(FIELDS.map((f) => f.group))), []);
  const initial = (values.displayName || me?.user.email || 'A').slice(0, 1).toUpperCase();

  return (
    <div>
      <h1 className="fam-h1">My profile</h1>
      <p className="fam-lead">Your name, photo and contact details. Add as many phones and emails as you need, and import contacts from your phone or a connected account.</p>

      {!apiEnabled() ? (
        <div className="anv-card" style={{ padding: 18 }}>Sign in with the live app to edit your profile.</div>
      ) : loading ? (
        <div className="anv-card" style={{ padding: 18 }}>Loading…</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Photo + identity */}
          <section className="anv-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', gap: 18, alignItems: 'center', marginBottom: 16 }}>
              <div style={{ width: 76, height: 76, borderRadius: 999, overflow: 'hidden', background: '#EEF2FF', display: 'grid', placeItems: 'center', flexShrink: 0, border: '1px solid var(--fam-line)' }}>
                {photo ? <img src={photo} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: 30, fontWeight: 800, color: '#6366F1' }}>{initial}</span>}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <label className="anv-btn" style={{ cursor: 'pointer' }}>
                  <Icon name="upload" size={15} /> {photo ? 'Change photo' : 'Add photo'}
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => onPhoto(e.target.files?.[0] ?? null)} />
                </label>
                {photo && <button type="button" className="anv-btn" onClick={() => setPhoto('')}>Remove</button>}
              </div>
            </div>
            {groups.map((g) => (
              <div key={g} style={{ marginBottom: 8 }}>
                <h3 style={{ margin: '0 0 12px', fontSize: 13.5, fontWeight: 700, color: '#1F2A3D' }}>{g}</h3>
                <div className="anv-field-grid">
                  {FIELDS.filter((f) => f.group === g).map(({ field }) => (
                    <label key={field.key} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: '#344054' }}>{field.label}</span>
                      <LibraryField field={field} country={region} value={values[field.key] ?? ''} onChange={(v) => set(field.key, v)} />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </section>

          {/* Contact points — multiple */}
          <section className="anv-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#1F2A3D', flex: 1 }}>Contact points</h3>
              <button type="button" className="anv-btn" onClick={() => addContact('Mobile')}><Icon name="add" size={14} /> Phone</button>
              <button type="button" className="anv-btn" onClick={() => addContact('Personal email')}><Icon name="add" size={14} /> Email</button>
              {phonePicker && <button type="button" className="anv-btn" onClick={importFromPhone}>Import from phone</button>}
              <Link href="/app/connections" className="anv-btn">Connect email contacts</Link>
            </div>
            {contacts.length === 0 ? (
              <p style={{ fontSize: 12.5, color: '#8A94A6', margin: 0 }}>No contact points yet — add a phone or email, or import from your phone.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {contacts.map((c) => (
                  <div key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div style={{ width: 170 }}>
                      <LibraryField field={CONTACT_KIND_FIELD} country={region} value={c.kind} onChange={(v) => setContact(c.id, { kind: v })} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <LibraryField field={c.kind.toLowerCase().includes('email') ? CONTACT_EMAIL_FIELD : CONTACT_PHONE_FIELD} country={region} value={c.value} onChange={(v) => setContact(c.id, { value: v })} />
                    </div>
                    <button type="button" className="anv-btn" onClick={() => removeContact(c.id)} aria-label="Remove"><Icon name="close" size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <AlsoKnownAs />

          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={save} disabled={saving || !me?.person}>
              {saving ? 'Saving…' : 'Save profile'}
            </button>
            {msg && <span style={{ fontSize: 12.5, color: msg === 'Saved.' ? '#067647' : '#475467' }}>{msg}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
