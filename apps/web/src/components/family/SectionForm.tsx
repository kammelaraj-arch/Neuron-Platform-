'use client';

// One metadata-driven enrichment section — the engine behind every profile page. Renders
// grouped MetadataFields (jurisdiction = home region, language switchable). Edit mode so
// the user can fill in details. Reused by Profile / Identity / Address pages.

import { useEffect, useMemo, useRef, useState } from 'react';
import { MetadataField, createDefaultRegistry } from '@anvaya/metadata-renderer';
import { buildDemoFields, type DemoField } from '@/app/admin/library/demo';
import { LOCALES, localeByCode } from '@/lib/locales';
import { api, apiEnabled } from '@/lib/api';
import { useOnboarding } from '@/context/onboarding';

export interface SectionGroup { title: string; fields: string[] }

const DEFAULT_FULL_WIDTH = new Set(['address', 'photo', 'notes', 'bio', 'medical_note', 'id_document', 'linked_person', 'emergency_contact']);

export function SectionForm({ title, lead, groups, fullWidth = DEFAULT_FULL_WIDTH }: { title: string; lead: string; groups: SectionGroup[]; fullWidth?: Set<string> }) {
  const { account, region, preferredLanguage } = useOnboarding();
  const registry = useMemo(() => createDefaultRegistry(), []);
  const [locale, setLocale] = useState(preferredLanguage || 'en-IN');
  const active = localeByCode(locale);
  const fields = useMemo(() => buildDemoFields(active.code, active.dir, region), [active.code, active.dir, region]);
  // Inject the real per-country address lookup into the library AddressControl: it calls these
  // hooks, which hit the address controller routed to THIS section's country (`region`) — UK →
  // Ideal Postcodes/postcodes.io, IN/US → Google/official providers — so the lookup always uses the
  // right jurisdiction's provider. Without them the control shows its "not configured" state.
  const onAddressSearch = useMemo(
    () => (apiEnabled() ? (term: string) => api.address.lookup(term, region).then((r) => r.candidates) : undefined),
    [region],
  );
  const onAddressResolve = useMemo(
    () => (apiEnabled() ? (placeId: string) => api.address.resolve(placeId, region).then((r) => r.candidate) : undefined),
    [region],
  );
  const onAddressMapConfig = useMemo(
    () => (apiEnabled() ? () => api.address.mapConfig(region) : undefined),
    [region],
  );
  const byName = useMemo(() => {
    const m = new Map<string, DemoField>();
    fields.forEach((f) => m.set(f.contract.fieldName, f));
    return m;
  }, [fields]);

  // Controlled values + autosave to the profile. Seed from the person's saved attributes; each
  // change (e.g. selecting an address) is debounced and persisted via api.profile.update, which
  // MERGES the attribute server-side and seals it at rest. The selected address round-trips as the
  // address field's stored value.
  const [personId, setPersonId] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [status, setStatus] = useState<'' | 'saving' | 'saved' | 'error'>('');
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // Address fields persist as a real Address ENTITY record (one source of truth in the Information
  // Library); the PROFILE ATTRIBUTE stores a LINK (the record id) to it, not a copy. Keyed by field
  // name so multiple address fields (e.g. permanent vs residential) each link their own record.
  const addrRecByField = useRef<Record<string, string>>({});
  const pid = useRef<string | null>(null);
  useEffect(() => {
    if (!apiEnabled()) return;
    const addrFieldNames = fields.filter((f) => f.contract.controlType === 'address').map((f) => f.contract.fieldName);
    Promise.all([api.profile.me(), api.records.list('contact', 'address').catch(() => [])]).then(([m, recs]) => {
      pid.current = m.person?.id ?? null;
      setPersonId(m.person?.id ?? null);
      const attrs = (m.person?.attributes ?? {}) as Record<string, unknown>;
      setValues((s) => ({ ...attrs, ...s }));
      const byId = new Map(recs.map((r) => [r.id, r]));
      for (const name of addrFieldNames) {
        const rec = typeof attrs[name] === 'string' ? byId.get(attrs[name] as string) : undefined;
        if (!rec) continue;
        addrRecByField.current[name] = rec.id;
        const d = rec.data as Record<string, unknown>;
        setValues((s) => ({ ...s, [name]: JSON.stringify({ id: (d.id as string) || rec.id, ...d, verified: true }) }));
      }
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Create/update the Address record for a field, then LINK the profile attribute to its id.
  const saveAddressRecord = async (name: string, jsonValue: unknown) => {
    let a: Record<string, unknown> = {};
    try { a = typeof jsonValue === 'string' && jsonValue.startsWith('{') ? JSON.parse(jsonValue) : {}; } catch { a = {}; }
    const data: Record<string, unknown> = {};
    for (const k of ['line1', 'line2', 'city', 'district', 'state', 'postcode', 'pinCode', 'zip', 'locality', 'country', 'provider']) {
      if (typeof a[k] === 'string' && a[k]) data[k] = a[k];
    }
    const title = [a.line1, a.city, a.postcode || a.pinCode || a.zip].filter(Boolean).join(', ') || 'Home address';
    let recId = addrRecByField.current[name];
    if (recId) {
      await api.records.update(recId, { title, data });
    } else {
      const rec = await api.records.create({ category: 'contact', type: 'address', entityId: 'e_address', title, data, country: region });
      recId = rec.id; addrRecByField.current[name] = recId;
    }
    // The profile holds only the reference (Person → Address link), never a duplicate copy.
    if (pid.current) await api.profile.update(pid.current, { attributes: { [name]: recId } });
  };

  const onFieldChange = (field: DemoField, v: unknown) => {
    const name = field.contract.fieldName;
    setValues((s) => ({ ...s, [name]: v }));
    if (!apiEnabled()) return;
    setStatus('saving');
    clearTimeout(timers.current[name]);
    timers.current[name] = setTimeout(() => {
      const done = () => setStatus('saved'); const fail = () => setStatus('error');
      if (field.contract.controlType === 'address') {
        saveAddressRecord(name, v).then(done).catch(fail);
      } else if (pid.current) {
        api.profile.update(pid.current, { attributes: { [name]: v } }).then(done).catch(fail);
      }
    }, 700);
  };

  return (
    <div>
      <h1 className="fam-h1">{title}</h1>
      <p className="fam-lead">{lead}</p>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16, flexWrap: 'wrap' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475467' }}>
          Language
          <select value={locale} onChange={(e) => setLocale(e.target.value)} className="anv-select" style={{ width: 200 }}>
            {LOCALES.map((l) => <option key={l.code} value={l.code} style={{ color: '#1f2937', background: '#fff' }}>{l.label}</option>)}
          </select>
        </label>
        {status && (
          <span style={{ fontSize: 12.5, fontWeight: 600, color: status === 'error' ? '#B42318' : status === 'saved' ? '#067647' : '#667085' }}>
            {status === 'saving' ? 'Saving…' : status === 'saved' ? 'All changes saved ✓' : 'Couldn’t save — check your connection'}
          </span>
        )}
      </div>

      <div dir={active.dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {groups.map((g) => {
          const present = g.fields.map((n) => byName.get(n)).filter(Boolean) as DemoField[];
          if (!present.length) return null;
          return (
            <section key={g.title} className="anv-card" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 700, color: '#1F2A3D' }}>{g.title}</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18 }}>
                {present.map((field) => {
                  // Address fields get the live lookup hook injected onto their contract.
                  const contract = field.contract.controlType === 'address'
                    ? ({ ...field.contract, onAddressSearch, onAddressResolve, onAddressMapConfig } as typeof field.contract)
                    : field.contract;
                  const name = field.contract.fieldName;
                  return (
                    <div key={name} style={fullWidth.has(name) ? { gridColumn: '1 / -1' } : undefined}>
                      <MetadataField contract={contract} registry={registry} circleId={account?.circle.circleId ?? 'demo'} mode="edit" whoCanSee="You and your family"
                        value={values[name]} onChange={(v) => onFieldChange(field, v)} />
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
