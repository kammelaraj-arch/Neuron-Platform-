// Family-app navigation (the post-login menu). Modeled on lib/admin-menu.ts. Items marked
// `soon` are part of the surface but not built yet. Icons are 24x24 stroke SVG paths.

export type FamilyMenuStatus = 'live' | 'soon';
export type FamilySection = 'main' | 'finances' | 'connections' | 'settings';

export interface FamilyMenuItem {
  id: string;
  label: string;
  href: string;
  section: FamilySection;
  status: FamilyMenuStatus;
  icon: string;
  sequence: number;
}

export const FAMILY_SECTIONS: Record<FamilySection, string> = {
  main: 'Your account',
  finances: 'Finances & assets',
  connections: 'Sources',
  settings: 'Settings',
};

export const FAMILY_MENU: FamilyMenuItem[] = [
  { id: 'overview', label: 'Overview', href: '/app', section: 'main', status: 'live', sequence: 1, icon: 'M3 12l9-9 9 9M5 10v10h14V10' },
  { id: 'inbox', label: 'Inbox', href: '/app/inbox', section: 'main', status: 'live', sequence: 2, icon: 'M4 4h16v12H7l-3 3zM4 9h6a2 2 0 004 0h6' },
  { id: 'library', label: 'Information library', href: '/app/library', section: 'main', status: 'live', sequence: 3, icon: 'M4 6a2 2 0 012-2h6v16H6a2 2 0 00-2 2zM20 6a2 2 0 00-2-2h-6v16h6a2 2 0 012 2z' },
  { id: 'profile', label: 'My profile', href: '/app/profile', section: 'main', status: 'live', sequence: 4, icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM6 20a6 6 0 0112 0' },
  { id: 'identity', label: 'Identity & documents', href: '/app/identity', section: 'main', status: 'live', sequence: 5, icon: 'M4 5h16v14H4zM8 9h4M8 13h8M8 17h8' },
  { id: 'address', label: 'Address', href: '/app/address', section: 'main', status: 'live', sequence: 6, icon: 'M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z' },
  { id: 'family', label: 'Family members', href: '/app/family', section: 'main', status: 'live', sequence: 7, icon: 'M17 20v-2a4 4 0 00-3-3.9M9 20v-2a4 4 0 00-6 0v2M12 11a3 3 0 100-6 3 3 0 000 6zM19 8a3 3 0 11-3 3' },
  { id: 'contacts', label: 'Contacts', href: '/app/contacts', section: 'main', status: 'live', sequence: 8, icon: 'M4 4h12v16H4zM16 8h4v12H8M8 10h4M8 14h4' },
  { id: 'bank', label: 'Bank accounts', href: '/app/bank', section: 'finances', status: 'soon', sequence: 8, icon: 'M3 10l9-6 9 6M4 10v9h16v-9M9 14v3M15 14v3' },
  { id: 'assets', label: 'Assets', href: '/app/assets', section: 'finances', status: 'soon', sequence: 9, icon: 'M3 7h18v12H3zM3 7l3-3h12l3 3M9 12h6' },
  { id: 'connections', label: 'Email config', href: '/app/connections', section: 'settings', status: 'live', sequence: 10, icon: 'M4 4h16v12H7l-3 3zM4 9h6a2 2 0 004 0h6' },
  { id: 'settings', label: 'Members & settings', href: '/app/settings', section: 'settings', status: 'live', sequence: 11, icon: 'M10.3 4.3a2 2 0 013.4 0l.6 1a2 2 0 002 .9l1.1-.2a2 2 0 012.3 2.3l-.2 1.1a2 2 0 00.9 2l1 .6a2 2 0 010 3.4l-1 .6a2 2 0 00-.9 2l.2 1.1a2 2 0 01-2.3 2.3l-1.1-.2a2 2 0 00-2 .9l-.6 1a2 2 0 01-3.4 0l-.6-1a2 2 0 00-2-.9l-1.1.2a2 2 0 01-2.3-2.3l.2-1.1a2 2 0 00-.9-2l-1-.6a2 2 0 010-3.4l1-.6a2 2 0 00.9-2l-.2-1.1a2 2 0 012.3-2.3l1.1.2a2 2 0 002-.9zM12 12a2.5 2.5 0 100-.01' },
];

export const SETTINGS_SECTION_ORDER: FamilySection[] = ['main', 'finances', 'settings'];
