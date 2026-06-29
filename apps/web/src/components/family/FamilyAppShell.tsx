'use client';

// Responsive family-app shell: sidebar (desktop), hamburger drawer + bottom-nav (mobile).
// Active route highlight via usePathname. Wraps content in ThemeProvider so anv-* controls
// render. Onboarding state comes from the root provider.

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { ThemeProvider } from '@anvaya/ui-web';
import { FAMILY_MENU, FAMILY_SECTIONS, SECTION_ORDER } from '@/lib/family-menu';
import { INFO_LIBRARY, CATEGORY_LEVEL, type AccessLevel } from '@/lib/info-library';
import { ACCESS_LEVELS_ENABLED } from '@/lib/feature-flags';
import type { RegionCode } from '@anvaya/contracts';
import { Breadcrumbs } from '@/components/family/Breadcrumbs';
import { useOnboarding } from '@/context/onboarding';
import { AccessLevelProvider, useAccessLevel } from '@/context/access-level';
import { api, apiEnabled } from '@/lib/api';

// Hosted countries → their region cell (mirrors the wizard/profile mapping).
const COUNTRY_REGION: Record<string, RegionCode> = { India: 'IN', 'United Kingdom': 'UK', 'United States': 'US' };

// Resolve the COUNTRY of the currently-selected profile so the Information Library tree loads that
// country's document types (India profile → Indian types, UK → UK types). Selection follows the
// route: /app/family/{id} is that member; anything else is your own profile. Falls back to the
// account region while loading or on error.
function useActiveProfileRegion(pathname: string, fallback: RegionCode): RegionCode {
  const [region, setRegion] = useState<RegionCode>(fallback);
  useEffect(() => {
    if (!apiEnabled()) { setRegion(fallback); return; }
    let cancelled = false;
    const m = pathname.match(/^\/app\/family\/([^/]+)/);
    const personId = m && m[1] && m[1] !== 'new' ? m[1] : null;
    (async () => {
      try {
        if (personId) {
          const me = await api.me();
          if (!me.circleId) return;
          const d = await api.family.memberDetail(me.circleId, personId);
          const r = (d.countryOfResidence && COUNTRY_REGION[d.countryOfResidence]) || d.region || fallback;
          if (!cancelled) setRegion(r);
        } else {
          const me = await api.profile.me();
          const c = me.person?.attributes?.countryOfResidence;
          const r = (typeof c === 'string' && COUNTRY_REGION[c]) || (me.user?.region as RegionCode) || fallback;
          if (!cancelled) setRegion(r);
        }
      } catch { if (!cancelled) setRegion(fallback); }
    })();
    return () => { cancelled = true; };
  }, [pathname, fallback]);
  return region;
}

function Ico({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

// The Anvaya logo glyph (white-on-tile): a family triad — a parent node linked to two descendants,
// forming an "A". Rendered inside the gradient brand tile (.fam-brand-mark provides the tile).
function BrandGlyph({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <g stroke="#fff" strokeWidth="4" strokeLinecap="round">
        <path d="M32 18 L19 47" /><path d="M32 18 L45 47" /><path d="M23.5 37 L40.5 37" />
      </g>
      <g fill="#fff"><circle cx="32" cy="17.5" r="5.6" /><circle cx="18.5" cy="47" r="5.6" /><circle cx="45.5" cy="47" r="5.6" /></g>
    </svg>
  );
}

// Profile switcher — "My profile" becomes a dropdown of the profiles you can view/manage (yourself
// + your family members). Default is your own; selecting a member opens their profile. The
// Information Library below then loads for the selected profile's country.
function ProfileSwitcher({ fullName, active, onNavigate }: { fullName: string; active: boolean; onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState<{ personId: string; name: string }[]>([]);
  useEffect(() => {
    if (!apiEnabled()) return;
    api.me().then((m) => {
      if (m.circleId) api.family.relatives(m.circleId).then((rs) => setMembers(rs.map((r) => ({ personId: r.personId, name: r.name })))).catch(() => undefined);
    }).catch(() => undefined);
  }, []);
  return (
    <div className="fam-libcat-wrap">
      <button type="button" className={`fam-nav-item${active ? ' is-active' : ''}`} style={{ width: '100%' }} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Ico d="M12 12a4 4 0 100-8 4 4 0 000 8zM6 20a6 6 0 0112 0" />
        <span style={{ flex: 1, textAlign: 'left' }}>My profile</span>
        <svg className={`fam-libcat-chev${open ? ' is-open' : ''}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
      </button>
      {open && (
        <div className="fam-libtypes">
          <Link href="/app/profile" onClick={() => { setOpen(false); onNavigate?.(); }} className="fam-libtype"><b>My profile</b>{fullName ? ` · ${fullName}` : ''}</Link>
          {members.map((m) => (
            <Link key={m.personId} href={`/app/family/${m.personId}`} onClick={() => { setOpen(false); onNavigate?.(); }} className="fam-libtype">{m.name}</Link>
          ))}
          {members.length === 0 && <span className="fam-libtype" style={{ opacity: 0.6 }}>No other profiles yet</span>}
        </div>
      )}
    </div>
  );
}

// Sensitivity level selector (0–3). Level 0 = open (default). Raising to 1–3 requires a step-up
// (PIN · +OTP · +password); the active level auto-reverts to 0 after inactivity. Wired to the
// AccessLevelProvider, which gates the Information Library categories.
const LEVEL_NAMES = ['Open', 'Personal', 'Sensitive', 'Restricted'];
const LEVEL_STEPUP = ['', 'PIN', 'PIN + OTP', 'PIN + OTP + password'];
function LevelSelector() {
  const [open, setOpen] = useState(false);
  const { level, requestLevel } = useAccessLevel();
  return (
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <button type="button" onClick={() => setOpen((o) => !o)} title="Information access level — click to change (0–3)"
        style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.04em', color: '#7C3AED', background: 'rgba(124,58,237,.12)', borderRadius: 999, padding: '2px 8px', border: 'none', cursor: 'pointer' }}>
        LEVEL {level} ▾
      </button>
      {open && (
        <div style={{ position: 'absolute', top: '130%', left: 0, zIndex: 30, minWidth: 200, background: '#fff', border: '1px solid #E4E7EC', borderRadius: 10, boxShadow: '0 10px 28px rgba(16,24,40,.18)', padding: 6 }}>
          {[0, 1, 2, 3].map((n) => (
            <button key={n} type="button" onClick={() => { setOpen(false); requestLevel(n as AccessLevel); }}
              style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', textAlign: 'left', border: 'none', background: n === level ? 'rgba(124,58,237,.08)' : 'transparent', borderRadius: 8, padding: '7px 9px', cursor: 'pointer', fontSize: 12, color: '#1F2A3D' }}>
              <b>L{n}</b> {LEVEL_NAMES[n]}{n > level ? <span style={{ marginLeft: 'auto', fontSize: 10, color: '#98A2B3' }}>🔒 {LEVEL_STEPUP[n]}</span> : n > 0 && n <= level ? <span style={{ marginLeft: 'auto', fontSize: 10, color: '#067647' }}>unlocked</span> : null}</button>
          ))}
          <p style={{ margin: '4px 6px 2px', fontSize: 10.5, color: '#98A2B3', lineHeight: 1.4 }}>Higher levels reveal sensitive info and step up (PIN · OTP · password). Auto-locks after inactivity.</p>
        </div>
      )}
    </span>
  );
}

// The Information-Library categories → types, nested under the "Information library" nav item
// (the middle column is gone; this IS the library menu). Selecting a type routes to the library
// with ?cat=&type=, which the page renders full-width.
const LEVEL_PILL: Record<AccessLevel, { bg: string; fg: string }> = {
  0: { bg: '#E7F6EC', fg: '#067647' }, 1: { bg: '#FEF7E6', fg: '#9A6700' },
  2: { bg: '#FFEDD5', fg: '#B54708' }, 3: { bg: '#FEE4E2', fg: '#B42318' },
};

function LibraryTree({ region, onNavigate }: { region: RegionCode; onNavigate?: () => void }) {
  const [open, setOpen] = useState<Record<string, boolean>>({}); // all categories collapsed by default
  const { level } = useAccessLevel();
  const inRegion = (t: { regions?: RegionCode[] }) => !t.regions || t.regions.includes(region);
  // Only show categories AT OR BELOW the current access level. At L0 (default) only L0 items show
  // (Utilities, Subscriptions); raising the LEVEL (with step-up) reveals the higher-level items.
  const visible = INFO_LIBRARY.filter((cat) => ((CATEGORY_LEVEL[cat.id] ?? 0) as AccessLevel) <= level && cat.types.some(inRegion));
  return (
    <div className="fam-libtree">
      <Link href="/app/library" onClick={onNavigate} className="fam-libtype fam-lib-seeall">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
        <b>See all</b>
      </Link>
      {visible.length === 0 && <p style={{ margin: '4px 8px', fontSize: 11.5, color: '#98A2B3', lineHeight: 1.4 }}>Raise your LEVEL above to reveal more of your library.</p>}
      {visible.map((cat) => {
        const types = cat.types.filter(inRegion);
        const catLevel = (CATEGORY_LEVEL[cat.id] ?? 0) as AccessLevel;
        const isOpen = !!open[cat.id];
        const pill = LEVEL_PILL[catLevel];
        return (
          <div key={cat.id} className="fam-libcat-wrap">
            <button type="button" className="fam-libcat" aria-expanded={isOpen}
              onClick={() => setOpen((o) => ({ ...o, [cat.id]: !o[cat.id] }))}>
              <span className="fam-libcat-ico" style={{ background: cat.accent }}><Ico d={cat.icon} /></span>
              <span className="fam-libcat-label">{cat.label}</span>
              {ACCESS_LEVELS_ENABLED && catLevel > 0 && (
                <span style={{ fontSize: 9.5, fontWeight: 800, padding: '1px 6px', borderRadius: 999, background: pill.bg, color: pill.fg, letterSpacing: '.02em' }}>L{catLevel}</span>
              )}
              <svg className={`fam-libcat-chev${isOpen ? ' is-open' : ''}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
            </button>
            {isOpen && (
              <div className="fam-libtypes">
                {types.map((t) => (
                  <Link key={t.id} href={`/app/library?cat=${cat.id}&type=${t.id}`} onClick={onNavigate} className="fam-libtype">{t.label}</Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function NavLinks({ pathname, region, fullName, onNavigate }: { pathname: string; region: RegionCode; fullName: string; onNavigate?: () => void }) {
  return (
    <>
      {SECTION_ORDER.map((section) => {
        const items = FAMILY_MENU.filter((m) => m.section === section).sort((a, b) => a.sequence - b.sequence);
        if (!items.length) return null;
        return (
          <div key={section} className="fam-nav-group">
            <p className="fam-nav-heading" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {FAMILY_SECTIONS[section]}
              {section === 'profile' && ACCESS_LEVELS_ENABLED && <LevelSelector />}
            </p>
            {items.map((m) => {
              const active = pathname === m.href;
              if (m.id === 'profile') {
                return <ProfileSwitcher key={m.id} fullName={fullName} active={active} {...(onNavigate ? { onNavigate } : {})} />;
              }
              if (m.status === 'soon') {
                return (
                  <span key={m.id} className="fam-nav-item is-soon"><Ico d={m.icon} />{m.label}<span className="fam-soon-tag">soon</span></span>
                );
              }
              return (
                <div key={m.id}>
                  <Link href={m.href} onClick={onNavigate} className={`fam-nav-item${active ? ' is-active' : ''}`}>
                    <Ico d={m.icon} />{m.label}
                  </Link>
                  {/* The library categories live UNDER the Information-library item. */}
                  {m.id === 'library' && <LibraryTree region={region} onNavigate={onNavigate} />}
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}

export function FamilyAppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { account, fullName, signOut, region } = useOnboarding();
  // The Information Library follows the SELECTED profile's country, not just the account region.
  const activeRegion = useActiveProfileRegion(pathname, region);
  const [open, setOpen] = useState(false);

  const handleSignOut = async () => {
    if (apiEnabled()) { try { await api.logout(); } catch { /* clear locally regardless */ } }
    signOut();
    router.push('/login');
  };
  // Explicit daily-use set for the mobile bottom bar (not just the first four).
  const BOTTOM_IDS = ['overview', 'messages', 'family', 'profile'];
  const bottom = BOTTOM_IDS.map((id) => FAMILY_MENU.find((m) => m.id === id)).filter((m): m is (typeof FAMILY_MENU)[number] => Boolean(m));

  return (
    <ThemeProvider>
      <AccessLevelProvider>
      <div className="fam-shell">
        <aside className={`fam-sidebar${open ? ' is-open' : ''}`}>
          <Link href="/app" className="fam-brand" onClick={() => setOpen(false)}>
            <span className="fam-brand-mark"><BrandGlyph size={22} /></span>
            <span><strong>Anvaya</strong><span className="fam-brand-sub">your family, organised</span></span>
          </Link>
          <NavLinks pathname={pathname} region={activeRegion} fullName={fullName || ''} onNavigate={() => setOpen(false)} />
          <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6, color: 'var(--fam-ink)' }}>
            {account && (
              <div className="fam-account" style={{ marginTop: 0 }}>
                <span className="fam-account-av">{(fullName || 'A').slice(0, 1).toUpperCase()}</span>
                <span className="fam-account-name">{fullName || 'Your account'}</span>
                <button type="button" className="fam-signout" onClick={handleSignOut} aria-label="Sign out" title="Sign out">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" /></svg>
                </button>
              </div>
            )}
          </div>
        </aside>
        {open ? <div className="fam-drawer-backdrop" onClick={() => setOpen(false)} /> : null}

        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="fam-topbar">
            <button type="button" className="fam-burger" aria-label="Open menu" onClick={() => setOpen(true)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#101828" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </button>
            <Link href="/app" className="fam-brand-mark" style={{ width: 30, height: 30, textDecoration: 'none', flexShrink: 0 }}><BrandGlyph size={18} /></Link>
            <Breadcrumbs />
          </div>
          <main className="fam-content">
            <div className="fam-crumbs-desktop"><Breadcrumbs /></div>
            {children}
          </main>
        </div>

        <nav className="fam-bottom-nav">
          {bottom.map((m) => (
            <Link key={m.id} href={m.href} className={pathname === m.href ? 'is-active' : ''}>
              <Ico d={m.icon} />{m.label.split(' ')[0]}
            </Link>
          ))}
        </nav>
      </div>
      </AccessLevelProvider>
    </ThemeProvider>
  );
}
