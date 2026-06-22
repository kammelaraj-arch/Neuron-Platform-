'use client';

// My Profile — your record's core identity (rendered through the library controls), a profile
// photo, and MULTIPLE contact points (any number of mobiles, emails, etc., each typed). Plus
// contact import: from the phone (Web Contact Picker, where supported) or a connected email
// account. Saved to the person via PATCH /persons (names in columns; dob/gender/language/photo/
// contacts in attributes).

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { AudienceScope } from '@anvaya/contracts';
import { LibraryField } from '@/components/family/LibraryField';
import type { RecordField } from '@/lib/record-fields';
import { api, apiEnabled, ApiError, type ProfileMe } from '@/lib/api';
import { useOnboarding } from '@/context/onboarding';
import { AlsoKnownAs } from '@/components/family/AlsoKnownAs';
import { AUDIENCE_LABEL, AUDIENCE_OPTIONS, audienceFromLabel } from '@/lib/audiences';
import { localeForLanguage, LANGUAGE_NAMES, FLUENCY_LEVELS } from '@/lib/locales';

// Core identity, rendered via the control library. Names map to columns; the rest to attributes.
// The date of birth uses the agreed 3-dropdown date control WITH a clickable calendar
// (configured per field via controlOptions — the field's attached control configuration).
const FIELDS: { group: string; field: RecordField; attr?: boolean }[] = [
  { group: 'About you', field: { key: 'displayName', label: 'Display name', category: 'primary', info: 'The name shown to your family across Anvaya. You can add other names (work, legal, nicknames) below in “Also known as”.' } },
  { group: 'About you', field: { key: 'legalFirstName', label: 'Legal first name(s)', category: 'primary', info: 'Your given name(s) exactly as on official documents (passport, ID).' } },
  { group: 'About you', field: { key: 'surname', label: 'Surname', category: 'primary', info: 'Your family name / last name as on official documents.' } },
  { group: 'About you', field: { key: 'dob', label: 'Date of birth', type: 'date', category: 'primary', controlOptions: { calendar: true }, info: 'Pick day, month and year, or use the calendar. Stored in one standard format; shown in your country’s format.' }, attr: true },
  { group: 'About you', field: { key: 'gender', label: 'Gender', type: 'select', category: 'secondary', options: ['Female', 'Male', 'Other', 'Prefer not to say'], info: 'Optional. Used only where a record requires it; never shared without your consent.' }, attr: true },
  { group: 'About you', field: { key: 'maritalName', label: 'Marital / former name', category: 'secondary', info: 'A previous or married name, if different from your legal name. Kept as history.' } },
  { group: 'About you', field: { key: 'preferredLanguage', label: 'Preferred language', type: 'select', category: 'additional', options: ['English', 'Hindi', 'Bengali', 'Telugu', 'Tamil', 'Gujarati', 'Punjabi', 'Urdu'], info: 'The language Anvaya uses for you — labels and field help text are shown in this language where available.' }, attr: true },
];

// Importance axis → grouped display order + heading. Primary shows first, then secondary,
// then additional. Built into every field via its `category`.
const CATEGORY_ORDER: Array<'primary' | 'secondary' | 'additional'> = ['primary', 'secondary', 'additional'];
const CATEGORY_LABEL: Record<string, string> = { primary: 'Primary information', secondary: 'Secondary', additional: 'Additional' };

const CONTACT_KINDS = ['Mobile', 'Home phone', 'Work phone', 'Personal email', 'Work email', 'Other'];
// Contact-point fields, each rendered through its ASSIGNED control-library control:
// dropdown for the kind, the dedicated phone / email controls for the value.
const CONTACT_KIND_FIELD: RecordField = { key: 'contactKind', label: 'Type', type: 'select', options: CONTACT_KINDS };
const CONTACT_PHONE_FIELD: RecordField = { key: 'contactPhone', label: 'Phone', type: 'phone' };
const CONTACT_EMAIL_FIELD: RecordField = { key: 'contactEmail', label: 'Email', type: 'email' };
// The profile photo is the control library's image-upload control (downscales + stores a
// compact data URL via its own logic — no bespoke file handling on the page).
const PHOTO_FIELD: RecordField = { key: 'photo', label: 'Profile photo', type: 'image' };
// Permanent + residential (current) addresses — the search-and-select address control.
const PERMANENT_ADDR_FIELD: RecordField = { key: 'permanentAddress', label: 'Permanent address', type: 'address', wide: true };
const RESIDENTIAL_ADDR_FIELD: RecordField = { key: 'residentialAddress', label: 'Residential (current) address', type: 'address', wide: true };
// A different profile photo shown to a specific audience.
const PHOTO_AUDIENCE_FIELD: RecordField = { key: 'photoAudience', label: 'Shown to', type: 'select', options: AUDIENCE_OPTIONS };
const AUDIENCE_PHOTO_FIELD: RecordField = { key: 'audiencePhoto', label: 'Photo', type: 'image' };
// Languages — mother tongue (your first language) + the languages you know with a fluency
// level. Each rendered through its assigned control-library control (dropdowns).
const MOTHER_TONGUE_FIELD: RecordField = { key: 'motherTongue', label: 'Mother tongue', type: 'select', category: 'secondary', options: LANGUAGE_NAMES, info: 'Your first language — the one you grew up speaking at home.' };
const KNOWN_LANGUAGE_FIELD: RecordField = { key: 'knownLanguage', label: 'Language', type: 'select', options: LANGUAGE_NAMES };
const FLUENCY_FIELD: RecordField = { key: 'fluency', label: 'Fluency', type: 'select', options: FLUENCY_LEVELS };
interface ContactPoint { id: string; kind: string; value: string }
interface AudiencePhoto { id: string; audienceScope: AudienceScope; url: string }
interface KnownLanguage { id: string; language: string; fluency: string }
const cid = () => Math.random().toString(36).slice(2, 9);

export default function ProfilePage() {
  const { region } = useOnboarding();
  const [me, setMe] = useState<ProfileMe | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [photo, setPhoto] = useState('');
  const [contacts, setContacts] = useState<ContactPoint[]>([]);
  const [permanentAddr, setPermanentAddr] = useState('');
  const [residentialAddr, setResidentialAddr] = useState('');
  const [photos, setPhotos] = useState<AudiencePhoto[]>([]);
  const [motherTongue, setMotherTongue] = useState('');
  const [languages, setLanguages] = useState<KnownLanguage[]>([]);
  const [accountRef, setAccountRef] = useState('');
  const [profileRef, setProfileRef] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    if (!apiEnabled()) { setLoading(false); return; }
    setLoading(true);
    try {
      const m = await api.profile.me();
      setMe(m);
      setAccountRef(m.user.accountRef ?? '');
      setProfileRef(m.person?.profileRef ?? '');
      const p = m.person; const a = (p?.attributes ?? {}) as Record<string, unknown>;
      setValues({
        displayName: p?.displayName ?? '', legalFirstName: p?.legalFirstName ?? '', surname: p?.surname ?? '',
        maritalName: p?.maritalName ?? '', dob: String(a.dob ?? ''), gender: String(a.gender ?? ''),
        preferredLanguage: String(a.preferredLanguage ?? ''),
      });
      setPhoto(String(a.photo ?? ''));
      setContacts(Array.isArray(a.contacts) ? (a.contacts as ContactPoint[]) : []);
      setPermanentAddr(String(a.permanentAddress ?? ''));
      setResidentialAddr(String(a.residentialAddress ?? ''));
      setPhotos(Array.isArray(a.photos) ? (a.photos as AudiencePhoto[]) : []);
      setMotherTongue(String(a.motherTongue ?? ''));
      setLanguages(Array.isArray(a.languages) ? (a.languages as KnownLanguage[]) : []);
    } catch { /* not signed in */ } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));
  const addContact = (kind: string) => setContacts((c) => [...c, { id: cid(), kind, value: '' }]);
  const setContact = (id: string, patch: Partial<ContactPoint>) => setContacts((c) => c.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const removeContact = (id: string) => setContacts((c) => c.filter((x) => x.id !== id));
  const addPhoto = () => setPhotos((p) => [...p, { id: cid(), audienceScope: 'family', url: '' }]);
  const setPhotoRow = (id: string, patch: Partial<AudiencePhoto>) => setPhotos((p) => p.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const removePhotoRow = (id: string) => setPhotos((p) => p.filter((x) => x.id !== id));
  const addLanguage = () => setLanguages((l) => [...l, { id: cid(), language: '', fluency: 'Fluent' }]);
  const setLanguageRow = (id: string, patch: Partial<KnownLanguage>) => setLanguages((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const removeLanguageRow = (id: string) => setLanguages((l) => l.filter((x) => x.id !== id));

  // Merge imported contacts (from phone or a connected email account) into contact points.
  const mergeImported = useCallback((items: { emails: string[]; phones: string[] }[]) => {
    const add: ContactPoint[] = [];
    for (const c of items) {
      for (const t of c.phones ?? []) add.push({ id: cid(), kind: 'Mobile', value: t });
      for (const e of c.emails ?? []) add.push({ id: cid(), kind: 'Personal email', value: e });
    }
    if (add.length) { setContacts((cur) => [...cur, ...add]); setMsg(`Imported ${add.length} contact point(s) — review and save.`); }
  }, []);

  // Import contacts from a connected email account (production OAuth). Connects first if needed.
  const importFromEmail = async () => {
    if (!apiEnabled()) return;
    try {
      const providers = await api.connect.providers();
      const configured = providers.filter((p) => p.configured);
      if (configured.length === 0) { setMsg('Email import isn’t configured yet — add Google/Microsoft OAuth credentials to enable it.'); return; }
      const connected = configured.find((p) => p.connected);
      if (connected) {
        const r = await api.connect.importContacts(connected.id);
        mergeImported(r.contacts);
        return;
      }
      // Not connected yet → start the OAuth consent flow (top-level redirect).
      const { url } = await api.connect.start(configured[0].id);
      window.location.href = url;
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not import from email.'); }
  };

  // On return from the OAuth consent redirect (…?connect=ok:google), import that account.
  useEffect(() => {
    if (!apiEnabled() || typeof window === 'undefined') return;
    const m = /[?&]connect=ok:(google|microsoft)/.exec(window.location.search);
    if (!m) return;
    const provider = m[1];
    window.history.replaceState({}, '', window.location.pathname);
    void api.connect.importContacts(provider).then((r) => mergeImported(r.contacts)).catch(() => undefined);
  }, [mergeImported]);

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
      const res = await api.profile.update(me.person.id, {
        displayName: values.displayName, legalFirstName: values.legalFirstName, surname: values.surname, maritalName: values.maritalName,
        attributes: {
          dob: values.dob, gender: values.gender, preferredLanguage: values.preferredLanguage, photo,
          contacts: contacts.filter((c) => c.value.trim()),
          permanentAddress: permanentAddr, residentialAddress: residentialAddr,
          photos: photos.filter((p) => p.url),
          motherTongue,
          languages: languages.filter((l) => l.language.trim()),
        },
      });
      setMsg(res?.duplicateWarning ? `Saved. ${res.duplicateWarning}` : 'Saved.');
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not save.'); } finally { setSaving(false); }
  };

  const initial = (values.displayName || me?.user.email || 'A').slice(0, 1).toUpperCase();
  // The user's selected language drives translation of labels / help text / validation.
  const uiLocale = localeForLanguage(values.preferredLanguage);

  return (
    <div>
      <h1 className="fam-h1">My profile</h1>
      <p className="fam-lead">Your name, photo and contact details. Add as many phones and emails as you need, and import contacts from your phone or a connected account.</p>

      {(accountRef || profileRef) && (
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', margin: '0 0 16px' }}>
          {accountRef && (
            <div style={{ fontSize: 12.5 }}>
              <span style={{ color: '#8A94A6' }}>Account reference</span>{' '}
              <code style={{ fontWeight: 700, color: '#1F2A3D' }}>{accountRef}</code>
            </div>
          )}
          {profileRef && (
            <div style={{ fontSize: 12.5 }}>
              <span style={{ color: '#8A94A6' }}>Profile ID ({region})</span>{' '}
              <code style={{ fontWeight: 700, color: '#1F2A3D' }}>{profileRef}</code>
            </div>
          )}
        </div>
      )}

      {!apiEnabled() ? (
        <div className="anv-card" style={{ padding: 18 }}>Sign in with the live app to edit your profile.</div>
      ) : loading ? (
        <div className="anv-card" style={{ padding: 18 }}>Loading…</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Photo + identity — every field is a control-library control (chrome + body
              come from the field metadata via MetadataField; no raw inputs). */}
          <section className="anv-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', gap: 18, alignItems: 'flex-start', marginBottom: 16, flexWrap: 'wrap' }}>
              <div style={{ width: 76, height: 76, borderRadius: 999, overflow: 'hidden', background: '#EEF2FF', display: 'grid', placeItems: 'center', flexShrink: 0, border: '1px solid var(--fam-line)' }}>
                {photo ? <img src={photo} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: 30, fontWeight: 800, color: '#6366F1' }}>{initial}</span>}
              </div>
              <div style={{ flex: 1, minWidth: 220 }}>
                <LibraryField field={PHOTO_FIELD} country={region} locale={uiLocale} value={photo} onChange={setPhoto} />
              </div>
            </div>
            {CATEGORY_ORDER.filter((cat) => FIELDS.some((f) => (f.field.category ?? 'primary') === cat)).map((cat) => (
              <div key={cat} style={{ marginBottom: 8 }}>
                <h3 style={{ margin: '0 0 12px', fontSize: 13.5, fontWeight: 700, color: '#1F2A3D' }}>{CATEGORY_LABEL[cat]}</h3>
                <div className="anv-field-grid">
                  {FIELDS.filter((f) => (f.field.category ?? 'primary') === cat).map(({ field }) => (
                    <div key={field.key}>
                      <LibraryField field={field} country={region} locale={uiLocale} value={values[field.key] ?? ''} onChange={(v) => set(field.key, v)} />
                    </div>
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
              {phonePicker && <button type="button" className="anv-btn" onClick={importFromPhone}><Icon name="phone" size={14} /> Import from phone</button>}
              <button type="button" className="anv-btn" onClick={importFromEmail}><Icon name="mail" size={14} /> Import from email account</button>
            </div>
            {contacts.length === 0 ? (
              <p style={{ fontSize: 12.5, color: '#8A94A6', margin: 0 }}>No contact points yet — add a phone or email, or import from your phone.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {contacts.map((c) => (
                  <div key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div style={{ width: 170 }}>
                      <LibraryField field={CONTACT_KIND_FIELD} country={region} locale={uiLocale} value={c.kind} onChange={(v) => setContact(c.id, { kind: v })} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <LibraryField field={c.kind.toLowerCase().includes('email') ? CONTACT_EMAIL_FIELD : CONTACT_PHONE_FIELD} country={region} locale={uiLocale} value={c.value} onChange={(v) => setContact(c.id, { value: v })} />
                    </div>
                    <button type="button" className="anv-btn" onClick={() => removeContact(c.id)} aria-label="Remove"><Icon name="close" size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Addresses — permanent + residential (current), via the search-and-select control */}
          <section className="anv-card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 4px', fontSize: 13.5, fontWeight: 700, color: '#1F2A3D' }}>Addresses</h3>
            <p style={{ margin: '0 0 14px', fontSize: 12.5, color: '#667085' }}>Your permanent address and where you currently live (if different). Search and select — the address is verified and stored as one record.</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <LibraryField field={PERMANENT_ADDR_FIELD} country={region} locale={uiLocale} value={permanentAddr} onChange={setPermanentAddr} />
              <LibraryField field={RESIDENTIAL_ADDR_FIELD} country={region} locale={uiLocale} value={residentialAddr} onChange={setResidentialAddr} />
            </div>
          </section>

          {/* Languages — mother tongue + known languages with fluency */}
          <section className="anv-card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 4px', fontSize: 13.5, fontWeight: 700, color: '#1F2A3D' }}>Languages</h3>
            <p style={{ margin: '0 0 14px', fontSize: 12.5, color: '#667085' }}>Your mother tongue and the other languages you know, each with how fluent you are.</p>
            <div style={{ maxWidth: 360, marginBottom: 16 }}>
              <LibraryField field={MOTHER_TONGUE_FIELD} country={region} locale={uiLocale} value={motherTongue} onChange={setMotherTongue} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
              <h4 style={{ margin: 0, fontSize: 12.5, fontWeight: 700, color: '#1F2A3D', flex: 1 }}>Known languages</h4>
              <button type="button" className="anv-btn" onClick={addLanguage}><Icon name="add" size={14} /> Add a language</button>
            </div>
            {languages.length === 0 ? (
              <p style={{ fontSize: 12.5, color: '#8A94A6', margin: 0 }}>No languages added yet — add the languages you speak and your fluency in each.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {languages.map((l) => (
                  <div key={l.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div style={{ flex: 1 }}>
                      <LibraryField field={KNOWN_LANGUAGE_FIELD} country={region} locale={uiLocale} value={l.language} onChange={(v) => setLanguageRow(l.id, { language: v })} />
                    </div>
                    <div style={{ width: 200 }}>
                      <LibraryField field={FLUENCY_FIELD} country={region} locale={uiLocale} value={l.fluency} onChange={(v) => setLanguageRow(l.id, { fluency: v })} />
                    </div>
                    <button type="button" className="anv-btn" onClick={() => removeLanguageRow(l.id)} aria-label="Remove"><Icon name="close" size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Per-audience photos — a different photo for specific people */}
          <section className="anv-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#1F2A3D', flex: 1 }}>Photos — who sees which</h3>
              <button type="button" className="anv-btn" onClick={addPhoto}><Icon name="add" size={14} /> Add a photo</button>
            </div>
            <p style={{ margin: '0 0 14px', fontSize: 12.5, color: '#667085' }}>Optional. Show a different photo to a particular audience (e.g. a formal photo for work, a casual one for close friends). Everyone else sees your main profile photo above.</p>
            {photos.length === 0 ? (
              <p style={{ fontSize: 12.5, color: '#8A94A6', margin: 0 }}>No audience-specific photos — everyone sees your main photo.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {photos.map((p) => (
                  <div key={p.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap', borderTop: '1px solid var(--fam-line)', paddingTop: 14 }}>
                    <div style={{ width: 220 }}>
                      <LibraryField field={PHOTO_AUDIENCE_FIELD} country={region} locale={uiLocale} value={AUDIENCE_LABEL[p.audienceScope]} onChange={(v) => setPhotoRow(p.id, { audienceScope: audienceFromLabel(v) })} />
                    </div>
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <LibraryField field={AUDIENCE_PHOTO_FIELD} country={region} locale={uiLocale} value={p.url} onChange={(v) => setPhotoRow(p.id, { url: v })} />
                    </div>
                    <button type="button" className="anv-btn" onClick={() => removePhotoRow(p.id)} aria-label="Remove"><Icon name="close" size={13} /></button>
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
