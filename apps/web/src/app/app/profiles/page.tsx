'use client';

// Profiles dashboard — a country-by-country overview. Each country the account relates to (your own
// country profiles + where your family members live) gets a section showing the people in that
// country and the information types available there, all gated by the current access LEVEL.

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Icon } from '@anvaya/ui-web';
import type { RegionCode } from '@anvaya/contracts';
import { api, apiEnabled, type AccountSummary, type Relative } from '@/lib/api';
import { INFO_LIBRARY, CATEGORY_LEVEL, type AccessLevel } from '@/lib/info-library';
import { useAccessLevel } from '@/context/access-level';

const COUNTRY: Record<string, { name: string; flag: string }> = {
  IN: { name: 'India', flag: '🇮🇳' }, UK: { name: 'United Kingdom', flag: '🇬🇧' }, US: { name: 'United States', flag: '🇺🇸' },
};
const REGION_ORDER: RegionCode[] = ['UK', 'IN', 'US'];

interface Person { personId?: string; name: string; sub: string; photo?: string; documents?: number; href: string; you?: boolean; circleId?: string }

function Avatar({ name, photo, you }: { name: string; photo?: string; you?: boolean }) {
  return (
    <div style={{ width: 40, height: 40, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, display: 'grid', placeItems: 'center', color: '#fff', fontWeight: 800, background: you ? 'linear-gradient(135deg,#4F46E5,#0A84FF)' : 'linear-gradient(135deg,#8B5CF6,#6366F1)' }}>
      {photo ? <img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (name || '?').slice(0, 1).toUpperCase()}
    </div>
  );
}

export default function ProfilesDashboard() {
  const router = useRouter();
  const { level } = useAccessLevel();
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [relatives, setRelatives] = useState<Relative[]>([]);
  const [meName, setMeName] = useState('You');
  const [mePhoto, setMePhoto] = useState<string | undefined>(undefined);
  const [activeCircle, setActiveCircle] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!apiEnabled()) { setLoading(false); return; }
    (async () => {
      try {
        const [accs, me] = await Promise.all([api.accounts().catch(() => []), api.me()]);
        setAccounts(accs); setActiveCircle(me.circleId ?? '');
        const [prof, rels] = await Promise.all([
          api.profile.me().catch(() => null),
          me.circleId ? api.family.relatives(me.circleId).catch(() => []) : Promise.resolve([]),
        ]);
        if (prof?.person) { setMeName(prof.person.displayName || 'You'); const ph = (prof.person.attributes as { photo?: string })?.photo; if (ph) setMePhoto(ph); }
        setRelatives(rels);
      } finally { setLoading(false); }
    })();
  }, []);

  // Group people by country: your own country profiles (accounts) + family members by residency.
  const byCountry = useMemo(() => {
    const map = new Map<RegionCode, Person[]>();
    const push = (r: RegionCode, p: Person) => { (map.get(r) ?? map.set(r, []).get(r)!).push(p); };
    for (const a of accounts) push(a.region, { name: meName, sub: a.isDefault ? 'You · default profile' : 'You', you: true, href: '/app/profile', circleId: a.circleId, ...(mePhoto ? { photo: mePhoto } : {}) });
    for (const m of relatives) {
      const r = (m.region ?? 'UK') as RegionCode;
      push(r, { personId: m.personId, name: m.name, sub: m.label || m.relationship || 'Family member', href: `/app/family/${m.personId}`, ...(m.photo ? { photo: m.photo } : {}), ...(m.documents != null ? { documents: m.documents } : {}) });
    }
    return map;
  }, [accounts, relatives, meName, mePhoto]);

  // Info-type categories available for a country at the current level (region-filtered + level-gated).
  const categoriesFor = (region: RegionCode) =>
    INFO_LIBRARY.filter((c) => ((CATEGORY_LEVEL[c.id] ?? 0) as AccessLevel) <= level && c.types.some((t) => !t.regions || t.regions.includes(region)));

  const openPerson = async (p: Person) => {
    if (p.you && p.circleId && p.circleId !== activeCircle) { try { await api.switchAccount(p.circleId); } catch { /* ignore */ } window.location.href = '/app/profile'; return; }
    router.push(p.href);
  };

  const regions = REGION_ORDER.filter((r) => byCountry.has(r));

  return (
    <div>
      <h1 className="fam-h1">Profiles</h1>
      <p className="fam-lead">Your family by country — the people and the information available in each, for your current access level (L{level}). Raise the LEVEL to reveal more.</p>

      {!apiEnabled() ? (
        <div className="anv-card" style={{ padding: 18 }}>Sign in with the live app to see your profiles.</div>
      ) : loading ? (
        <div className="anv-card" style={{ padding: 18 }}>Loading…</div>
      ) : regions.length === 0 ? (
        <div className="anv-card" style={{ padding: 18 }}>No profiles yet. Add a country profile from <Link href="/app/profile" style={{ color: '#4F46E5', fontWeight: 700 }}>My profile</Link>.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {regions.map((region) => {
            const people = byCountry.get(region) ?? [];
            const cats = categoriesFor(region);
            return (
              <section key={region} className="anv-card" style={{ padding: 0, overflow: 'hidden', border: '1px solid var(--fam-line)', borderRadius: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px', borderBottom: '1px solid var(--fam-line,#EEF1F5)' }}>
                  <span style={{ fontSize: 22 }}>{COUNTRY[region]?.flag ?? '🌐'}</span>
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#101828', flex: 1 }}>{COUNTRY[region]?.name ?? region}</h2>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#3538CD', background: '#EEF4FF', borderRadius: 999, padding: '3px 10px' }}>{people.length} {people.length === 1 ? 'person' : 'people'}</span>
                </div>

                {/* People in this country */}
                <div style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
                  {people.map((p, i) => (
                    <button key={(p.personId ?? p.circleId ?? '') + i} type="button" onClick={() => void openPerson(p)}
                      style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', cursor: 'pointer', background: '#fff', border: '1px solid var(--fam-line,#E4E7EC)', borderRadius: 14, padding: '12px 14px' }}>
                      <Avatar name={p.name} {...(p.photo ? { photo: p.photo } : {})} {...(p.you ? { you: true } : {})} />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#101828', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
                        <span style={{ display: 'block', fontSize: 12, color: '#667085' }}>{p.sub}{p.documents != null ? ` · ${p.documents} doc${p.documents === 1 ? '' : 's'}` : ''}</span>
                      </span>
                      <Icon name="search" size={14} color="#C0C6D0" />
                    </button>
                  ))}
                </div>

                {/* Information types covered for this country at the current level */}
                <div style={{ padding: '0 16px 16px' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: '#98A2B3', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 8 }}>Information available (Level {level})</div>
                  {cats.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12.5, color: '#98A2B3' }}>Raise your LEVEL to reveal information types for this country.</p>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {cats.map((c) => (
                        <Link key={c.id} href={`/app/library?cat=${c.id}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 600, color: '#344054', background: '#F8FAFC', border: '1px solid var(--fam-line,#EAECF0)', borderRadius: 999, padding: '5px 11px', textDecoration: 'none' }}>
                          <span style={{ width: 18, height: 18, borderRadius: 6, display: 'grid', placeItems: 'center', background: c.accent }}>
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={c.icon} /></svg>
                          </span>
                          {c.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
