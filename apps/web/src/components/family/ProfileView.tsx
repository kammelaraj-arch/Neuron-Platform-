'use client';

// ProfileView — the ONE person-record capability, reused for: your own profile, viewing/editing a
// family member, and adding a new member (full profile + a relationship picker). Same metadata-driven
// control-library fields, contact points, addresses, languages and photos in every case — no parallel
// form. Member data loads via the authorized /persons/:id endpoint; edits PATCH the same endpoint.

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, SegmentedControl } from '@anvaya/ui-web';
import type { AudienceScope, RegionCode } from '@anvaya/contracts';
import { LibraryField } from '@/components/family/LibraryField';
import { ProfileReadOnly } from '@/components/family/ProfileReadOnly';
import { CountryProfileBar } from '@/components/family/CountryProfileBar';
import type { RecordField } from '@/lib/record-fields';
import { api, apiEnabled, ApiError, type AddFlow, type AddRelativeInput, type CrudGrant } from '@/lib/api';
import { useOnboarding } from '@/context/onboarding';
import { AlsoKnownAs } from '@/components/family/AlsoKnownAs';
import { CountryProfiles } from '@/components/family/CountryProfiles';
import { AUDIENCE_LABEL, AUDIENCE_OPTIONS, audienceFromLabel } from '@/lib/audiences';
import { localeForLanguage, LANGUAGE_NAMES, FLUENCY_LEVELS, languagesForCountry, primaryLanguageFor } from '@/lib/locales';
import { IMMEDIATE, EXTENDED, SOCIAL_LABELS, GENDERS, genderCode, FLOW_OPTS, COUNTRIES } from '@/lib/family-relationships';

const FIELDS: { group: string; field: RecordField; attr?: boolean }[] = [
  { group: 'About you', field: { key: 'displayName', label: 'Display name', category: 'primary', info: 'The name shown across Anvaya. Add other names (work, legal, nicknames) below in “Also known as”.' } },
  { group: 'About you', field: { key: 'legalFirstName', label: 'Legal first name(s)', category: 'primary', info: 'Given name(s) exactly as on official documents (passport, ID).' } },
  { group: 'About you', field: { key: 'surname', label: 'Surname', category: 'primary', info: 'Family name / last name as on official documents.' } },
  { group: 'About you', field: { key: 'dob', label: 'Date of birth', type: 'date', category: 'primary', securityLevel: 'confidential', controlOptions: { calendar: true }, info: 'Pick day, month and year, or use the calendar. Stored in one standard format; shown in your country’s format.' }, attr: true },
  { group: 'About you', field: { key: 'gender', label: 'Gender', type: 'select', category: 'secondary', options: ['Female', 'Male', 'Other', 'Prefer not to say'], info: 'Optional. Used only where a record requires it; never shared without consent.' }, attr: true },
  { group: 'About you', field: { key: 'countryOfResidence', label: 'Country of residence', type: 'select', category: 'primary', options: COUNTRIES, info: 'Where they live now. Sets which country’s rules apply to their address and documents (e.g. an India resident gets Indian address/ID formats). Their data is stored in your family’s home region.' }, attr: true },
  { group: 'About you', field: { key: 'maritalName', label: 'Marital / former name', category: 'secondary', info: 'A previous or married name, if different from the legal name. Kept as history.' } },
  { group: 'About you', field: { key: 'preferredLanguage', label: 'Preferred language', type: 'select', category: 'additional', options: ['English', 'Hindi', 'Bengali', 'Telugu', 'Tamil', 'Gujarati', 'Punjabi', 'Urdu'], info: 'The language Anvaya uses — labels and field help text are shown in this language where available.' }, attr: true },
];
// Country of residence drives the whole form's jurisdiction (address shape, ID types, formats), so
// in the ADD flow it is asked up-front — prominently, right after the relationship — not buried
// among the name fields. The same field definition is reused so view/edit keep one source of truth.
const COUNTRY_FIELD = FIELDS.find((f) => f.field.key === 'countryOfResidence')!.field;
const CATEGORY_ORDER: Array<'primary' | 'secondary' | 'additional'> = ['primary', 'secondary', 'additional'];
const CATEGORY_LABEL: Record<string, string> = { primary: 'Primary information', secondary: 'Secondary', additional: 'Additional' };
const CONTACT_KINDS = ['Mobile', 'Home phone', 'Work phone', 'Personal email', 'Work email', 'Other'];
const CONTACT_KIND_FIELD: RecordField = { key: 'contactKind', label: 'Type', type: 'select', options: CONTACT_KINDS };
const CONTACT_PHONE_FIELD: RecordField = { key: 'contactPhone', label: 'Phone', type: 'phone' };
const CONTACT_EMAIL_FIELD: RecordField = { key: 'contactEmail', label: 'Email', type: 'email' };
const PHOTO_FIELD: RecordField = { key: 'photo', label: 'Profile photo', type: 'image' };
const PERMANENT_ADDR_FIELD: RecordField = { key: 'permanentAddress', label: 'Permanent address', type: 'address', wide: true };
const RESIDENTIAL_ADDR_FIELD: RecordField = { key: 'residentialAddress', label: 'Residential (current) address', type: 'address', wide: true };
const PHOTO_AUDIENCE_FIELD: RecordField = { key: 'photoAudience', label: 'Shown to', type: 'select', options: AUDIENCE_OPTIONS };
const AUDIENCE_PHOTO_FIELD: RecordField = { key: 'audiencePhoto', label: 'Photo', type: 'image' };
const MOTHER_TONGUE_FIELD: RecordField = { key: 'motherTongue', label: 'Mother tongue', type: 'select', category: 'secondary', options: LANGUAGE_NAMES, info: 'First language — the one grown up speaking at home.' };
const KNOWN_LANGUAGE_FIELD: RecordField = { key: 'knownLanguage', label: 'Language', type: 'select', options: LANGUAGE_NAMES };
const FLUENCY_FIELD: RecordField = { key: 'fluency', label: 'Fluency', type: 'select', options: FLUENCY_LEVELS };
interface ContactPoint { id: string; kind: string; value: string }
interface AudiencePhoto { id: string; audienceScope: AudienceScope; url: string }
interface KnownLanguage { id: string; language: string; fluency: string }
const cid = () => Math.random().toString(36).slice(2, 9);
// Country of residence → the supported region cell where the member's record is stored.
const COUNTRY_REGION: Record<string, RegionCode> = { India: 'IN', 'United Kingdom': 'UK', 'United States': 'US' };

export function ProfileView({ personId, addMode }: { personId?: string; addMode?: boolean }) {
  const router = useRouter();
  const { region } = useOnboarding();
  const [targetId, setTargetId] = useState('');
  const [circleId, setCircleId] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [photo, setPhoto] = useState('');
  const [contacts, setContacts] = useState<ContactPoint[]>([]);
  const [permanentAddr, setPermanentAddr] = useState('');
  const [residentialAddr, setResidentialAddr] = useState('');
  // Bumped to force the address control to re-seed when we set its value programmatically
  // ("Same as permanent" / "Clear") — it reads its value on mount, so remounting applies the change.
  const [permNonce, setPermNonce] = useState(0);
  const [resNonce, setResNonce] = useState(0);
  const [photos, setPhotos] = useState<AudiencePhoto[]>([]);
  const [motherTongue, setMotherTongue] = useState('');
  const [languages, setLanguages] = useState<KnownLanguage[]>([]);
  const [accountRef, setAccountRef] = useState('');
  const [profileRef, setProfileRef] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [access, setAccess] = useState<'full' | 'basic'>('full');
  const [perms, setPerms] = useState<{ permissions?: CrudGrant; sensitive?: CrudGrant; rule?: string }>({});
  const [memberHasAccount, setMemberHasAccount] = useState(false);
  const [memberMinor, setMemberMinor] = useState(false);
  const [memberProfiles, setMemberProfiles] = useState<RegionCode[]>([]);
  const [inviteLink, setInviteLink] = useState('');
  const [inviting, setInviting] = useState(false);
  // How this managed member is governed: invite them to self-manage, invite AND keep managing on
  // their behalf, or manage on their behalf only (no invite). Plus the access level the invitee
  // agrees to when they accept (Basic by default; they confirm or decline on the consent screen).
  const [mgmtMode, setMgmtMode] = useState<'invite' | 'both' | 'onbehalf'>('invite');
  const [mgmtLevel, setMgmtLevel] = useState<'basic' | 'full'>('basic');
  // Add-mode relationship picker.
  const [flow, setFlow] = useState<AddFlow>('immediate');
  const [relChoice, setRelChoice] = useState('');
  const [relatedTo, setRelatedTo] = useState('');
  const [members, setMembers] = useState<{ personId: string; name: string }[]>([]);
  // Default to a clean READ-ONLY view; the user clicks "Edit profile" to open the form. Adding a
  // new member always starts in edit (there's nothing to read yet).
  const [mode, setMode] = useState<'view' | 'edit'>('view');

  const load = useCallback(async () => {
    if (!apiEnabled()) { setLoading(false); return; }
    setLoading(true);
    try {
      const m = await api.profile.me();
      setCircleId(m.circleId ?? '');
      if (addMode) {
        if (m.circleId) {
          const mem = await api.family.members(m.circleId);
          setMembers(mem.map((x) => ({ personId: x.personId, name: x.name || x.personId })));
        }
        setLoading(false);
        return;
      }
      const target = personId ? await api.profile.person(personId) : m.person;
      if (!target) { setLoading(false); return; }
      setAccess(personId && (target as { access?: 'full' | 'basic' }).access === 'basic' ? 'basic' : 'full');
      const tg = target as { permissions?: CrudGrant; sensitivePermissions?: CrudGrant; permissionRule?: string };
      setPerms({ ...(tg.permissions ? { permissions: tg.permissions } : {}), ...(tg.sensitivePermissions ? { sensitive: tg.sensitivePermissions } : {}), ...(tg.permissionRule ? { rule: tg.permissionRule } : {}) });
      setMemberHasAccount(!!(target as { hasAccount?: boolean }).hasAccount);
      setMemberMinor(!!(target as { minor?: boolean }).minor);
      setTargetId(target.id);
      setProfileRef(target.profileRef ?? '');
      setAccountRef(personId ? '' : (m.user.accountRef ?? ''));
      const a = (target.attributes ?? {}) as Record<string, unknown>;
      setValues({
        displayName: target.displayName ?? '', legalFirstName: target.legalFirstName ?? '', surname: target.surname ?? '',
        maritalName: target.maritalName ?? '', dob: String(a.dob ?? ''), gender: String(a.gender ?? ''),
        preferredLanguage: String(a.preferredLanguage ?? ''), countryOfResidence: String(a.countryOfResidence ?? ''),
      });
      setMemberProfiles(Array.isArray(a.countryProfiles) ? (a.countryProfiles as RegionCode[]) : []);
      setPhoto(String(a.photo ?? ''));
      setContacts(Array.isArray(a.contacts) ? (a.contacts as ContactPoint[]) : []);
      setPermanentAddr(String(a.permanentAddress ?? ''));
      setResidentialAddr(String(a.residentialAddress ?? ''));
      setPhotos(Array.isArray(a.photos) ? (a.photos as AudiencePhoto[]) : []);
      setMotherTongue(String(a.motherTongue ?? ''));
      setLanguages(Array.isArray(a.languages) ? (a.languages as KnownLanguage[]) : []);
    } catch { /* not signed in */ } finally { setLoading(false); }
  }, [personId, addMode]);
  useEffect(() => { void load(); }, [load]);

  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));
  // Selecting a country makes the form relevant to where the member lives: the address shape and
  // ID formats already follow `formCountry`; here we also surface that country's languages first
  // and default the preferred language + mother tongue to its main language (only when empty or
  // still the previous country's auto-default, so a value the user actually chose is never lost).
  const onCountryChange = (v: string) => {
    const priorPrimary = primaryLanguageFor(values.countryOfResidence);
    const nextPrimary = primaryLanguageFor(v);
    const replaceable = (cur: string) => !cur || cur === priorPrimary;
    setValues((s) => ({ ...s, countryOfResidence: v, preferredLanguage: replaceable(s.preferredLanguage) ? nextPrimary : s.preferredLanguage }));
    setMotherTongue((mt) => (replaceable(mt) ? nextPrimary : mt));
  };
  const addContact = (kind: string) => setContacts((c) => [...c, { id: cid(), kind, value: '' }]);
  const setContact = (id: string, patch: Partial<ContactPoint>) => setContacts((c) => c.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const removeContact = (id: string) => setContacts((c) => c.filter((x) => x.id !== id));
  const addPhoto = () => setPhotos((p) => [...p, { id: cid(), audienceScope: 'family', url: '' }]);
  const setPhotoRow = (id: string, patch: Partial<AudiencePhoto>) => setPhotos((p) => p.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const removePhotoRow = (id: string) => setPhotos((p) => p.filter((x) => x.id !== id));
  const addLanguage = () => setLanguages((l) => [...l, { id: cid(), language: '', fluency: 'Fluent' }]);
  const setLanguageRow = (id: string, patch: Partial<KnownLanguage>) => setLanguages((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const removeLanguageRow = (id: string) => setLanguages((l) => l.filter((x) => x.id !== id));

  const isSelf = !personId && !addMode;
  const phonePicker = typeof navigator !== 'undefined' && 'contacts' in navigator;

  // Import contacts from a connected email account (production OAuth) — own profile only.
  const importFromEmail = async () => {
    if (!apiEnabled()) return;
    try {
      const providers = await api.connect.providers();
      const configured = providers.filter((p) => p.configured);
      if (configured.length === 0) { setMsg('Email import isn’t configured yet — add Google/Microsoft OAuth credentials to enable it.'); return; }
      const connected = configured.find((p) => p.connected);
      if (connected) {
        const r = await api.connect.importContacts(connected.id);
        const tail = r.remaining > 0 ? ` (${r.remaining} more — import again)` : '';
        setMsg(`Imported into Contacts: ${r.added} new, ${r.linked} already known${tail}. Open Contacts → People.`);
        return;
      }
      const { url } = await api.connect.start(configured[0]!.id);
      window.location.href = url;
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not import from email.'); }
  };

  useEffect(() => {
    if (!isSelf || !apiEnabled() || typeof window === 'undefined') return;
    const m = /[?&]connect=ok:(google|microsoft)/.exec(window.location.search);
    if (!m) return;
    const provider = m[1]!;
    window.history.replaceState({}, '', window.location.pathname);
    void api.connect.importContacts(provider).then((r) => setMsg(`Imported into Contacts: ${r.added} new, ${r.linked} already known. Open Contacts → People.`)).catch(() => undefined);
  }, [isSelf]);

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
    } catch { /* cancelled / unsupported */ }
  };

  const attributesPayload = () => ({
    dob: values.dob, gender: values.gender, preferredLanguage: values.preferredLanguage, countryOfResidence: values.countryOfResidence, photo,
    contacts: contacts.filter((c) => c.value.trim()),
    permanentAddress: permanentAddr, residentialAddress: residentialAddr,
    photos: photos.filter((p) => p.url), motherTongue,
    languages: languages.filter((l) => l.language.trim()),
  });

  const saveSelfOrMember = async () => {
    if (!targetId || saving) return;
    setSaving(true); setMsg('');
    try {
      const res = await api.profile.update(targetId, {
        displayName: values.displayName, legalFirstName: values.legalFirstName, surname: values.surname, maritalName: values.maritalName,
        attributes: attributesPayload(),
      });
      setMsg(res?.duplicateWarning ? `Saved. ${res.duplicateWarning}` : 'Saved.');
      setMode('view'); // back to the clean read-only view after saving
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not save.'); } finally { setSaving(false); }
  };

  // Surface a validation problem unmissably: message + scroll to the relationship picker at the top.
  const failAdd = (text: string) => { setMsg(text); if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const saveAdd = async () => {
    if (saving) return;
    const name = values.displayName.trim() || `${values.legalFirstName ?? ''} ${values.surname ?? ''}`.trim();
    if (!name) { failAdd('Enter a name — Display name, or Legal first name + Surname.'); return; }
    if (!circleId) { failAdd('Couldn’t load your family circle — please reload the page and try again.'); return; }
    const body: AddRelativeInput = { flow, name };
    // Store the member's record in their residency cell (e.g. India-resident parent -> IN).
    const memberRegion = COUNTRY_REGION[values.countryOfResidence];
    if (memberRegion) body.region = memberRegion;
    const emails = contacts.filter((c) => c.kind.toLowerCase().includes('email') && c.value.trim()).map((c) => c.value.trim());
    const phones = contacts.filter((c) => !c.kind.toLowerCase().includes('email') && c.value.trim()).map((c) => c.value.trim());
    if (emails.length) body.emails = emails;
    if (phones.length) body.phones = phones;
    if (values.dob) body.dob = values.dob;
    if (flow === 'immediate') {
      const m = IMMEDIATE[relChoice];
      if (!m) { failAdd('Choose how they’re related (the “How are they related?” picker at the top).'); return; }
      body.relationshipType = m.type; body.gender = m.gender;
    } else if (flow === 'extended') {
      const t = EXTENDED[relChoice];
      const rel = members.find((x) => x.name === relatedTo)?.personId;
      if (!t || !rel) { failAdd('Pick the existing relative and the direct relationship (top of the page).'); return; }
      body.relationshipType = t; body.relatedToPersonId = rel;
      if (values.gender) body.gender = genderCode(values.gender);
    } else {
      if (!relChoice) { failAdd('Pick the type of connection (top of the page).'); return; }
      body.socialLabel = relChoice;
      if (values.gender) body.gender = genderCode(values.gender);
    }
    setSaving(true); setMsg('Adding…');
    try {
      const r = await api.family.addRelative(circleId, body);
      // Save the FULL profile (legal names, addresses, languages, photo…) onto the new/linked person.
      await api.profile.update(r.personId, {
        legalFirstName: values.legalFirstName, surname: values.surname, maritalName: values.maritalName,
        attributes: attributesPayload(),
      });
      setMsg('Added — opening their profile…');
      router.push(`/app/family/${r.personId}`);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : 'Could not add this person.');
    } finally {
      setSaving(false);
    }
  };

  const [disconnecting, setDisconnecting] = useState(false);
  // Disconnect a relationship — removes them from your family roster and the relationship link,
  // but KEEPS their profile + documents. You can add the same relationship again later.
  const disconnectMember = async () => {
    if (!circleId || !personId || disconnecting) return;
    if (typeof window !== 'undefined' && !window.confirm(`Remove ${values.displayName || 'this person'} from your family?\n\nThis only disconnects the relationship — their profile and documents are kept. You can add the same relationship again later.`)) return;
    setDisconnecting(true);
    try { await api.family.disconnect(circleId, personId); router.push('/app/family'); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not remove this person.'); setDisconnecting(false); }
  };

  // Apply the chosen management arrangement. "On behalf only" records the arrangement and creates no
  // link. "Invite"/"Invite + on behalf" reserve the account at the chosen access level (prevents
  // duplicates / routes a link-request if they already have an account) and create the claim link
  // the recipient accepts — they confirm or decline the access level on the consent screen.
  const applyManagement = async () => {
    if (!circleId || !personId || inviting) return;
    setInviting(true); setMsg('');
    try {
      // Persist the arrangement on the member's profile so it's auditable and shown on return.
      await api.profile.update(personId, { attributes: { management: { mode: mgmtMode, shareLevel: mgmtLevel } } });
      if (mgmtMode === 'onbehalf') {
        setMsg(`You’ll manage ${values.displayName || 'their'} record on their behalf. No invitation sent — you can invite them to self-manage anytime.`);
        return;
      }
      // Reserve the account / prevent duplicates at the agreed access level.
      const prov = await api.family.provisionAccount(circleId, personId, mgmtLevel);
      if (prov.status === 'link_requested') {
        setMsg(`${values.displayName || 'They'} already have an Anvaya account — we’ve sent them a request to accept and connect (no duplicate account is created).`);
        return;
      }
      const r = await api.family.invite(circleId, personId);
      setInviteLink(typeof window !== 'undefined' ? window.location.origin + r.claimPath : r.claimPath);
      if (r.emailed && 'to' in r.emailed) setMsg(`Invitation emailed to ${r.emailed.to}${r.emailed.via ? ` via ${r.emailed.via}` : ''}.`);
      else if (r.emailed && 'error' in r.emailed) setMsg(`Link created — couldn’t email it (${r.emailed.error}). Copy and share it below.`);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : 'Could not apply this arrangement.');
    } finally { setInviting(false); }
  };

  const initial = (values.displayName || 'A').slice(0, 1).toUpperCase();
  const uiLocale = localeForLanguage(values.preferredLanguage);
  // Languages relevant to the selected country, surfaced first in every language picker.
  const langOptions = languagesForCountry(values.countryOfResidence);
  // The selected country of residence drives the form's JURISDICTION (address shape, ID types,
  // formats). Only supported jurisdictions map; others fall back to your account's region.
  const formCountry: RegionCode = COUNTRY_REGION[values.countryOfResidence] ?? (region as RegionCode);
  const title = addMode ? 'Add a family member' : personId ? (values.displayName || 'Family member') : 'My profile';
  // Server-authoritative CRUD grant (Stage C). When the server returns a grant, the edit UI follows
  // it (a viewer of a self-managed adult, or a 12+ minor on their own profile, is view-only even with
  // 'full' visibility). Self via /me carries no grant ⇒ keep the prior behaviour (editable).
  const canEdit = addMode ? true : perms.permissions ? perms.permissions.edit : access === 'full';
  const canEditSensitive = perms.sensitive ? perms.sensitive.edit : canEdit;
  const isReadOnly = !addMode && !canEdit;
  // Show the editable form only when adding, or when the user has chosen to edit. Otherwise the
  // calm read-only card view is the default.
  const isEditing = addMode || mode === 'edit';
  // The profile's OWN country (from its region-prefixed profileRef, e.g. US-…), not the account
  // region — so a US-resident member in a UK family shows "Profile ID (US)".
  const profileRegion = ((profileRef.split('-')[0] || formCountry) as RegionCode);
  const relOptions = flow === 'immediate' ? Object.keys(IMMEDIATE) : flow === 'extended' ? Object.keys(EXTENDED) : SOCIAL_LABELS;

  return (
    <div>
      {(personId || addMode) && (
        <button type="button" className="anv-btn" style={{ marginBottom: 12 }} onClick={() => router.push('/app/family')}>
          <Icon name="close" size={13} /> Back to family
        </button>
      )}
      {/* Your country profiles (My UK · My India …) — switch or add a new in-country profile. Self only. */}
      {isSelf && <CountryProfileBar />}
      {/* Sleek profile hero — gradient banner + avatar + identity chips. */}
      <div className="anv-card" style={{ padding: 0, marginBottom: 18, overflow: 'hidden', border: '1px solid var(--fam-line)', borderRadius: 16 }}>
        <div style={{ height: 72, background: 'linear-gradient(120deg,#0A6CE0 0%,#6366F1 55%,#8B5CF6 100%)' }} />
        <div style={{ padding: '0 22px 20px', display: 'flex', gap: 18, alignItems: 'flex-end', marginTop: -38, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <div style={{ width: 80, height: 80, borderRadius: '50%', overflow: 'hidden', border: '4px solid #fff', background: '#EEF2FF', display: 'grid', placeItems: 'center', boxShadow: '0 4px 14px rgba(16,24,40,.16)' }}>
              {photo ? <img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: 32, fontWeight: 800, color: '#6366F1' }}>{initial}</span>}
            </div>
            {canEdit && !isEditing && (
              <button type="button" onClick={() => setMode('edit')} aria-label="Change photo" title="Change photo"
                style={{ position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: '50%', border: '2px solid #fff', background: '#4F46E5', display: 'grid', placeItems: 'center', cursor: 'pointer', boxShadow: '0 2px 6px rgba(16,24,40,.2)' }}>
                <Icon name="camera" size={14} color="#fff" />
              </button>
            )}
          </div>
          <div style={{ flex: 1, minWidth: 220, paddingBottom: 2 }}>
            <h1 style={{ margin: 0, fontSize: 23, fontWeight: 800, color: '#101828', letterSpacing: '-0.01em' }}>{title}</h1>
            <p style={{ margin: '3px 0 0', fontSize: 13, color: '#667085' }}>{addMode ? 'Choose how they’re related, then capture their details — one complete profile for everyone.' : personId ? 'Family member profile — the same record as your own.' : 'Your name, photo and contact details.'}</p>
            {(accountRef || profileRef) && (
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                {profileRef && <span style={{ fontSize: 11.5, fontWeight: 600, color: '#3538CD', background: '#EEF4FF', border: '1px solid #D9E2FE', borderRadius: 999, padding: '3px 10px' }}>Profile ID ({profileRegion}) · {profileRef}</span>}
                {accountRef && <span style={{ fontSize: 11.5, fontWeight: 600, color: '#475467', background: '#F2F4F7', border: '1px solid #E4E7EC', borderRadius: 999, padding: '3px 10px' }}>{accountRef}</span>}
              </div>
            )}
          </div>
        </div>
      </div>

      {!apiEnabled() ? (
        <div className="anv-card" style={{ padding: 18 }}>Sign in with the live app to use profiles.</div>
      ) : loading ? (
        <div className="anv-card" style={{ padding: 18 }}>Loading…</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {isReadOnly && (
            <div className="anv-card" style={{ padding: '14px 16px', display: 'flex', gap: 10, alignItems: 'flex-start', background: '#FFF8EB', border: '1px solid #F5D9A8' }}>
              <Icon name="lock" size={16} color="#9A6700" />
              <div style={{ fontSize: 13, color: '#7A5700' }}>
                <strong>Limited view.</strong> {values.displayName || 'This person'} controls who sees their personal details. You can see their name and relationship; their contacts, address, date of birth and other details stay private unless they share them. (Full access applies to a guardian of a child under 18.)
              </div>
            </div>
          )}
          {addMode && (
            <section className="anv-card" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 13.5, fontWeight: 700, color: '#1F2A3D' }}>How are they related?</h3>
              <div style={{ marginBottom: 12 }}>
                <SegmentedControl options={FLOW_OPTS} value={flow} onChange={(v) => { setFlow(v as AddFlow); setRelChoice(''); }} ariaLabel="Add flow" />
              </div>
              <div className="anv-field-grid">
                {flow === 'extended' && (
                  <LibraryField field={{ key: 'relatedTo', label: 'Related to (existing relative)', type: 'select', options: members.map((m) => m.name) }} country={formCountry} locale={uiLocale} value={relatedTo} onChange={setRelatedTo} />
                )}
                <LibraryField field={{ key: 'relChoice', label: flow === 'social' ? 'Type of connection' : flow === 'immediate' ? 'Relationship to you' : 'Direct relationship', type: 'select', options: relOptions }} country={formCountry} locale={uiLocale} value={relChoice} onChange={setRelChoice} />
                <LibraryField field={COUNTRY_FIELD} country={formCountry} locale={uiLocale} value={values.countryOfResidence ?? ''} onChange={onCountryChange} />
              </div>
              <p style={{ margin: '10px 0 0', fontSize: 12.5, color: '#667085', lineHeight: 1.5 }}>
                Country of residence sets which country’s rules apply to their address and documents — e.g. a parent living in India gets Indian address and ID formats. Their record is created in that country’s region; you still manage it.
              </p>
            </section>
          )}

          {!isEditing && (
            <ProfileReadOnly
              data={{ values, contacts, permanentAddr, residentialAddr, motherTongue, languages, photos: photos.filter((p) => p.url).map((p) => ({ id: p.id, audience: AUDIENCE_LABEL[p.audienceScope], url: p.url })) }}
              onEdit={() => setMode('edit')}
              canEdit={canEdit}
            />
          )}

          {isEditing && (<>
          <section className="anv-card" style={{ padding: 20 }}>
            <div style={{ marginBottom: 16 }}>
              <LibraryField field={PHOTO_FIELD} country={formCountry} locale={uiLocale} value={photo} onChange={setPhoto} />
            </div>
            {CATEGORY_ORDER.filter((cat) => FIELDS.some((f) => (f.field.category ?? 'primary') === cat)).map((cat) => (
              <div key={cat} style={{ marginBottom: 8 }}>
                <h3 style={{ margin: '0 0 12px', fontSize: 13.5, fontWeight: 700, color: '#1F2A3D' }}>{CATEGORY_LABEL[cat]}</h3>
                <div className="anv-field-grid">
                  {FIELDS.filter((f) => (f.field.category ?? 'primary') === cat)
                    .filter((f) => !(addMode && f.field.key === 'countryOfResidence'))
                    .map(({ field }) => (
                    <div key={field.key}>
                      <LibraryField
                        field={field.key === 'preferredLanguage' ? { ...field, options: langOptions } : field}
                        country={formCountry} locale={uiLocale} value={values[field.key] ?? ''}
                        onChange={field.key === 'countryOfResidence' ? onCountryChange : (v) => set(field.key, v)} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>

          <section className="anv-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#1F2A3D', flex: 1 }}>Contact points</h3>
              <button type="button" className="anv-btn" onClick={() => addContact('Mobile')}><Icon name="add" size={14} /> Phone</button>
              <button type="button" className="anv-btn" onClick={() => addContact('Personal email')}><Icon name="add" size={14} /> Email</button>
              {isSelf && phonePicker && <button type="button" className="anv-btn" onClick={importFromPhone}><Icon name="phone" size={14} /> Import from phone</button>}
              {isSelf && <button type="button" className="anv-btn" onClick={importFromEmail}><Icon name="mail" size={14} /> Import from email account</button>}
            </div>
            {contacts.length === 0 ? (
              <p style={{ fontSize: 12.5, color: '#8A94A6', margin: 0 }}>No contact points yet — add a phone or email.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {contacts.map((c) => (
                  <div key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div style={{ width: 170 }}><LibraryField field={CONTACT_KIND_FIELD} country={formCountry} locale={uiLocale} value={c.kind} onChange={(v) => setContact(c.id, { kind: v })} /></div>
                    <div style={{ flex: 1 }}><LibraryField field={c.kind.toLowerCase().includes('email') ? CONTACT_EMAIL_FIELD : CONTACT_PHONE_FIELD} country={formCountry} locale={uiLocale} value={c.value} onChange={(v) => setContact(c.id, { value: v })} /></div>
                    <button type="button" className="anv-btn" onClick={() => removeContact(c.id)} aria-label="Remove"><Icon name="close" size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="anv-card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 4px', fontSize: 13.5, fontWeight: 700, color: '#1F2A3D' }}>Addresses</h3>
            <p style={{ margin: '0 0 14px', fontSize: 12.5, color: '#667085' }}>Permanent address and where they currently live (if different). Search and select — verified and stored as one record.</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                {permanentAddr.trim() && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
                    <button type="button" className="anv-btn" onClick={() => { setPermanentAddr(''); setPermNonce((n) => n + 1); }}><Icon name="close" size={12} /> Clear</button>
                  </div>
                )}
                <LibraryField key={`perm-${permNonce}`} field={PERMANENT_ADDR_FIELD} country={formCountry} locale={uiLocale} value={permanentAddr} onChange={setPermanentAddr} />
              </div>
              <div>
                {(residentialAddr.trim() || (permanentAddr.trim() && permanentAddr !== residentialAddr)) && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 6 }}>
                    {permanentAddr.trim() && permanentAddr !== residentialAddr && (
                      <button type="button" className="anv-btn" onClick={() => { setResidentialAddr(permanentAddr); setResNonce((n) => n + 1); }}><Icon name="check" size={12} /> Same as permanent</button>
                    )}
                    {residentialAddr.trim() && (
                      <button type="button" className="anv-btn" onClick={() => { setResidentialAddr(''); setResNonce((n) => n + 1); }}><Icon name="close" size={12} /> Clear</button>
                    )}
                  </div>
                )}
                <LibraryField key={`res-${resNonce}`} field={RESIDENTIAL_ADDR_FIELD} country={formCountry} locale={uiLocale} value={residentialAddr} onChange={setResidentialAddr} />
              </div>
            </div>
          </section>

          <section className="anv-card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 4px', fontSize: 13.5, fontWeight: 700, color: '#1F2A3D' }}>Languages</h3>
            <div style={{ maxWidth: 360, marginBottom: 16 }}>
              <LibraryField field={{ ...MOTHER_TONGUE_FIELD, options: langOptions }} country={formCountry} locale={uiLocale} value={motherTongue} onChange={setMotherTongue} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
              <h4 style={{ margin: 0, fontSize: 12.5, fontWeight: 700, color: '#1F2A3D', flex: 1 }}>Known languages</h4>
              <button type="button" className="anv-btn" onClick={addLanguage}><Icon name="add" size={14} /> Add a language</button>
            </div>
            {languages.length === 0 ? (
              <p style={{ fontSize: 12.5, color: '#8A94A6', margin: 0 }}>No languages added yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {languages.map((l) => (
                  <div key={l.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div style={{ flex: 1 }}><LibraryField field={{ ...KNOWN_LANGUAGE_FIELD, options: langOptions }} country={formCountry} locale={uiLocale} value={l.language} onChange={(v) => setLanguageRow(l.id, { language: v })} /></div>
                    <div style={{ width: 200 }}><LibraryField field={FLUENCY_FIELD} country={formCountry} locale={uiLocale} value={l.fluency} onChange={(v) => setLanguageRow(l.id, { fluency: v })} /></div>
                    <button type="button" className="anv-btn" onClick={() => removeLanguageRow(l.id)} aria-label="Remove"><Icon name="close" size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="anv-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#1F2A3D', flex: 1 }}>Photos — who sees which</h3>
              <button type="button" className="anv-btn" onClick={addPhoto}><Icon name="add" size={14} /> Add a photo</button>
            </div>
            {photos.length === 0 ? (
              <p style={{ fontSize: 12.5, color: '#8A94A6', margin: 0 }}>No audience-specific photos — everyone sees the main photo.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {photos.map((p) => (
                  <div key={p.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap', borderTop: '1px solid var(--fam-line)', paddingTop: 14 }}>
                    <div style={{ width: 220 }}><LibraryField field={PHOTO_AUDIENCE_FIELD} country={formCountry} locale={uiLocale} value={AUDIENCE_LABEL[p.audienceScope]} onChange={(v) => setPhotoRow(p.id, { audienceScope: audienceFromLabel(v) })} /></div>
                    <div style={{ flex: 1, minWidth: 220 }}><LibraryField field={AUDIENCE_PHOTO_FIELD} country={formCountry} locale={uiLocale} value={p.url} onChange={(v) => setPhotoRow(p.id, { url: v })} /></div>
                    <button type="button" className="anv-btn" onClick={() => removePhotoRow(p.id)} aria-label="Remove"><Icon name="close" size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* A minor is guardian-managed — no self-management invite until the age of majority. */}
          {personId && !addMode && access === 'full' && !memberHasAccount && memberMinor && (
            <section className="anv-card" style={{ padding: '14px 16px', display: 'flex', gap: 10, alignItems: 'flex-start', background: '#FFF8EB', border: '1px solid #F5D9A8' }}>
              <Icon name="lock" size={16} color="#9A6700" />
              <div style={{ fontSize: 13, color: '#7A5700' }}>
                <strong>Guardian-managed (under 18).</strong> {values.displayName || 'This person'} is a minor, so you manage their record. When they reach the age of majority you’ll be able to invite them to manage it themselves (with an emancipation/handover).
              </div>
            </section>
          )}

          {/* Manage a MANAGED ADULT (no login of their own): invite to self-manage, invite + on-behalf,
              or on-behalf-only — with the access level the invitee agrees to on the consent screen. */}
          {personId && !addMode && access === 'full' && !memberHasAccount && !memberMinor && (
            <section className="anv-card" style={{ padding: 20, background: '#F5F8FF', border: '1px solid #D6E4FF' }}>
              <h3 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: '#1F2A3D' }}>How should {values.displayName || 'they'} be managed?</h3>
              <p style={{ margin: '0 0 14px', fontSize: 13, color: '#475467', lineHeight: 1.5 }}>
                They don’t have their own Anvaya account yet. Choose whether to invite them to self-manage, keep managing on their behalf, or both. (One real person = one account; the link never duplicates them.)
              </p>
              {!inviteLink ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: '#3538CD', marginBottom: 6 }}>Management</div>
                    <SegmentedControl
                      options={[{ value: 'invite', label: 'Invite to self-manage' }, { value: 'both', label: 'Invite + on behalf' }, { value: 'onbehalf', label: 'On behalf of only' }]}
                      value={mgmtMode} onChange={(v) => setMgmtMode(v as 'invite' | 'both' | 'onbehalf')} ariaLabel="Management mode" />
                    <p style={{ margin: '6px 0 0', fontSize: 12, color: '#667085', lineHeight: 1.45 }}>
                      {mgmtMode === 'invite' ? 'They’ll be invited to claim and control their own profile; your family link stays.'
                        : mgmtMode === 'both' ? 'They’re invited to self-manage, and you keep managing on their behalf until they take over.'
                        : 'You’ll manage their record on their behalf. No invitation is sent now — you can invite them anytime.'}
                    </p>
                  </div>
                  {mgmtMode !== 'onbehalf' && (
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#3538CD', marginBottom: 6 }}>Access level they agree to</div>
                      <SegmentedControl
                        options={[{ value: 'basic', label: 'Basic' }, { value: 'full', label: 'Full' }]}
                        value={mgmtLevel} onChange={(v) => setMgmtLevel(v as 'basic' | 'full')} ariaLabel="Access level" />
                      <p style={{ margin: '6px 0 0', fontSize: 12, color: '#667085', lineHeight: 1.45 }}>
                        {mgmtLevel === 'full' ? 'They’ll be asked to share their full profile (contacts, address, languages…).' : 'Name and relationship only to start — they can share more later.'} They confirm or decline this when they accept.
                      </p>
                    </div>
                  )}
                  <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', alignSelf: 'flex-start' }} onClick={applyManagement} disabled={inviting}>
                    <Icon name={mgmtMode === 'onbehalf' ? 'check' : 'share'} size={15} color="#fff" /> {inviting ? 'Applying…' : mgmtMode === 'onbehalf' ? 'Confirm on-behalf management' : 'Create invitation link'}
                  </button>
                </div>
              ) : (
                <div>
                  <p style={{ margin: '0 0 8px', fontSize: 12.5, color: '#475467' }}>Share this one-time link with them (valid 7 days). They’ll review what’s shared and confirm the <b>{mgmtLevel === 'full' ? 'Full' : 'Basic'}</b> access level before connecting.</p>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <code style={{ flex: 1, minWidth: 240, fontSize: 12, background: '#fff', border: '1px solid #D6E4FF', borderRadius: 8, padding: '8px 10px', wordBreak: 'break-all' }}>{inviteLink}</code>
                    <button type="button" className="anv-btn" onClick={() => { if (typeof navigator !== 'undefined' && navigator.clipboard) void navigator.clipboard.writeText(inviteLink); setMsg('Invitation link copied.'); }}>
                      <Icon name="paperclip" size={14} /> Copy
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
          </>)}

          {/* "Also known as" — scoped to THIS person (the member, or yourself); never the viewer's.
              Shown in BOTH view (read-only) and edit modes so the alternate names + "who sees what"
              are visible on the read-only profile too. */}
          {!addMode && !isReadOnly && <AlsoKnownAs personId={personId} editing={isEditing} />}

          {/* Country profiles — each country (India / UK…) holds the full category tree (Identity →
              Passport/licence, Address, Finance, Health…). Replaces the old flat documents list. */}
          {personId && !addMode && access === 'full' && targetId && (
            <CountryProfiles personId={targetId} personName={values.displayName} homeRegion={formCountry} profiles={memberProfiles} canEdit={canEdit} canEditSensitive={canEditSensitive} />
          )}

          {/* Access & permissions — transparent, server-decided "who can do what" on this profile. */}
          {personId && !addMode && perms.permissions && (
            <section className="anv-card" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <Icon name="shield-check" size={16} color="#3538CD" />
                <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#1F2A3D' }}>Access &amp; permissions</h3>
              </div>
              {perms.rule && <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#667085', lineHeight: 1.5 }}>{perms.rule}</p>}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {([['view', 'View'], ['create', 'Add'], ['edit', 'Edit'], ['delete', 'Delete']] as const).map(([k, lbl]) => {
                  const on = perms.permissions![k];
                  return (
                    <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, borderRadius: 999, padding: '3px 11px', color: on ? '#067647' : '#98A2B3', background: on ? '#ECFDF3' : '#F2F4F7', border: `1px solid ${on ? '#A6F4C5' : '#E4E7EC'}` }}>
                      <Icon name={on ? 'check' : 'lock'} size={12} color={on ? '#067647' : '#98A2B3'} /> {lbl}
                    </span>
                  );
                })}
              </div>
              {perms.sensitive && (perms.sensitive.view !== perms.permissions.view || perms.sensitive.edit !== perms.permissions.edit) && (
                <p style={{ margin: '12px 0 0', fontSize: 12, color: '#667085', lineHeight: 1.5 }}>
                  <b>Sensitive records</b> (national IDs, documents, finance, health){perms.sensitive.view ? perms.sensitive.edit ? '' : ' are view-only' : ' are hidden'} for you{perms.sensitive.view && !perms.sensitive.edit ? ' — they can only be changed by the person themselves or their guardian.' : '.'}
                </p>
              )}
            </section>
          )}

          {/* Disconnect relationship — keeps the profile + documents; re-addable later. Manager only. */}
          {personId && !addMode && canEdit && isEditing && (
            <section className="anv-card" style={{ padding: 20, border: '1px solid #FECDCA', background: '#FFFBFA' }}>
              <h3 style={{ margin: '0 0 4px', fontSize: 13.5, fontWeight: 700, color: '#B42318' }}>Remove from family</h3>
              <p style={{ margin: '0 0 14px', fontSize: 12.5, color: '#7A271A', lineHeight: 1.5 }}>
                Disconnect this relationship. {values.displayName || 'This person'} is removed from your family roster and the relationship link is cleared — but their <b>profile and documents are kept</b>, and you can add the same relationship again later.
              </p>
              <button type="button" className="anv-btn" style={{ color: '#B42318', borderColor: '#FDA29B' }} onClick={disconnectMember} disabled={disconnecting}>
                <Icon name="close" size={14} color="#B42318" /> {disconnecting ? 'Removing…' : 'Remove from family'}
              </button>
            </section>
          )}

          {!isReadOnly && isEditing && (
            <div style={{ position: 'sticky', bottom: 14, display: 'flex', gap: 14, alignItems: 'center', padding: '12px 16px', borderRadius: 14, background: '#fff', border: '1px solid var(--fam-line)', boxShadow: '0 8px 24px rgba(16,24,40,.12)', zIndex: 5 }}>
              <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={addMode ? saveAdd : saveSelfOrMember} disabled={saving || (!addMode && !targetId)}>
                <Icon name="check" size={15} color="#fff" /> {saving ? 'Saving…' : addMode ? 'Add to family' : 'Save profile'}
              </button>
              {!addMode && <button type="button" className="anv-btn" onClick={() => { setMode('view'); setMsg(''); }} disabled={saving}>Done</button>}
              {msg && <span style={{ fontSize: 12.5, fontWeight: 500, color: msg.startsWith('Saved') ? '#067647' : '#475467' }}>{msg}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
