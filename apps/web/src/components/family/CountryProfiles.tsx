'use client';

// A person's information organised the way the model requires: one or more COUNTRY PROFILES
// (India / UK / US…), each holding the full life-category tree (Identity → Passport, licence…;
// Address; Finance; Health; Legal…). A "document" is simply the relevant type under Identity —
// there is no separate documents concept. Reused for every person (yourself or a family member),
// and each country's records live in that country's cell. Minimum one profile; add more as needed.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { RegionCode } from '@anvaya/contracts';
import { INFO_LIBRARY } from '@/lib/info-library';
import { api, apiEnabled } from '@/lib/api';
import { RecordTypePanel } from './RecordTypePanel';
import { LibraryField } from './LibraryField';
import type { RecordField } from '@/lib/record-fields';

const HOSTED: RegionCode[] = ['IN', 'UK', 'US'];
const REGION_LABEL: Record<string, string> = { IN: '🇮🇳 India', UK: '🇬🇧 United Kingdom', US: '🇺🇸 United States' };
const LABEL_TO_REGION: Record<string, RegionCode> = { India: 'IN', 'United Kingdom': 'UK', 'United States': 'US' };
const ADD_COUNTRY_FIELD: RecordField = { key: 'addCountry', label: 'Add a country profile', type: 'select', options: ['Add a country…', 'India', 'United Kingdom', 'United States'] };

export function CountryProfiles({ personId, personName, homeRegion, profiles = [], canEdit = true, canEditSensitive = true }: { personId: string; personName: string; homeRegion: RegionCode; profiles?: RegionCode[]; canEdit?: boolean; canEditSensitive?: boolean }) {
  const [recCountries, setRecCountries] = useState<RegionCode[]>([]);
  const [added, setAdded] = useState<RegionCode[]>([]);
  const [country, setCountry] = useState<RegionCode>(homeRegion);
  const [catId, setCatId] = useState<string>('identity');
  const [sel, setSel] = useState<{ category: string; type: string; label: string; sensitive: boolean } | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({}); // `${region}:${cat}.${type}` → n

  // A person's country profiles = their residency country + any country they already hold records
  // in + any you add here. Counts (per country/type) drive the badges and are filed-against-person.
  const load = useCallback(() => {
    if (!apiEnabled()) return;
    api.records.list().then((rows) => {
      const mine = rows.filter((r) => r.personId === personId);
      const regions = [...new Set(mine.map((r) => r.country).filter((c): c is string => !!c))].filter((r) => HOSTED.includes(r as RegionCode)) as RegionCode[];
      setRecCountries(regions);
      const c: Record<string, number> = {};
      for (const r of mine) if (r.country) c[`${r.country}:${r.category}.${r.type}`] = (c[`${r.country}:${r.category}.${r.type}`] ?? 0) + 1;
      setCounts(c);
    }).catch(() => undefined);
  }, [personId]);
  useEffect(() => { load(); }, [load]);

  const countries = useMemo(() => [...new Set([homeRegion, ...profiles, ...recCountries, ...added])], [homeRegion, profiles, recCountries, added]);
  const category = INFO_LIBRARY.find((x) => x.id === catId) ?? INFO_LIBRARY[0]!;
  const typesHere = category.types.filter((t) => !t.regions || t.regions.includes(country));
  const countFor = (cat: string, type: string) => counts[`${country}:${cat}.${type}`] ?? 0;
  const countForCat = (cat: string) => INFO_LIBRARY.find((c) => c.id === cat)!.types.reduce((n, t) => n + countFor(cat, t.id), 0);
  const totalForCountry = (r: RegionCode) => Object.entries(counts).filter(([k]) => k.startsWith(`${r}:`)).reduce((n, [, v]) => n + v, 0);

  const addCountry = (label: string) => {
    const r = LABEL_TO_REGION[label];
    if (!r || countries.includes(r)) return;
    setAdded((a) => [...a, r]);
    setCountry(r);
    setSel(null);
  };

  return (
    <section className="anv-card" style={{ padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
        <span style={{ width: 30, height: 30, borderRadius: 9, background: 'var(--fam-accent,#4F46E5)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="folder" size={16} color="#fff" /></span>
        <div>
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 740, color: '#101828' }}>Country profiles</h3>
          <div style={{ fontSize: 12, color: '#667085' }}>{personName || 'This person'}’s information, organised by country — documents, address, finance and more. A passport sits under <b>Identity</b>.</div>
        </div>
      </div>

      {/* Trust signal — accurate to the implementation (sealed at rest, IDs blind-indexed). */}
      <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start', margin: '12px 0 0', padding: '10px 12px', borderRadius: 10, background: '#ECFDF3', border: '1px solid #A6F4C5' }}>
        <Icon name="shield-check" size={15} color="#067647" />
        <div style={{ fontSize: 11.5, color: '#067647', lineHeight: 1.45 }}>
          <b>Encrypted &amp; private.</b> Each country profile’s records and uploaded scans are sealed at rest under your family’s key, stored in that country’s region. Passport and ID numbers are kept only as a one-way index — never in the clear.
        </div>
      </div>

      {/* Country profile tabs (min one) + add another country. */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '16px 0 4px' }}>
        {countries.map((r) => {
          const on = country === r;
          const n = totalForCountry(r);
          return (
            <button key={r} type="button" onClick={() => { setCountry(r); setSel(null); }}
              className="anv-btn" style={on ? { borderColor: 'var(--fam-accent,#4F46E5)', color: '#3730A3', background: 'rgba(99,102,241,.06)', fontWeight: 700 } : undefined}>
              {REGION_LABEL[r] ?? r}{n ? <span style={{ marginLeft: 6, fontSize: 11, color: '#5B21B6', background: 'rgba(91,33,182,.10)', borderRadius: 999, padding: '1px 7px' }}>{n}</span> : null}
            </button>
          );
        })}
        <div style={{ minWidth: 210 }}>
          <LibraryField field={ADD_COUNTRY_FIELD} country={country} value="Add a country…" onChange={addCountry} />
        </div>
      </div>

      {/* Category tree for the selected country profile. */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '14px 0 12px' }}>
        {INFO_LIBRARY.map((c) => {
          const on = catId === c.id;
          const n = countForCat(c.id);
          return (
            <button key={c.id} type="button" onClick={() => { setCatId(c.id); setSel(null); }}
              className="anv-btn" style={{ fontSize: 12.5, ...(on ? { borderColor: 'var(--fam-accent,#4F46E5)', color: '#3730A3', background: 'rgba(99,102,241,.06)', fontWeight: 700 } : {}) }}>
              {c.label}{n ? <span style={{ marginLeft: 5, fontSize: 10.5, color: '#5B21B6' }}>· {n}</span> : null}
            </button>
          );
        })}
      </div>

      {/* Types within the selected category, then the records for the chosen type. */}
      <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: sel ? 14 : 0 }}>
        {typesHere.map((t) => {
          const on = sel?.type === t.id;
          const n = countFor(category.id, t.id);
          return (
            <button key={t.id} type="button" onClick={() => setSel({ category: category.id, type: t.id, label: t.label, sensitive: !!t.sensitive })}
              className="anv-btn" style={{ fontSize: 12.5, ...(on ? { borderColor: '#4F46E5', color: '#3730A3', background: 'rgba(99,102,241,.06)', fontWeight: 700 } : {}) }}>
              {t.sensitive ? <Icon name="shield-check" size={12} color={on ? '#4F46E5' : '#98A2B3'} /> : null} {t.label}{n ? <span style={{ marginLeft: 4, color: '#5B21B6', fontSize: 11 }}>{n}</span> : null}
            </button>
          );
        })}
      </div>

      {sel ? (
        <RecordTypePanel key={`${country}:${sel.type}`} category={sel.category} type={sel.type} label={sel.label}
          personId={personId} personLabel={personName} country={country} onChanged={load}
          canEdit={sel.sensitive ? canEditSensitive : canEdit} />
      ) : (
        <div style={{ padding: 16, borderRadius: 10, background: '#F8FAFC', border: '1px dashed #E2E8F0', fontSize: 12.5, color: '#667085' }}>
          Pick a type above (e.g. <b>Passport</b> under Identity) to view and add {personName || 'this person'}’s {REGION_LABEL[country] ?? country} records.
        </div>
      )}
    </section>
  );
}
