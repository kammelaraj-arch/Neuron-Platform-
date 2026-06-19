'use client';

// Breadcrumbs — always visible (desktop AND mobile), derived from the route. Gives a
// you-are-here trail back to the dashboard. Labels come from the family menu so they stay
// in sync with navigation.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FAMILY_MENU } from '@/lib/family-menu';

const EXTRA_LABELS: Record<string, string> = {
  '/app/library': 'Information library',
};

function labelFor(href: string): string {
  return FAMILY_MENU.find((m) => m.href === href)?.label ?? EXTRA_LABELS[href] ?? href.split('/').pop()!.replace(/-/g, ' ');
}

export function Breadcrumbs() {
  const pathname = usePathname();
  if (!pathname || pathname === '/app') {
    return (
      <nav className="fam-crumbs" aria-label="Breadcrumb">
        <span className="is-current">Overview</span>
      </nav>
    );
  }
  return (
    <nav className="fam-crumbs" aria-label="Breadcrumb">
      <Link href="/app">Home</Link>
      <span className="fam-crumb-sep" aria-hidden="true">/</span>
      <span className="is-current">{labelFor(pathname)}</span>
    </nav>
  );
}
