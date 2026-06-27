'use client';

// Responsive family-app shell: sidebar (desktop), hamburger drawer + bottom-nav (mobile).
// Active route highlight via usePathname. Wraps content in ThemeProvider so anv-* controls
// render. Onboarding state comes from the root provider.

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { ThemeProvider } from '@anvaya/ui-web';
import { FAMILY_MENU, FAMILY_SECTIONS, SECTION_ORDER } from '@/lib/family-menu';
import { INFO_LIBRARY } from '@/lib/info-library';
import type { RegionCode } from '@anvaya/contracts';
import { Breadcrumbs } from '@/components/family/Breadcrumbs';
import { AccountSwitcher } from '@/components/family/AccountSwitcher';
import { useOnboarding } from '@/context/onboarding';
import { api, apiEnabled } from '@/lib/api';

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

// The Information-Library categories → types, nested under the "Information library" nav item
// (the middle column is gone; this IS the library menu). Selecting a type routes to the library
// with ?cat=&type=, which the page renders full-width.
function LibraryTree({ region, onNavigate }: { region: RegionCode; onNavigate?: () => void }) {
  const [open, setOpen] = useState<Record<string, boolean>>({}); // all categories collapsed by default
  const inRegion = (t: { regions?: RegionCode[] }) => !t.regions || t.regions.includes(region);
  return (
    <div className="fam-libtree">
      {INFO_LIBRARY.map((cat) => {
        const types = cat.types.filter(inRegion);
        if (!types.length) return null;
        const isOpen = !!open[cat.id];
        return (
          <div key={cat.id} className="fam-libcat-wrap">
            <button type="button" className="fam-libcat" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [cat.id]: !o[cat.id] }))}>
              <span className="fam-libcat-ico" style={{ background: cat.accent }}><Ico d={cat.icon} /></span>
              <span className="fam-libcat-label">{cat.label}</span>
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

function NavLinks({ pathname, region, onNavigate }: { pathname: string; region: RegionCode; onNavigate?: () => void }) {
  return (
    <>
      {SECTION_ORDER.map((section) => {
        const items = FAMILY_MENU.filter((m) => m.section === section).sort((a, b) => a.sequence - b.sequence);
        if (!items.length) return null;
        return (
          <div key={section} className="fam-nav-group">
            <p className="fam-nav-heading" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {FAMILY_SECTIONS[section]}
              {section === 'profile' && (
                <span title="Showing non-sensitive information (Level 0). Sensitive levels (1–3) will need a PIN / OTP." style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.04em', color: '#7C3AED', background: 'rgba(124,58,237,.12)', borderRadius: 999, padding: '1px 6px' }}>LEVEL 0</span>
              )}
            </p>
            {items.map((m) => {
              const active = pathname === m.href;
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
      <div className="fam-shell">
        <aside className={`fam-sidebar${open ? ' is-open' : ''}`}>
          <Link href="/app" className="fam-brand" onClick={() => setOpen(false)}>
            <span className="fam-brand-mark"><BrandGlyph size={22} /></span>
            <span><strong>Anvaya</strong><span className="fam-brand-sub">your family, organised</span></span>
          </Link>
          <NavLinks pathname={pathname} region={region} onNavigate={() => setOpen(false)} />
          <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6, color: 'var(--fam-ink)' }}>
            <div style={{ padding: '0 4px' }}>
              <AccountSwitcher activeCircleId={account?.circle.circleId} />
            </div>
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
    </ThemeProvider>
  );
}
