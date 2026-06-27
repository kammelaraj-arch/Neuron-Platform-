// Admin console navigation — modelled on the OneFabric `MenuItem` shape
// (packages/contracts/src/types/catalog-presentation.ts: name/displayName/url/icon/
// sequence/parent). This is navigation metadata, not business data. Items marked
// `soon` are part of the designed admin surface but not yet built.

export type AdminMenuStatus = 'live' | 'soon';
export type AdminSection = 'platform' | 'fabric' | 'operations' | 'backoffice' | 'docs';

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
  fabric: 'Data Fabric',
  operations: 'Operations',
  backoffice: 'Back-office',
  docs: 'Documentation',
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
    id: 'settings',
    label: 'Admin Settings',
    href: '/admin/settings',
    section: 'platform',
    status: 'live',
    sequence: 1.5,
    icon: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 13a7.8 7.8 0 000-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 00-1.7-1L14 3h-4l-.3 2.5a7.6 7.6 0 00-1.7 1l-2.4-1-2 3.4L3.6 11a7.8 7.8 0 000 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 001.7 1L10 21h4l.3-2.5a7.6 7.6 0 001.7-1l2.4 1 2-3.4-2-1.6z',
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
    id: 'fabric-providers',
    label: 'Connector Providers',
    href: '/admin/fabric/providers',
    section: 'fabric',
    status: 'live',
    sequence: 1,
    icon: 'M5 7h14M5 12h14M5 17h14M3 7h.01M3 12h.01M3 17h.01',
  },
  {
    id: 'fabric-sources',
    label: 'Data Sources',
    href: '/admin/fabric/sources',
    section: 'fabric',
    status: 'live',
    sequence: 2,
    icon: 'M12 3c4.4 0 8 1.34 8 3v12c0 1.66-3.6 3-8 3s-8-1.34-8-3V6c0-1.66 3.6-3 8-3zM4 6c0 1.66 3.6 3 8 3s8-1.34 8-3M4 12c0 1.66 3.6 3 8 3s8-1.34 8-3',
  },
  {
    id: 'fabric-patterns',
    label: 'Validation Patterns',
    href: '/admin/patterns',
    section: 'fabric',
    status: 'live',
    sequence: 6,
    icon: 'M4 7h16M4 12h10M4 17h7',
  },
  {
    id: 'fabric-templates',
    label: 'UI Templates',
    href: '/admin/templates',
    section: 'fabric',
    status: 'live',
    sequence: 5,
    icon: 'M4 5h16v4H4zM4 11h7v8H4zM13 11h7v8h-7z',
  },
  {
    id: 'fabric-catalog',
    label: 'Catalog Explorer',
    href: '/admin/fabric/catalog',
    section: 'fabric',
    status: 'live',
    sequence: 4,
    icon: 'M3 5h7v14H3zM14 5h7v9h-7zM14 17h7v2h-7z',
  },
  {
    id: 'fabric-entities',
    label: 'Entity Model',
    href: '/admin/fabric/entities',
    section: 'fabric',
    status: 'live',
    sequence: 5,
    icon: 'M12 3l4 4-4 4-4-4 4-4zM5 13l3 3-3 3-3-3 3-3zM19 13l3 3-3 3-3-3 3-3zM12 11v6m-4 0H5m11 0h3',
  },
  {
    id: 'integrations',
    label: 'Data Sources & Config (by fabric)',
    href: '/admin/integrations',
    section: 'fabric',
    status: 'live',
    sequence: 0,
    icon: 'M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z',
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
    id: 'accounts',
    label: 'Accounts',
    href: '/admin/accounts',
    section: 'backoffice',
    status: 'live',
    sequence: 4,
    icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5z',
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
    id: 'ops-cells',
    label: 'Cells Health',
    href: '/admin/ops/cells',
    section: 'operations',
    status: 'live',
    sequence: 1,
    icon: 'M3 12h4l2 5 4-12 2 7h6M21 6v.01M21 18v.01',
  },
  {
    id: 'audit',
    label: 'Audit Log',
    href: '/admin/ops/audit',
    section: 'operations',
    status: 'live',
    sequence: 2,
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
  {
    id: 'docs-overview',
    label: 'Overview',
    href: '/admin/docs',
    section: 'docs',
    status: 'live',
    sequence: 1,
    icon: 'M4 19.5A2.5 2.5 0 016.5 17H20M4 19.5A2.5 2.5 0 006.5 22H20V2H6.5A2.5 2.5 0 004 4.5v15z',
  },
  {
    id: 'docs-architecture',
    label: 'Architecture',
    href: '/admin/docs/architecture',
    section: 'docs',
    status: 'live',
    sequence: 2,
    icon: 'M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6M9 11h.01M15 11h.01',
  },
  {
    id: 'docs-security',
    label: 'Security',
    href: '/admin/docs/security',
    section: 'docs',
    status: 'live',
    sequence: 3,
    icon: 'M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3zM9.5 12l2 2 3.5-4',
  },
];
