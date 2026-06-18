// Admin console navigation — modelled on the OneFabric `MenuItem` shape
// (packages/contracts/src/types/catalog-presentation.ts: name/displayName/url/icon/
// sequence/parent). This is navigation metadata, not business data. Items marked
// `soon` are part of the designed admin surface but not yet built.

export type AdminMenuStatus = 'live' | 'soon';
export type AdminSection = 'platform' | 'backoffice';

export interface AdminMenuItem {
  id: string;
  label: string;
  href: string;
  section: AdminSection;
  status: AdminMenuStatus;
  /** SVG path data (24x24, stroke) for the menu icon. */
  icon: string;
  sequence: number;
}

export const ADMIN_SECTIONS: Record<AdminSection, string> = {
  platform: 'Platform',
  backoffice: 'Back-office',
};

export const ADMIN_MENU: AdminMenuItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    href: '/admin',
    section: 'platform',
    status: 'live',
    sequence: 1,
    icon: 'M4 6h16M4 12h16M4 18h10',
  },
  {
    id: 'catalogue',
    label: 'OneFabric Catalogue',
    href: '/admin/catalogue',
    section: 'platform',
    status: 'live',
    sequence: 2,
    icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4',
  },
  {
    id: 'library',
    label: 'Control Library',
    href: '/admin/library',
    section: 'platform',
    status: 'live',
    sequence: 3,
    icon: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h6a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zM16 14h3a1 1 0 011 1v4a1 1 0 01-1 1h-3a1 1 0 01-1-1v-4a1 1 0 011-1z',
  },
  {
    id: 'record',
    label: 'Person form (sample)',
    href: '/admin/record',
    section: 'platform',
    status: 'live',
    sequence: 4,
    icon: 'M9 12h6m-6 4h6m2 4H7a2 2 0 01-2-2V5a2 2 0 012-2h7l5 5v11a2 2 0 01-2 2z',
  },
  {
    id: 'glossary',
    label: 'Glossary',
    href: '/admin/glossary',
    section: 'platform',
    status: 'live',
    sequence: 5,
    icon: 'M12 6.5A2.5 2.5 0 0114.5 4H20v14h-5.5a2.5 2.5 0 00-2.5 2.5M12 6.5A2.5 2.5 0 009.5 4H4v14h5.5a2.5 2.5 0 012.5 2.5M12 6.5v14',
  },
  {
    id: 'families',
    label: 'Tenants & Families',
    href: '/admin/families',
    section: 'backoffice',
    status: 'live',
    sequence: 4,
    icon: 'M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 10-4 0M17 7a3 3 0 11-6 0 3 3 0 016 0z',
  },
  {
    id: 'users',
    label: 'Users & Roles',
    href: '/admin/users',
    section: 'backoffice',
    status: 'live',
    sequence: 5,
    icon: 'M12 11a4 4 0 100-8 4 4 0 000 8zM6 21v-2a4 4 0 014-4h4a4 4 0 014 4v2',
  },
  {
    id: 'audit',
    label: 'Audit Log',
    href: '/admin/audit',
    section: 'backoffice',
    status: 'live',
    sequence: 6,
    icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  },
  {
    id: 'secrets',
    label: 'Secrets & Keys',
    href: '/admin/secrets',
    section: 'backoffice',
    status: 'live',
    sequence: 7,
    icon: 'M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z',
  },
];
