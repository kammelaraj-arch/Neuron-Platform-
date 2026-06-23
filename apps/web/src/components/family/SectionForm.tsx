'use client';

// One metadata-driven enrichment section — the engine behind every profile page. Renders
// grouped MetadataFields (jurisdiction = home region, language switchable). Edit mode so
// the user can fill in details. Reused by Profile / Identity / Address pages.

import { useMemo, useState } from 'react';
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
  // Inject the real per-country address lookup into the library AddressControl: it calls this hook,
  // which hits the address controller (UK postcodes.io / Ideal Postcodes, IN/US OSM / Google),
  // routed to the caller's fabric. Without it the control shows its "not configured" state.
  const onAddressSearch = useMemo(
    () => (apiEnabled() ? (term: string) => api.address.lookup(term).then((r) => r.candidates) : undefined),
    [],
  );
  const byName = useMemo(() => {
    const m = new Map<string, DemoField>();
    fields.forEach((f) => m.set(f.contract.fieldName, f));
    return m;
  }, [fields]);

  return (
    <div>
      <h1 className="fam-h1">{title}</h1>
      <p className="fam-lead">{lead}</p>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475467', marginBottom: 16 }}>
        Language
        <select value={locale} onChange={(e) => setLocale(e.target.value)} className="anv-select" style={{ width: 200 }}>
          {LOCALES.map((l) => <option key={l.code} value={l.code} style={{ color: '#1f2937', background: '#fff' }}>{l.label}</option>)}
        </select>
      </label>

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
                    ? ({ ...field.contract, onAddressSearch } as typeof field.contract)
                    : field.contract;
                  return (
                    <div key={field.contract.fieldName} style={fullWidth.has(field.contract.fieldName) ? { gridColumn: '1 / -1' } : undefined}>
                      <MetadataField contract={contract} registry={registry} circleId={account?.circle.circleId ?? 'demo'} mode="edit" whoCanSee="You and your family" />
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
