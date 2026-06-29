'use client';

// Profiles dashboard — country by country. Each country the family relates to gets a section listing
// the actual RECORDS held there (passports, banks, OCI…) across ALL people in that country, grouped
// by information type, and gated by the current access LEVEL (e.g. L3 reveals Identity/Finance/Health).
// Records are aggregated for the family circle across every region cell, then grouped by their country.

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { RegionCode } from '@anvaya/contracts';
import { api, apiEnabled, type RecordItem, type Relative } from '@/lib/api';
import { INFO_LIBRARY, CATEGORY_LEVEL, type AccessLevel } from '@/lib/info-library';
import { ACCESS_LEVELS_ENABLED } from '@/lib/feature-flags';
import { useAccessLevel } from '@/context/access-level';

const COUNTRY: Record<string, { name: string; flag: string }> = {
  IN: { name: 'India', flag: '🇮🇳' }, UK: { name: 'United Kingdom', flag: '🇬🇧' }, US: { name: 'United States', flag: '🇺🇸' },
};
const REGION_ORDER: RegionCode[] = ['UK', 'IN', 'US'];
const catMeta = (id: string) => INFO_LIBRARY.find((c) => c.id === id);

export default function ProfilesDashboard() {
  const { level } = useAccessLevel();
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [nameOf, setNameOf] = useState<Record<string, string>>({});
  const [regionOf, setRegionOf] = useState<Record<string, RegionCode>>({});
  const [activeRegion, setActiveRegion] = useState<RegionCode>('UK');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!apiEnabled()) { setLoading(false); return; }
    (async () => {
      try {
        const me = await api.me();
        setActiveRegion(me.region);
        const [recs, prof, rels] = await Promise.all([
          api.records.list().catch(() => [] as RecordItem[]),
          api.profile.me().catch(() => null),
          me.circleId ? api.family.relatives(me.circleId).catch(() => [] as Relative[]) : Promise.resolve([] as Relative[]),
        ]);
        const names: Record<string, string> = {};
        const regions: Record<string, RegionCode> = {};
        if (prof?.person) { names[prof.person.id] = `${prof.person.displayName || 'You'} (You)`; regions[prof.person.id] = me.region; }
        for (const r of rels) { names[r.personId] = r.name; if (r.region) regions[r.personId] = r.region; }
        setRecords(recs); setNameOf(names); setRegionOf(regions);
      } finally { setLoading(false); }
    })();
  }, []);

  // country -> categoryId -> records[], gated by the current level.
  const grouped = useMemo(() => {
    const out = new Map<RegionCode, Map<string, RecordItem[]>>();
    for (const rec of records) {
      const catLevel = (CATEGORY_LEVEL[rec.category] ?? 0) as AccessLevel;
      if (catLevel > level) continue; // hidden until the level is raised
      const country = ((rec.country || (rec.personId && regionOf[rec.personId]) || activeRegion) as RegionCode);
      const byCat = out.get(country) ?? out.set(country, new Map()).get(country)!;
      (byCat.get(rec.category) ?? byCat.set(rec.category, []).get(rec.category)!).push(rec);
    }
    return out;
  }, [records, level, regionOf, activeRegion]);

  const personName = (id: string | null) => (id && nameOf[id]) || 'Family';
  const regions = REGION_ORDER.filter((r) => grouped.has(r));

  return (
    <div>
      <h1 className="fam-h1">Profiles</h1>
      <p className="fam-lead">Your family by country — the information held in each, for your current access level (L{level}). Raise the LEVEL (top of Profiles) to reveal more sensitive types like Identity, Finance and Health.</p>

      {!apiEnabled() ? (
        <div className="anv-card" style={{ padding: 18 }}>Sign in with the live app to see your profiles.</div>
      ) : loading ? (
        <div className="anv-card" style={{ padding: 18 }}>Loading…</div>
      ) : records.length === 0 ? (
        <div className="anv-card" style={{ padding: 18 }}>No information added yet. Open the <Link href="/app/library" style={{ color: '#4F46E5', fontWeight: 700 }}>Information library</Link> to add documents.</div>
      ) : regions.length === 0 ? (
        <div className="anv-card" style={{ padding: 18 }}>Nothing visible at Level {level}. Raise your LEVEL to reveal your information.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {regions.map((region) => {
            const byCat = grouped.get(region)!;
            const total = [...byCat.values()].reduce((n, a) => n + a.length, 0);
            const cats = INFO_LIBRARY.filter((c) => byCat.has(c.id)); // ordered like the library
            return (
              <section key={region} className="anv-card" style={{ padding: 0, overflow: 'hidden', border: '1px solid var(--fam-line)', borderRadius: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px', borderBottom: '1px solid var(--fam-line,#EEF1F5)' }}>
                  <span style={{ fontSize: 22 }}>{COUNTRY[region]?.flag ?? '🌐'}</span>
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#101828', flex: 1 }}>{COUNTRY[region]?.name ?? region}</h2>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#3538CD', background: '#EEF4FF', borderRadius: 999, padding: '3px 10px' }}>{total} {total === 1 ? 'item' : 'items'}</span>
                </div>

                <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {cats.map((c) => {
                    const items = byCat.get(c.id)!;
                    const lvl = (CATEGORY_LEVEL[c.id] ?? 0) as AccessLevel;
                    return (
                      <div key={c.id}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 9 }}>
                          <span style={{ width: 22, height: 22, borderRadius: 7, display: 'grid', placeItems: 'center', background: c.accent }}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={c.icon} /></svg>
                          </span>
                          <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#1F2A3D' }}>{c.label}</h3>
                          {ACCESS_LEVELS_ENABLED && lvl > 0 && <span style={{ fontSize: 9.5, fontWeight: 800, padding: '1px 6px', borderRadius: 999, background: '#FEE4E2', color: '#B42318' }}>L{lvl}</span>}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8 }}>
                          {items.map((rec) => (
                            <Link key={rec.id} href={`/app/library?cat=${rec.category}&type=${rec.type}`}
                              style={{ display: 'flex', flexDirection: 'column', gap: 2, background: '#F8FAFC', border: '1px solid var(--fam-line,#EAECF0)', borderRadius: 12, padding: '10px 12px', textDecoration: 'none' }}>
                              <span style={{ fontSize: 13.5, fontWeight: 700, color: '#101828', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{rec.title || rec.type}</span>
                              <span style={{ fontSize: 11.5, color: '#667085' }}>{personName(rec.personId)}</span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
