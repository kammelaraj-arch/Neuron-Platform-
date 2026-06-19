'use client';

// Responsive family-app shell: sidebar (desktop), hamburger drawer + bottom-nav (mobile).
// Active route highlight via usePathname. Wraps content in ThemeProvider so anv-* controls
// render. Onboarding state comes from the root provider.

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ThemeProvider } from '@anvaya/ui-web';
import { FAMILY_MENU, FAMILY_SECTIONS, type FamilySection } from '@/lib/family-menu';
import { Breadcrumbs } from '@/components/family/Breadcrumbs';

const SECTION_ORDER: FamilySection[] = ['main', 'finances', 'connections'];

function Ico({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <>
      {SECTION_ORDER.map((section) => {
        const items = FAMILY_MENU.filter((m) => m.section === section).sort((a, b) => a.sequence - b.sequence);
        if (!items.length) return null;
        return (
          <div key={section} className="fam-nav-group">
            <p className="fam-nav-heading">{FAMILY_SECTIONS[section]}</p>
            {items.map((m) => {
              const active = pathname === m.href;
              if (m.status === 'soon') {
                return (
                  <span key={m.id} className="fam-nav-item is-soon"><Ico d={m.icon} />{m.label}<span className="fam-soon-tag">soon</span></span>
                );
              }
              return (
                <Link key={m.id} href={m.href} onClick={onNavigate} className={`fam-nav-item${active ? ' is-active' : ''}`}>
                  <Ico d={m.icon} />{m.label}
                </Link>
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
  const [open, setOpen] = useState(false);
  // Explicit daily-use set for the mobile bottom bar (not just the first four).
  const BOTTOM_IDS = ['overview', 'library', 'family', 'connections'];
  const bottom = BOTTOM_IDS.map((id) => FAMILY_MENU.find((m) => m.id === id)).filter((m): m is (typeof FAMILY_MENU)[number] => Boolean(m));

  return (
    <ThemeProvider>
      <div className="fam-shell">
        <aside className={`fam-sidebar${open ? ' is-open' : ''}`}>
          <Link href="/app" className="fam-brand" onClick={() => setOpen(false)}>
            <span className="fam-brand-mark">A</span>
            <span><strong>Anvaya</strong><span className="fam-brand-sub">your family, organised</span></span>
          </Link>
          <NavLinks pathname={pathname} onNavigate={() => setOpen(false)} />
        </aside>
        {open ? <div className="fam-drawer-backdrop" onClick={() => setOpen(false)} /> : null}

        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="fam-topbar">
            <button type="button" className="fam-burger" aria-label="Menu" onClick={() => setOpen(true)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#101828" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </button>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span className="fam-brand-mark" style={{ width: 26, height: 26, fontSize: 14 }}>A</span>
              <strong style={{ fontSize: 15, color: '#101828' }}>Anvaya</strong>
            </span>
          </div>
          <main className="fam-content">
            <Breadcrumbs />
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
