'use client';

import { usePathname } from 'next/navigation';
import { ADMIN_MENU, ADMIN_SECTIONS, type AdminSection } from '@/lib/admin-menu';

const SECTION_ORDER: AdminSection[] = ['platform', 'fabric', 'operations', 'backoffice', 'docs'];

function MenuIcon({ d }: { d: string }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <nav aria-label="Admin navigation" className="admin-sidebar">
      <a href="/" className="admin-brand">
        <span className="admin-brand-mark">A</span>
        <span>
          <strong>Anvaya</strong>
          <span className="admin-brand-sub">Admin Console</span>
        </span>
      </a>

      {SECTION_ORDER.map((section) => {
        const items = ADMIN_MENU.filter((m) => m.section === section).sort(
          (a, b) => a.sequence - b.sequence,
        );
        return (
          <div key={section} className="admin-nav-group">
            <p className="admin-nav-heading">{ADMIN_SECTIONS[section]}</p>
            {items.map((item) => {
              const active =
                item.href === '/admin'
                  ? pathname === '/admin'
                  : pathname === item.href || pathname.startsWith(item.href + '/');
              if (item.status === 'soon') {
                return (
                  <span key={item.id} className="admin-nav-item is-soon" aria-disabled="true">
                    <MenuIcon d={item.icon} />
                    <span>{item.label}</span>
                    <span className="admin-soon-tag">soon</span>
                  </span>
                );
              }
              return (
                <a
                  key={item.id}
                  href={item.href}
                  className={`admin-nav-item${active ? ' is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                >
                  <MenuIcon d={item.icon} />
                  <span>{item.label}</span>
                </a>
              );
            })}
          </div>
        );
      })}

      <a href="/" className="admin-nav-item admin-nav-back">
        <MenuIcon d="M10 19l-7-7m0 0l7-7m-7 7h18" />
        <span>Back to portal</span>
      </a>
    </nav>
  );
}
