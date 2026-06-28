'use client';

// The reusable, mobile-first CREATE flow — a short 3-step guided start, then progressive
// enrichment on the profile. Country comes FIRST (it drives phone, address and ID formats):
//   1. Who      — country of RESIDENCE (where they live) + country of ORIGIN / nationality
//                 (defaults to residence; if different we add a second country profile and the
//                 passport comes from the origin), then relationship + name + date of birth.
//   2. Contact  — email / mobile (both optional) + whether to create their account and how it's
//                 managed (self-manage / on their behalf / both). Duplicate accounts are prevented.
//   3. Address  — current residential address, in the residence country's format.
// On create it lands on the new person's profile (country tabs → category tree) to enrich.

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, SegmentedControl } from '@anvaya/ui-web';
import type { RegionCode } from '@anvaya/contracts';
import { api, apiEnabled, ApiError, type AddFlow, type AddRelativeInput } from '@/lib/api';
import { LibraryField, LibraryCheckbox } from './LibraryField';
import type { RecordField } from '@/lib/record-fields';
import { IMMEDIATE, EXTENDED, SOCIAL_LABELS, FLOW_OPTS, COUNTRIES, ALL_RELATIONSHIPS } from '@/lib/family-relationships';
import { useOnboarding } from '@/context/onboarding';
import { LegalConsent } from './LegalConsent';
import { EMPTY_CONSENT, legalConsentComplete, type LegalConsentState } from '@/lib/legal';

type FlowTab = AddFlow | 'all';

// Hosted countries get their own region cell; others fall back to the account region for storage.
const COUNTRY_REGION: Record<string, RegionCode> = { India: 'IN', 'United Kingdom': 'UK', 'United States': 'US' };
const REGION_TO_COUNTRY: Record<RegionCode, string> = { IN: 'India', UK: 'United Kingdom', US: 'United States' };
const RESIDENCE_FIELD: RecordField = { key: 'residenceCountry', label: 'Country of residence', type: 'select', options: COUNTRIES };
const ORIGIN_FIELD: RecordField = { key: 'originCountry', label: 'Country of origin / nationality', type: 'select', options: COUNTRIES };

const MEMBER_STEPS = ['Who', 'Contact', 'Address'] as const;
const ACCOUNT_STEPS = ['You', 'Contact', 'Address', 'Secure'] as const;
const SIGNUP_LOCALE: Record<string, string> = { IN: 'en-IN', UK: 'en-GB', US: 'en-US' };

const DISPLAY_NAME_FIELD: RecordField = { key: 'displayName', label: 'Display name', info: 'The name shown across Anvaya.' };
const LEGAL_FIRST_FIELD: RecordField = { key: 'legalFirstName', label: 'Legal first name(s)', info: 'Given name(s) exactly as on official documents.' };
const SURNAME_FIELD: RecordField = { key: 'surname', label: 'Surname', info: 'Family / last name as on official documents.' };
const DOB_FIELD: RecordField = { key: 'dob', label: 'Date of birth', type: 'date', securityLevel: 'confidential', controlOptions: { calendar: true }, info: 'Used with the legal name to check this person isn’t already in your family, and to apply the right rules (adult vs under-18).' };
const EMAIL_FIELD: RecordField = { key: 'email', label: 'Email (optional)', type: 'email', info: 'Not everyone has one. For an adult, an email (or mobile) is how we send their confirmation so they can accept and manage their own profile.' };
const PHONE_FIELD: RecordField = { key: 'phone', label: 'Mobile (optional)', type: 'phone', info: 'Uses the dialling format of their country of residence.' };
const ADDRESS_FIELD: RecordField = { key: 'residentialAddress', label: 'Home address', type: 'address', wide: true };
const PHOTO_FIELD: RecordField = { key: 'photo', label: 'Profile photo (optional)', type: 'image' };
const PASSWORD_FIELD: RecordField = { key: 'password', label: 'Password', type: 'password', info: 'At least 8 characters — you’ll sign in with this.' };
const CONFIRM_FIELD: RecordField = { key: 'confirmPassword', label: 'Confirm password', type: 'password', info: 'Re-enter the same password.' };

const POSTAL_NAME: Record<string, string> = { IN: 'PIN code', UK: 'postcode', US: 'ZIP code' };
// The address control stores a JSON value; it's "complete enough" to save once the core lines for
// its country are present (street + city + postcode, plus state for IN/US). Mirrors the per-country
// required fields the AddressControl renders, so the wizard blocks an incomplete address.
function addressComplete(json: string, code: string): boolean {
  if (!json || !json.trim()) return false;
  let a: Record<string, unknown> = {};
  try { a = json.trim().startsWith('{') ? (JSON.parse(json) as Record<string, unknown>) : {}; } catch { return false; }
  const has = (k: string) => typeof a[k] === 'string' && (a[k] as string).trim() !== '';
  const core = has('line1') && has('city') && has('postcode');
  return code === 'US' || code === 'IN' ? core && has('state') : core;
}

const cid = () => Math.random().toString(36).slice(2, 9);
// Derive the implied gender from the chosen relationship (Mother → Female, Father → Male, Grandmother
// → Female, Uncle → Male, …) so we don't ask again. Neutral relations (cousin, partner, guardian,
// ward, friend) leave it unset.
const FEMALE_REL = ['mother', 'sister', 'daughter', 'wife', 'aunt', 'niece', 'grandmother', 'granddaughter', 'co-sister', 'goddaughter', 'godmother', 'widow'];
const MALE_REL = ['father', 'brother', 'son', 'husband', 'uncle', 'nephew', 'grandfather', 'grandson', 'co-brother', 'godson', 'godfather'];
function genderLabelFor(rel: string): '' | 'Female' | 'Male' {
  const m = IMMEDIATE[rel];
  if (m) return m.gender === 'female' ? 'Female' : 'Male';
  const s = rel.toLowerCase();
  if (FEMALE_REL.some((k) => s.includes(k))) return 'Female';
  if (MALE_REL.some((k) => s.includes(k))) return 'Male';
  return '';
}

export function CreateMemberWizard({ mode = 'member' }: { mode?: 'member' | 'account' }) {
  const router = useRouter();
  const { register } = useOnboarding();
  // 'account' = first-time SIGNUP (your own account: no relationship, + a final password step);
  // 'member' = adding a family member. Same wizard, same fields — one streamlined flow.
  const isAccount = mode === 'account';
  const STEPS: readonly string[] = isAccount ? ACCOUNT_STEPS : MEMBER_STEPS;
  const [circleId, setCircleId] = useState('');
  const [members, setMembers] = useState<{ personId: string; name: string }[]>([]);

  const [step, setStep] = useState(0);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [consent, setConsent] = useState<LegalConsentState>(EMPTY_CONSENT);
  const [flow, setFlow] = useState<FlowTab>('immediate');
  const [relChoice, setRelChoice] = useState('');
  const [relatedTo, setRelatedTo] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [legalFirst, setLegalFirst] = useState('');
  const [surname, setSurname] = useState('');
  const [dob, setDob] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [accountRegion, setAccountRegion] = useState<RegionCode>('UK'); // fallback cell for unhosted countries
  const [homeCountry, setHomeCountry] = useState('United Kingdom');     // country of residence (any country)
  const [originCountry, setOriginCountry] = useState('United Kingdom'); // country of origin / nationality
  const [originSet, setOriginSet] = useState(false);      // has the user chosen origin explicitly?
  const [address, setAddress] = useState('');
  const [photo, setPhoto] = useState('');
  const [createAccount, setCreateAccount] = useState(true);
  const [mgmt, setMgmt] = useState<'self' | 'onbehalf' | 'both'>('both');
  const [existing, setExisting] = useState(false); // they already have an Anvaya account → light connect
  const [shareLevel, setShareLevel] = useState<'basic' | 'full'>('basic');
  const [callerSurname, setCallerSurname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdId, setCreatedId] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    if (!apiEnabled() || isAccount) return; // signup has no session yet
    api.me().then((m) => {
      if (m.circleId) setCircleId(m.circleId);
      if (m.region) setAccountRegion(m.region);
    }).catch(() => undefined);
    // Default the country to YOUR profile's country of residence (so the common case is pre-filled);
    // also grab your surname as a smart default for blood relatives who usually share it.
    api.profile.me().then((m) => {
      const person = m.person as { surname?: string; region?: RegionCode; attributes?: { countryOfResidence?: string } } | null;
      if (person?.surname) setCallerSurname(person.surname);
      const c = person?.attributes?.countryOfResidence || (person?.region ? REGION_TO_COUNTRY[person.region] : '');
      if (c) { setHomeCountry(c); setOriginCountry(c); }
    }).catch(() => undefined);
  }, [isAccount]);
  useEffect(() => { load(); }, [load]);
  // Pre-fill the surname for immediate blood relatives (father, mother, brother, sister, son,
  // daughter…) from yours — they usually share it. Editable, and never overwrites a typed value.
  const SHARES_SURNAME = new Set(['Father', 'Mother', 'Brother', 'Sister', 'Son', 'Daughter', 'Grandfather', 'Grandmother']);
  useEffect(() => {
    if ((flow === 'immediate' || flow === 'all') && relChoice && SHARES_SURNAME.has(relChoice) && callerSurname && !surname) setSurname(callerSurname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relChoice, flow, callerSurname]);
  useEffect(() => {
    if (!circleId) return;
    api.family.relatives(circleId).then((rs) => setMembers(rs.map((r) => ({ personId: r.personId, name: r.name })))).catch(() => undefined);
  }, [circleId]);

  // Any country is selectable; hosted countries (IN/UK/US) use their own cell, others fall back to
  // the account region for storage. Region drives phone/address/ID formats. Origin follows residence
  // until the user changes it.
  const regionOf = (country: string): RegionCode => COUNTRY_REGION[country] ?? accountRegion;
  const home = regionOf(homeCountry);
  const origin = regionOf(originCountry || homeCountry);
  const pickHome = (c: string) => { setHomeCountry(c); if (!originSet) setOriginCountry(c); };
  const pickOrigin = (c: string) => { setOriginCountry(c); setOriginSet(true); };
  const countries = [...new Set([home, origin])];

  const relOptions = flow === 'immediate' ? Object.keys(IMMEDIATE) : flow === 'extended' ? Object.keys(EXTENDED) : flow === 'all' ? ALL_RELATIONSHIPS : SOCIAL_LABELS;
  const name = displayName.trim() || `${legalFirst} ${surname}`.trim();
  const relValid = flow === 'immediate' ? !!IMMEDIATE[relChoice] : flow === 'extended' ? !!EXTENDED[relChoice] && !!relatedTo : !!relChoice;
  const step0Valid = !!name && relValid;
  // Age decides the model: an ADULT must consent (we email/text them an accept-link and check if
  // they already have an Anvaya account); an UNDER-18 is guardian-managed (no child consent).
  const ageYears = (() => { if (!dob) return null; const t = Date.parse(dob); if (Number.isNaN(t)) return null; return (Date.now() - t) / (365.25 * 86_400_000); })();
  const isMinor = ageYears !== null && ageYears < 18;
  const isAdult = ageYears !== null && ageYears >= 18;
  const hasContact = !!(email.trim() || phone.trim());

  // SIGNUP submit — create the account holder's own account, then enrich their profile with the
  // details captured in the wizard (legal name, DOB, address, photo). Reuses the same fields.
  const submitAccount = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const mob = phone.trim() || undefined;
      const preferredLanguage = SIGNUP_LOCALE[home] ?? 'en-GB';
      if (apiEnabled()) await api.signup({ displayName: name, email: email.trim(), password, region: home, preferredLanguage, ...(mob ? { mobile: mob } : {}) });
      register({ displayName: name, email: email.trim(), password, preferredLanguage, region: home, ...(mob ? { mobile: mob } : {}) });
      if (apiEnabled()) {
        try {
          const me = await api.profile.me();
          const pid = me.person?.id;
          if (pid) {
            const addressAttr = address.trim() ? { permanentAddress: address.trim(), residentialAddress: address.trim() } : {};
            await api.profile.update(pid, {
              ...(legalFirst.trim() ? { legalFirstName: legalFirst.trim() } : {}),
              ...(surname.trim() ? { surname: surname.trim() } : {}),
              attributes: { countryOfResidence: homeCountry, nationality: originCountry || homeCountry, countryProfiles: countries, ...(dob ? { dob } : {}), ...(photo ? { photo } : {}), ...addressAttr },
            });
          }
        } catch { /* profile enrichment is best-effort */ }
      }
      router.push('/app');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create your account. Please try again.');
      setBusy(false);
    }
  };

  const create = async () => {
    if (busy) return;
    if (isAccount) { void submitAccount(); return; }
    // In the light "already on Anvaya" path the name is optional — fall back to their email handle
    // (their real name comes from their own profile once they accept).
    const effectiveName = name || (existing && email.trim() ? (email.trim().split('@')[0] ?? '') : '');
    if (!effectiveName) { setStep(0); setError('Enter a name.'); return; }
    // Resolve the family circle. It's normally loaded on mount, but re-fetch here to cover a race
    // (submit before load finished) or a transient failure. A 401 means the session expired (e.g.
    // signed out / data reset) — tell the user to sign in again rather than a vague reload.
    let circle = circleId;
    if (!circle) {
      try { const m = await api.me(); circle = m.circleId ?? ''; if (circle) setCircleId(circle); }
      catch (e) {
        if (e instanceof ApiError && e.status === 401) { setError('Your session has expired — please sign in again.'); return; }
      }
    }
    if (!circle) { setError('Couldn’t load your family — please reload, or sign out and sign in again.'); return; }
    // "All relationships" is a UI convenience: an immediate pick maps to its atomic edge; anything
    // else is filed with the stated relationship label (backend 'social' flow stores the label).
    const isImmediatePick = (flow === 'immediate' || flow === 'all') && !!IMMEDIATE[relChoice];
    const backendFlow: AddFlow = flow === 'extended' ? 'extended' : isImmediatePick ? 'immediate' : 'social';
    const genderLabel = genderLabelFor(relChoice); // '', 'Female' or 'Male'
    const genderCode = genderLabel === 'Female' ? 'female' : genderLabel === 'Male' ? 'male' : undefined;
    const body: AddRelativeInput = { flow: backendFlow, name: effectiveName, region: home };
    if (dob) body.dob = dob;
    if (email.trim()) body.emails = [email.trim()];
    if (phone.trim()) body.phones = [phone.trim()];
    if (isImmediatePick) { const m = IMMEDIATE[relChoice]!; body.relationshipType = m.type; body.gender = m.gender; }
    else if (flow === 'extended') {
      const rel = members.find((x) => x.name === relatedTo)?.personId;
      body.relationshipType = EXTENDED[relChoice]; body.relatedToPersonId = rel;
      if (genderCode) body.gender = genderCode;
    } else { body.socialLabel = relChoice; if (genderCode) body.gender = genderCode; }
    // Contact points are stored in the profile attributes (where the profile reads/edits them) — the
    // email/mobile entered here are persisted as the person's contacts, not just used for the invite.
    const contacts = [
      ...(phone.trim() ? [{ id: cid(), kind: 'Mobile', value: phone.trim() }] : []),
      ...(email.trim() ? [{ id: cid(), kind: 'Personal email', value: email.trim() }] : []),
    ];
    // Save the one captured address as BOTH the permanent and the current/residential address on the
    // profile (they can change either later if they differ).
    const addressAttr = address.trim() ? { permanentAddress: address.trim(), residentialAddress: address.trim() } : {};
    setBusy(true); setError('');
    try {
      const r = await api.family.addRelative(circle, body);
      await api.profile.update(r.personId, {
        ...(legalFirst.trim() ? { legalFirstName: legalFirst.trim() } : {}),
        ...(surname.trim() ? { surname: surname.trim() } : {}),
        attributes: {
          countryOfResidence: homeCountry,
          nationality: originCountry || homeCountry,
          countryProfiles: countries,
          ...(genderLabel ? { gender: genderLabel } : {}),
          ...(contacts.length ? { contacts } : {}),
          ...(dob ? { dob } : {}),
          ...(photo ? { photo } : {}),
          ...addressAttr,
        },
      });
      // ACCOUNT + duplicate prevention. A minor's account is always guardian-managed (on-behalf).
      const mode = isMinor ? 'onbehalf' : mgmt;
      let msg = '';
      if (createAccount) {
        const res = await api.family.provisionAccount(circle, r.personId, shareLevel);
        if (res.status === 'link_requested') msg = `${effectiveName} already has an Anvaya account — we’ve sent a request for them to accept and connect, so no duplicate account is created.`;
        else if (res.status === 'no_email') msg = 'No account was created yet — add an email or mobile to create their account or invite them.';
        else if (existing && res.status === 'created') msg = `We couldn’t find an Anvaya account for ${email.trim()} — we’ve created their profile and emailed them an invitation to join and connect.`;
        if (res.status !== 'link_requested' && !isMinor && (mode === 'self' || mode === 'both') && email.trim()) {
          try { await api.family.invite(circle, r.personId); } catch { /* can invite later from their profile */ }
        }
      }
      if (msg) { setNotice(msg); setCreatedId(r.personId); setBusy(false); return; }
      router.push(`/app/family/${r.personId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create this profile.');
      setBusy(false);
    }
  };

  // Validate the current step, returning a specific message for the first missing required field
  // (so Continue gives real feedback instead of being silently disabled).
  // Whether THIS step requires a complete home address. Required for signup and for family members;
  // skipped for a loose social connection (you rarely hold a friend's full home address).
  const addressRequired = isAccount || flow !== 'social';
  const validateStep = (): string => {
    if (step === 0) {
      if (!isAccount && !relValid) return flow === 'extended' ? 'Pick the existing relative and the relationship.' : 'Choose how they’re related to you.';
      if (!name) return isAccount ? 'Enter your name.' : 'Enter a name — Display name, or Legal first name + Surname.';
      if (!dob) return isAccount ? 'Enter your date of birth.' : 'Enter their date of birth.';
    }
    if (step === 1) {
      if (isAccount) {
        if (!/.+@.+\..+/.test(email.trim())) return 'Enter a valid email — it’s how you sign in.';
      } else if (flow !== 'social' && createAccount && !isMinor && (mgmt === 'self' || mgmt === 'both') && !hasContact) {
        // We can only invite an adult to self-manage if we have a way to reach them.
        return 'Add an email or mobile so they can accept and manage their own profile — or switch to “I manage it”.';
      }
    }
    if (step === 2 && addressRequired && !addressComplete(address, home)) {
      const postal = POSTAL_NAME[home] ?? 'postal code';
      const city = home === 'UK' ? 'town' : 'city';
      const st = home === 'US' || home === 'IN' ? ', state' : '';
      return `Enter the home address — at least street, ${city}${st} and ${postal}.`;
    }
    if (isAccount && step === 3) {
      if (password.length < 8) return 'Use a password of at least 8 characters.';
      if (password !== confirm) return 'Passwords don’t match.';
      if (!legalConsentComplete(consent)) return 'Please accept the Terms, Privacy Policy and the consents to continue.';
    }
    return '';
  };
  const next = () => {
    const problem = validateStep();
    if (problem) { setError(problem); return; }
    setError('');
    if (step < STEPS.length - 1) setStep(step + 1); else void create();
  };
  const back = () => { setError(''); if (step > 0) setStep(step - 1); else router.push(isAccount ? '/login' : '/app/family'); };
  const canNext = true; // always clickable; next() validates and shows what's missing

  if (!isAccount && createdId) {
    return (
      <div style={{ maxWidth: 480, margin: '0 auto' }}>
        <div className="anv-card" style={{ padding: 26, textAlign: 'center' }}>
          <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#ECFDF3', display: 'grid', placeItems: 'center', margin: '0 auto 12px' }}><Icon name={existing ? 'share' : 'check'} size={24} color="#067647" /></div>
          <h2 style={{ margin: '0 0 6px', fontSize: 19, fontWeight: 800, color: '#101828' }}>{existing ? 'Connection request sent' : `${name || 'Member'} added`}</h2>
          <p style={{ margin: '0 0 18px', fontSize: 13, color: '#475467', lineHeight: 1.5 }}>{notice}</p>
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', padding: '12px 20px' }} onClick={() => router.push(existing ? '/app/family' : `/app/family/${createdId}`)}>
            {existing ? 'Back to family' : 'Open their profile →'}
          </button>
        </div>
      </div>
    );
  }

  // LIGHT PATH — they already have an Anvaya account. We don't need their details (those are
  // theirs); just their email + how they're related. We send a connection/link request; they
  // accept and keep their own profile. Reuses create() (which detects the existing account and
  // sends a link request instead of duplicating).
  if (!isAccount && existing) {
    const emailValid = /.+@.+\..+/.test(email.trim());
    const sendConnect = () => {
      if (!relValid) { setError(flow === 'extended' ? 'Pick the existing relative and the relationship.' : 'Choose how they’re related to you.'); return; }
      if (!emailValid) { setError('Enter their Anvaya email so we can send the request.'); return; }
      setError(''); void create();
    };
    return (
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <div className="anv-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 style={{ margin: '0 0 2px', fontSize: 20, fontWeight: 800, color: '#101828' }}>Connect with someone on Anvaya</h2>
            <p style={{ margin: 0, fontSize: 13, color: '#667085', lineHeight: 1.5 }}>They already have an account, so we only need their email and how they’re related. We’ll send them a request to connect — they keep their own profile and choose what to share. No need to fill in their details.</p>
          </div>
          <div>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#344054' }}>How are they related to you? <span style={{ color: '#D92D20' }}>*</span></span>
            <div style={{ margin: '8px 0' }}>
              <SegmentedControl options={FLOW_OPTS} value={flow} onChange={(v) => { setFlow(v as FlowTab); setRelChoice(''); }} ariaLabel="Relationship type" />
            </div>
            <div className="anv-field-grid">
              {flow === 'extended' && (
                <LibraryField field={{ key: 'relatedTo', label: 'Related to (existing relative)', type: 'select', options: members.map((m) => m.name) }} country={home} editing value={relatedTo} onChange={setRelatedTo} />
              )}
              <LibraryField field={{ key: 'relChoice', label: flow === 'social' ? 'Type of connection' : flow === 'extended' ? 'Direct relationship' : 'Relationship to you', type: 'select', options: relOptions }} country={home} editing value={relChoice} onChange={setRelChoice} />
            </div>
          </div>
          <div className="anv-field-grid">
            <LibraryField field={{ key: 'email', label: 'Their Anvaya email', type: 'email' }} country={home} editing value={email} onChange={setEmail} />
            <LibraryField field={{ key: 'displayName', label: 'Name (optional)', info: 'Just to show in your family list until they accept.' }} country={home} editing value={displayName} onChange={setDisplayName} />
          </div>
          <div>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#344054' }}>What you’ll share with them on accept</span>
            <div style={{ marginTop: 8 }}>
              <SegmentedControl options={[{ value: 'basic', label: 'Basic info' }, { value: 'full', label: 'Full profile' }]} value={shareLevel} onChange={(v) => setShareLevel(v as 'basic' | 'full')} ariaLabel="Sharing level" />
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 11.5, color: '#98A2B3' }}>{shareLevel === 'full' ? 'They’ll see your full profile (contacts, address…) once they accept.' : 'They’ll see your name and relationship only. You can share more later.'}</p>
          </div>
          {error && <p style={{ margin: 0, fontSize: 12.5, color: '#B42318', fontWeight: 600 }}>{error}</p>}
        </div>
        <div style={{ position: 'sticky', bottom: 12, marginTop: 16, display: 'flex', gap: 12, alignItems: 'center', padding: '12px 14px', borderRadius: 14, background: '#fff', border: '1px solid var(--fam-line,#E4E7EC)', boxShadow: '0 8px 24px rgba(16,24,40,.12)' }}>
          <button type="button" className="anv-btn" onClick={() => { setExisting(false); setError(''); }} disabled={busy}>← New member</button>
          <div style={{ flex: 1 }} />
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', padding: '12px 20px', fontSize: 15 }} onClick={sendConnect} disabled={busy}>
            {busy ? 'Sending…' : 'Send connection request →'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: isAccount ? 560 : 880, margin: '0 auto' }}>
      {/* Account mode: a sleek welcome hero. */}
      {isAccount && (
        <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 18, padding: '26px 26px 22px', marginBottom: 16, color: '#fff', background: 'linear-gradient(135deg,#4F46E5 0%,#6D28D9 45%,#0A84FF 100%)' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 11.5, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', background: 'rgba(255,255,255,.16)', borderRadius: 999, padding: '4px 11px' }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#7CF5C4' }} /> Welcome to Anvaya
          </div>
          <h1 style={{ margin: '12px 0 5px', fontSize: 25, fontWeight: 850, letterSpacing: '-0.02em' }}>Create your account</h1>
          <p style={{ margin: 0, fontSize: 13.5, opacity: 0.92, lineHeight: 1.5 }}>Anvaya keeps your family’s important documents and information safe in one private place. Everything is <b>encrypted</b> — only you and the people you choose can ever see it. Your data is stored in your own country, protected under its data-protection law, and never shared without your permission.</p>
        </div>
      )}
      {/* Member mode: skip the full form if they're already on Anvaya. */}
      {!isAccount && (
        <button type="button" onClick={() => { setExisting(true); setError(''); }}
          style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', marginBottom: 14, padding: '10px 14px', borderRadius: 12, border: '1px solid #D6E4FF', background: '#F5F8FF', cursor: 'pointer', textAlign: 'left' }}>
          <Icon name="share" size={15} color="#3538CD" />
          <span style={{ fontSize: 12.5, color: '#3538CD', fontWeight: 600 }}>Already on Anvaya? Connect with just their email →</span>
        </button>
      )}
      <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
        {STEPS.map((s, i) => (
          <div key={s} style={{ flex: 1 }}>
            <div style={{ height: 5, borderRadius: 999, background: i <= step ? 'var(--fam-accent,#4F46E5)' : '#E4E7EC', transition: 'background .2s' }} />
            <div style={{ marginTop: 6, fontSize: 11.5, fontWeight: i === step ? 700 : 500, color: i === step ? '#3730A3' : '#98A2B3' }}>{i + 1}. {s}</div>
          </div>
        ))}
      </div>

      <div className="anv-card" style={{ padding: 22, minHeight: 280 }}>
        {step === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h2 style={{ margin: '0 0 2px', fontSize: 20, fontWeight: 800, color: '#101828' }}>{isAccount ? 'About you' : 'Who are you adding?'}</h2>
              <p style={{ margin: 0, fontSize: 13, color: '#667085' }}>Country first — it sets {isAccount ? 'your' : 'their'} phone, address and document formats{isAccount ? ', and where your data lives' : ''}.</p>
            </div>
            <div className="anv-field-grid">
              <LibraryField field={RESIDENCE_FIELD} country={home} editing value={homeCountry} onChange={pickHome} />
              <LibraryField field={ORIGIN_FIELD} country={origin} editing value={originCountry || homeCountry} onChange={pickOrigin} />
            </div>
            <p style={{ margin: '-6px 0 0', fontSize: 11.5, color: '#98A2B3' }}>
              {originCountry && originCountry !== homeCountry
                ? `Origin differs from residence — we’ll create a separate ${originCountry} profile (same name & date of birth, its own documents like the ${originCountry} passport; address excluded). You can switch between the two and manage both. Each profile’s data is stored in that country, following its law — so you stay compliant. We support UK, US and India today; more countries soon.`
                : 'Origin defaults to where they live. Change it if they’re originally from another country.'}
              {!COUNTRY_REGION[homeCountry] ? ` (${homeCountry} data is stored in your ${REGION_TO_COUNTRY[accountRegion]} region for now.)` : ''}
            </p>
            {!isAccount && (
              <div>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#344054' }}>How are they related to you? <span style={{ color: '#D92D20' }}>*</span></span>
                <div style={{ margin: '8px 0' }}>
                  <SegmentedControl options={FLOW_OPTS} value={flow} onChange={(v) => { setFlow(v as FlowTab); setRelChoice(''); }} ariaLabel="Relationship type" />
                </div>
                <div className="anv-field-grid">
                  {flow === 'extended' && (
                    <LibraryField field={{ key: 'relatedTo', label: 'Related to (existing relative)', type: 'select', options: members.map((m) => m.name) }} country={home} editing value={relatedTo} onChange={setRelatedTo} />
                  )}
                  <LibraryField field={{ key: 'relChoice', label: flow === 'social' ? 'Type of connection' : flow === 'extended' ? 'Direct relationship' : 'Relationship to you', type: 'select', options: relOptions }} country={home} editing value={relChoice} onChange={setRelChoice} />
                </div>
              </div>
            )}
            <div>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#344054', display: 'block', marginBottom: 8 }}>Profile photo</span>
              <LibraryField field={PHOTO_FIELD} country={home} editing value={photo} onChange={setPhoto} />
            </div>
            <div>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#344054', display: 'block', marginBottom: 8 }}>{isAccount ? 'Your name' : 'Their name'} <span style={{ color: '#D92D20' }}>*</span></span>
              <div className="anv-field-grid">
                <LibraryField field={DISPLAY_NAME_FIELD} country={home} editing value={displayName} onChange={setDisplayName} />
                <LibraryField field={LEGAL_FIRST_FIELD} country={home} editing value={legalFirst} onChange={setLegalFirst} />
                <LibraryField field={SURNAME_FIELD} country={home} editing value={surname} onChange={setSurname} />
              </div>
            </div>
            <div>
              {/* Date of birth on its OWN full-width row so the day · month · year dropdowns have room. */}
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#344054', display: 'block', marginBottom: 8 }}>Date of birth <span style={{ color: '#D92D20' }}>*</span></span>
              <LibraryField field={DOB_FIELD} country={home} editing value={dob} onChange={setDob} />
            </div>
          </div>
        )}

        {step === 1 && flow !== 'social' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h2 style={{ margin: '0 0 2px', fontSize: 20, fontWeight: 800, color: '#101828' }}>{isAccount ? 'How do we reach you?' : 'How do we reach them?'}</h2>
              <p style={{ margin: 0, fontSize: 13, color: '#667085' }}>{isAccount ? 'Your email is how you sign in. Mobile is optional.' : 'Both optional. A contact lets an adult confirm and manage their own profile.'}</p>
            </div>
            <div className="anv-field-grid">
              <LibraryField field={isAccount ? { ...EMAIL_FIELD, label: 'Email (your sign-in)', info: 'You’ll sign in with this. We never share it.' } : EMAIL_FIELD} country={home} editing value={email} onChange={setEmail} />
              <LibraryField field={PHONE_FIELD} country={home} editing value={phone} onChange={setPhone} />
            </div>
            {isAccount ? null : isMinor ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '9px 12px', borderRadius: 9, background: '#FFF8EB', border: '1px solid #F5D9A8', fontSize: 12, color: '#7A5700' }}>
                <Icon name="lock" size={14} color="#9A6700" /><span>Under 18 — <b>you manage their profile</b> as guardian. No confirmation from them is needed.</span>
              </div>
            ) : isAdult ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '9px 12px', borderRadius: 9, background: hasContact ? '#ECFDF3' : '#F4F7FF', border: `1px solid ${hasContact ? '#A6F4C5' : '#D6E4FF'}`, fontSize: 12, color: hasContact ? '#067647' : '#3538CD' }}>
                <Icon name="mail" size={14} color={hasContact ? '#067647' : '#3538CD'} />
                <span>{hasContact ? 'We’ll send them a confirmation so they can accept and manage their own profile. If they already have an Anvaya account, we link it instead of creating a duplicate.' : 'Add an email or mobile so we can get an adult’s consent — or skip and manage it on their behalf for now.'}</span>
              </div>
            ) : null}

            {!isAccount && <div style={{ borderTop: '1px solid var(--fam-line,#EEF1F5)', paddingTop: 14 }}>
              <LibraryCheckbox fieldKey="createLogin" label="Create an Anvaya account for them"
                country={home} checked={createAccount} onChange={setCreateAccount} circleId={circleId || 'profile'} />
              <p style={{ margin: '2px 0 0 28px', fontSize: 12, color: '#667085' }}>Reserves their identity so a duplicate account can never be created. If they already have one, we send a link request instead.</p>
              {createAccount && !isMinor && (
                <div style={{ marginTop: 12 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#344054' }}>Who manages it?</span>
                  <div style={{ marginTop: 8 }}>
                    <SegmentedControl
                      options={[{ value: 'self', label: 'They self-manage' }, { value: 'onbehalf', label: 'I manage it' }, { value: 'both', label: 'Both' }]}
                      value={mgmt} onChange={(v) => setMgmt(v as 'self' | 'onbehalf' | 'both')} ariaLabel="Account management" />
                  </div>
                  <p style={{ margin: '8px 0 0', fontSize: 11.5, color: '#667085' }}>
                    {mgmt === 'self' ? 'We invite them to set a password and manage their own profile.' : mgmt === 'onbehalf' ? 'You manage their profile on their behalf; they’re not invited (yet).' : 'You manage it now, and we also invite them to take it over when ready.'}
                  </p>
                </div>
              )}
              {createAccount && isMinor && (
                <p style={{ margin: '10px 0 0', fontSize: 11.5, color: '#7A5700' }}>Under 18 — the account is <b>guardian-managed</b> by you. They can take it over later, following the age rules.</p>
              )}
            </div>}
          </div>
        )}

        {step === 1 && flow === 'social' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h2 style={{ margin: '0 0 2px', fontSize: 20, fontWeight: 800, color: '#101828' }}>How do we reach them?</h2>
              <p style={{ margin: 0, fontSize: 13, color: '#667085' }}>Optional contact details for this connection.</p>
            </div>
            <div className="anv-field-grid">
              <LibraryField field={EMAIL_FIELD} country={home} editing value={email} onChange={setEmail} />
              <LibraryField field={PHONE_FIELD} country={home} editing value={phone} onChange={setPhone} />
            </div>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h2 style={{ margin: '0 0 2px', fontSize: 20, fontWeight: 800, color: '#101828' }}>Home address {addressRequired && <span style={{ color: '#D92D20' }}>*</span>}</h2>
              <p style={{ margin: 0, fontSize: 13, color: '#667085' }}>Where {isAccount ? 'you live' : 'they live'} now ({homeCountry} format). Saved as both {isAccount ? 'your' : 'their'} <b>permanent</b> and <b>current</b> address — you can change either later if they differ.</p>
            </div>
            <LibraryField field={ADDRESS_FIELD} country={home} editing value={address} onChange={setAddress} />
            <p style={{ margin: 0, fontSize: 12, color: '#98A2B3' }}>{addressRequired ? `Search and select the address (at least street, ${home === 'UK' ? 'town' : 'city'} and ${POSTAL_NAME[home] ?? 'postal code'}).` : 'Optional — you can skip and add it later.'}</p>
          </div>
        )}

        {/* SECURE — account mode only: password + country-aware legal consent. */}
        {isAccount && step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h2 style={{ margin: '0 0 2px', fontSize: 20, fontWeight: 800, color: '#101828' }}>Secure your account</h2>
              <p style={{ margin: 0, fontSize: 13, color: '#667085' }}>Set a password, then review what you’re agreeing to.</p>
            </div>
            <div>
              <LibraryField field={PASSWORD_FIELD} country={home} editing value={password} onChange={setPassword} />
              {password.length > 0 && password.length < 8 && <span style={{ fontSize: 11.5, color: '#B11F1F' }}>Use at least 8 characters.</span>}
            </div>
            <div>
              <LibraryField field={CONFIRM_FIELD} country={home} editing value={confirm} onChange={setConfirm} />
              {confirm.length > 0 && confirm !== password && <span style={{ fontSize: 11.5, color: '#B11F1F' }}>Passwords don’t match.</span>}
            </div>
            <LegalConsent region={home} value={consent} onChange={setConsent} />
          </div>
        )}

        {error && <p style={{ margin: '14px 0 0', fontSize: 12.5, color: '#B42318', fontWeight: 600 }}>{error}</p>}
      </div>

      <div style={{ position: 'sticky', bottom: 12, marginTop: 16, display: 'flex', gap: 12, alignItems: 'center', padding: '12px 14px', borderRadius: 14, background: '#fff', border: '1px solid var(--fam-line,#E4E7EC)', boxShadow: '0 8px 24px rgba(16,24,40,.12)' }}>
        <button type="button" className="anv-btn" onClick={back} disabled={busy}>{step === 0 ? 'Cancel' : '← Back'}</button>
        <div style={{ flex: 1 }} />
        <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', padding: '12px 20px', fontSize: 15 }} onClick={next} disabled={busy || !canNext}>
          {busy ? (isAccount ? 'Creating your account…' : 'Creating…') : step < STEPS.length - 1 ? 'Continue →' : isAccount ? 'Create account →' : 'Create profile →'}
        </button>
      </div>
    </div>
  );
}
