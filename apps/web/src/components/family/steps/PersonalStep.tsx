'use client';

// Onboarding step — About you. Reuses the metadata-driven person form (buildDemoFields +
// MetadataField), jurisdiction-correct for the account's home region, multi-language.

import { useMemo, useState } from 'react';
import { MetadataField, createDefaultRegistry } from '@anvaya/metadata-renderer';
import { buildDemoFields, type DemoField } from '@/app/admin/library/demo';
import { LOCALES, localeByCode } from '@/lib/locales';
import { useOnboarding } from '@/context/onboarding';

const SECTIONS: { title: string; fields: string[] }[] = [
  { title: 'Identity', fields: ['full_name', 'title', 'date_of_birth', 'photo'] },
  { title: 'Contact', fields: ['email', 'mobile', 'address'] },
];
const FULL_WIDTH = new Set(['address', 'photo']);

export function PersonalStep() {
  const { account, region } = useOnboarding();
  const registry = useMemo(() => createDefaultRegistry(), []);
  const [locale, setLocale] = useState('en-IN');
  const active = localeByCode(locale);
  const fields = useMemo(() => buildDemoFields(active.code, active.dir, region), [active.code, active.dir, region]);
  const byName = useMemo(() => {
    const m = new Map<string, DemoField>();
    fields.forEach((f) => m.set(f.contract.fieldName, f));
    return m;
  }, [fields]);

  return (
    <div>
      <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800, color: '#101828' }}>About you</h2>
      <p style={{ margin: '0 0 14px', fontSize: 14, color: '#475467' }}>
        Tell us about yourself. Labels, formats and validation follow your region ({region}). You can
        change the language; sensitive fields stay protected.
      </p>

      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475467', marginBottom: 14 }}>
        Language
        <select value={locale} onChange={(e) => setLocale(e.target.value)} className="anv-select" style={{ width: 200 }}>
          {LOCALES.map((l) => <option key={l.code} value={l.code} style={{ color: '#1f2937', background: '#fff' }}>{l.label}</option>)}
        </select>
      </label>

      <div dir={active.dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {SECTIONS.map((section) => {
          const present = section.fields.map((n) => byName.get(n)).filter(Boolean) as DemoField[];
          if (!present.length) return null;
          return (
            <section key={section.title} className="anv-card" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 700, color: '#1F2A3D' }}>{section.title}</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18 }}>
                {present.map((field) => (
                  <div key={field.contract.fieldName} style={FULL_WIDTH.has(field.contract.fieldName) ? { gridColumn: '1 / -1' } : undefined}>
                    <MetadataField contract={field.contract} registry={registry} circleId={account?.circle.circleId ?? 'demo'} mode="edit" whoCanSee="You and your family" />
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
