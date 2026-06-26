'use client';

// Family — the real, API-backed family circle on the relationship-EDGE model. Members are added
// through one of THREE flows (immediate / extended / social), each routed through the server's
// identity-resolution gate (Principle 0: a real human who already exists is REUSED, never
// duplicated). Kinship labels (father-in-law, mama, cousin…) are DERIVED server-side and shown in
// the grid. Built entirely on the control library — SegmentedControl + DataGrid + MetadataField
// (no raw inputs), per the platform standard.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeProvider, DataGrid, SegmentedControl, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import { MetadataField, createDefaultRegistry } from '@anvaya/metadata-renderer';
import { recordFieldContract } from '@/lib/record-contracts';
import { api, apiEnabled, ApiError, type Relative, type AddFlow, type AddRelativeInput } from '@/lib/api';
import { Pill } from '@/components/cells';

const registry = createDefaultRegistry();

// A single library field (MetadataField) — text / email / phone / date / select. No raw element.
function FormField({ fieldKey, label, type, value, onChange, options }: {
  fieldKey: string;
  label: string;
  type: 'text' | 'email' | 'phone' | 'date' | 'select';
  value: string;
  onChange: (v: string) => void;
  options?: string[];
}) {
  const field = useMemo(
    () => ({ key: fieldKey, label, type, ...(options ? { options } : {}) }),
    [fieldKey, label, type, options],
  );
  const contract = useMemo(() => recordFieldContract(field, 'UK', value), [field, value]);
  return <MetadataField contract={contract} registry={registry} circleId="family" mode="edit" value={value} onChange={(v) => onChange(v == null ? '' : String(v))} />;
}

// Friendly immediate-family relationships → the atomic edge type (from ME to them) + implied gender.
const IMMEDIATE: Record<string, { type: string; gender: 'male' | 'female' }> = {
  Husband: { type: 'spouse_of', gender: 'male' },
  Wife: { type: 'spouse_of', gender: 'female' },
  Son: { type: 'parent_of', gender: 'male' },
  Daughter: { type: 'parent_of', gender: 'female' },
  Father: { type: 'child_of', gender: 'male' },
  Mother: { type: 'child_of', gender: 'female' },
  Brother: { type: 'sibling_of', gender: 'male' },
  Sister: { type: 'sibling_of', gender: 'female' },
  'Step-son': { type: 'step_parent_of', gender: 'male' },
  'Step-daughter': { type: 'step_parent_of', gender: 'female' },
};
// Extended: the DIRECT relationship to an existing member (whom you pick as "related to").
const EXTENDED: Record<string, string> = {
  'Parent of them': 'parent_of',
  'Child of them': 'child_of',
  'Sibling of them': 'sibling_of',
  'Spouse of them': 'spouse_of',
};
const SOCIAL_LABELS = ['Friend', 'Family friend', 'Colleague', 'Neighbour', 'Carer', 'Professional contact'];
const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'];
const genderCode = (g: string): AddRelativeInput['gender'] =>
  g === 'Male' ? 'male' : g === 'Female' ? 'female' : g === 'Other' ? 'other' : 'unknown';

const FLOW_OPTS = [
  { value: 'immediate', label: 'Immediate family' },
  { value: 'extended', label: 'Extended family' },
  { value: 'social', label: 'Social connection' },
];

interface MemberRow { personId: string; name: string }

const blankForm = { name: '', relationship: '', gender: '', socialLabel: '', relatedTo: '', email: '', phone: '', dob: '' };

export default function FamilyPage() {
  const [circleId, setCircleId] = useState<string | null>(null);
  const [region, setRegion] = useState<string>('UK');
  const [relatives, setRelatives] = useState<Relative[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [flow, setFlow] = useState<AddFlow>('immediate');
  const [form, setForm] = useState({ ...blankForm });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [enabled] = useState(apiEnabled());

  const load = useCallback(async (cid: string) => {
    const [rels, mems] = await Promise.all([api.family.relatives(cid), api.family.members(cid)]);
    setRelatives(rels);
    setMembers(mems.map((m) => ({ personId: m.personId, name: m.name || m.personId })));
  }, []);

  useEffect(() => {
    if (!enabled) return;
    (async () => {
      try {
        const me = await api.me();
        setRegion(me.region);
        if (me.circleId) {
          setCircleId(me.circleId);
          await load(me.circleId);
        }
      } catch {
        /* not signed in / no circle */
      }
    })();
  }, [enabled, load]);

  const set = (k: keyof typeof form, v: string) => setForm((s) => ({ ...s, [k]: v }));

  const submit = async () => {
    if (!circleId || !form.name.trim()) return;
    const body: AddRelativeInput = { flow, name: form.name.trim() };
    if (form.email.trim()) body.emails = [form.email.trim()];
    if (form.phone.trim()) body.phones = [form.phone.trim()];
    if (form.dob.trim()) body.dob = form.dob.trim();

    if (flow === 'immediate') {
      const m = IMMEDIATE[form.relationship];
      if (!m) { setMsg({ tone: 'warn', text: 'Pick how they are related.' }); return; }
      body.relationshipType = m.type;
      body.gender = m.gender;
    } else if (flow === 'extended') {
      const t = EXTENDED[form.relationship];
      const related = members.find((m) => m.name === form.relatedTo)?.personId;
      if (!t || !related) { setMsg({ tone: 'warn', text: 'Pick the existing relative and the relationship.' }); return; }
      body.relationshipType = t;
      body.relatedToPersonId = related;
      if (form.gender) body.gender = genderCode(form.gender);
    } else {
      if (!form.socialLabel) { setMsg({ tone: 'warn', text: 'Pick the type of connection.' }); return; }
      body.socialLabel = form.socialLabel;
      if (form.gender) body.gender = genderCode(form.gender);
    }

    setBusy(true);
    setMsg(null);
    try {
      const r = await api.family.addRelative(circleId, body);
      await load(circleId);
      setForm({ ...blankForm });
      if (r.reused) {
        setMsg({ tone: 'ok', text: 'Linked to an existing record — no duplicate created (one person, one record).' });
      } else if (r.decision === 'confirm' && r.possibleMatches.length) {
        setMsg({ tone: 'warn', text: `Added. Note: ${r.possibleMatches.length} possible existing match — review under duplicates if this is the same person.` });
      } else {
        setMsg({ tone: 'ok', text: 'Added to your family circle.' });
      }
    } catch (e) {
      setMsg({ tone: 'err', text: e instanceof ApiError ? e.message : 'Could not add this person.' });
    } finally {
      setBusy(false);
    }
  };

  const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const relLabel = (r: Relative) => {
    const raw = r.label ?? (r.relationship ? r.relationship.replace(/_of$/, '').replace(/_/g, ' ') : '');
    return cap(raw) || '—';
  };
  const source: GridDataSource<Relative> = useMemo(() => ({
    columns: [
      { key: 'name', header: 'Member', value: (r: Relative) => r.name },
      { key: 'label', header: 'Relationship', value: relLabel },
      // Native kinship term is meaningful only for India profiles; hidden for UK/US.
      ...(region === 'IN' ? [{ key: 'hindi', header: 'Term', value: (r: Relative) => r.hindi ?? '' }] : []),
      { key: 'gender', header: 'Gender', value: (r: Relative) => r.gender },
    ],
    rows: relatives,
  }), [relatives, region]);

  if (!enabled) {
    return <div><h1 className="fam-h1">Family members</h1><p className="fam-lead">Sign in to manage your family circle.</p></div>;
  }

  const relOptions = flow === 'immediate' ? Object.keys(IMMEDIATE) : flow === 'extended' ? Object.keys(EXTENDED) : [];

  return (
    <ThemeProvider>
      <div>
        <h1 className="fam-h1">Family members</h1>
        <p className="fam-lead">Add the people in your family and how they’re related — we derive the labels (including in-laws and Indian kinship) and never duplicate someone who already exists.</p>

        <div className="anv-card" style={{ padding: 16, marginBottom: 16 }}>
          <div style={{ marginBottom: 12 }}>
            <SegmentedControl
              options={FLOW_OPTS}
              value={flow}
              onChange={(v) => { setFlow(v as AddFlow); setForm({ ...blankForm }); setMsg(null); }}
              ariaLabel="How to add this person"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <FormField fieldKey="name" label="Full name" type="text" value={form.name} onChange={(v) => set('name', v)} />
            {flow === 'extended' && (
              <FormField fieldKey="relatedTo" label="Related to (existing relative)" type="select" value={form.relatedTo} onChange={(v) => set('relatedTo', v)} options={members.map((m) => m.name)} />
            )}
            {flow !== 'social' && (
              <FormField fieldKey="relationship" label={flow === 'immediate' ? 'Relationship to you' : 'Direct relationship'} type="select" value={form.relationship} onChange={(v) => set('relationship', v)} options={relOptions} />
            )}
            {flow === 'social' && (
              <FormField fieldKey="socialLabel" label="Type of connection" type="select" value={form.socialLabel} onChange={(v) => set('socialLabel', v)} options={SOCIAL_LABELS} />
            )}
            {flow !== 'immediate' && (
              <FormField fieldKey="gender" label="Gender (for kinship terms)" type="select" value={form.gender} onChange={(v) => set('gender', v)} options={GENDERS} />
            )}
            <FormField fieldKey="email" label="Email (optional)" type="email" value={form.email} onChange={(v) => set('email', v)} />
            <FormField fieldKey="phone" label="Phone (optional)" type="phone" value={form.phone} onChange={(v) => set('phone', v)} />
            <FormField fieldKey="dob" label="Date of birth (optional)" type="date" value={form.dob} onChange={(v) => set('dob', v)} />
          </div>

          <div style={{ marginTop: 14, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="anv-btn anv-btn-primary" onClick={submit} disabled={busy || !form.name.trim()} style={{ border: 'none' }}>
              <Icon name="add" size={15} color="#fff" /> {busy ? 'Adding…' : 'Add to family'}
            </button>
            {msg && (
              <span style={{ fontSize: 13, fontWeight: 600, color: msg.tone === 'ok' ? '#1B7A3D' : msg.tone === 'warn' ? '#9A6700' : '#B11F1F' }}>{msg.text}</span>
            )}
          </div>
        </div>

        {relatives.length > 0 ? (
          <DataGrid<Relative>
            source={source}
            title="Your relatives"
            theme="graphite"
            pageSize={12}
            rowKey={(r) => r.personId}
            searchPlaceholder="Search relatives…"
            cellRenderers={{
              hindi: (r: Relative) => (r.hindi ? <Pill tone="blue" label={r.hindi} /> : <span style={{ color: '#98A2B3' }}>—</span>),
              gender: (r: Relative) => <span style={{ textTransform: 'capitalize', color: '#475467' }}>{r.gender}</span>,
            }}
          />
        ) : (
          <div className="anv-card" style={{ padding: 24, textAlign: 'center', color: '#667085' }}>
            No relatives yet — add your first family member above.
          </div>
        )}
      </div>
    </ThemeProvider>
  );
}
