// Family-app navigation — the domain model from the product map: Personal · Family · Smart Home ·
// Parent & Child care · Profile Management · Settings & Admin. Items marked `soon` are part of the
// surface but not built yet (they render disabled). The Information Library lives UNDER Profile
// Management (its category tree is attached to the `library` item in the shell). 24x24 stroke icons.

export type FamilyMenuStatus = 'live' | 'soon';
export type FamilySection = 'personal' | 'family' | 'smarthome' | 'care' | 'profile' | 'system';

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
  personal: 'Personal',
  family: 'Family',
  smarthome: 'Smart Home',
  care: 'Parent & Child care',
  profile: 'Profile Management',
  system: 'Settings & Admin',
};

// Order the groups render in (top → bottom).
export const SECTION_ORDER: FamilySection[] = ['personal', 'family', 'smarthome', 'care', 'profile', 'system'];

export const FAMILY_MENU: FamilyMenuItem[] = [
  // — Personal (day-to-day) —
  { id: 'overview', label: 'Overview', href: '/app', section: 'personal', status: 'live', sequence: 1, icon: 'M3 12l9-9 9 9M5 10v10h14V10' },
  { id: 'messages', label: 'Unified Message Centre', href: '/app/inbox', section: 'personal', status: 'live', sequence: 2, icon: 'M4 4h16v12H7l-3 3zM4 9h6a2 2 0 004 0h6' },
  { id: 'tasks', label: 'Tasks & actions', href: '/app/tasks', section: 'personal', status: 'soon', sequence: 3, icon: 'M9 11l3 3 8-8M3 12a9 9 0 1018 0' },
  { id: 'work', label: 'Work', href: '/app/work', section: 'personal', status: 'soon', sequence: 4, icon: 'M4 7h16v13H4zM9 7V5a2 2 0 012-2h2a2 2 0 012 2v2' },
  { id: 'business', label: 'Business', href: '/app/business', section: 'personal', status: 'soon', sequence: 5, icon: 'M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6' },

  // — Family (day-to-day) —
  { id: 'family', label: 'Family members', href: '/app/family', section: 'family', status: 'live', sequence: 1, icon: 'M17 20v-2a4 4 0 00-3-3.9M9 20v-2a4 4 0 00-6 0v2M12 11a3 3 0 100-6 3 3 0 000 6zM19 8a3 3 0 11-3 3' },
  { id: 'welfare', label: 'Welfare & safety', href: '/app/welfare', section: 'family', status: 'soon', sequence: 2, icon: 'M12 21s-7-4-7-11a7 7 0 0114 0c0 7-7 11-7 11zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z' },
  { id: 'fam-tasks', label: 'Tasks & actions', href: '/app/family-tasks', section: 'family', status: 'soon', sequence: 3, icon: 'M9 11l3 3 8-8M3 12a9 9 0 1018 0' },
  { id: 'grocery', label: 'Grocery', href: '/app/grocery', section: 'family', status: 'soon', sequence: 4, icon: 'M3 3h2l2.4 12.4a1 1 0 001 .8h9.2a1 1 0 001-.8L21 7H6M7 18a2 2 0 100 4 2 2 0 000-4zm10 0a2 2 0 100 4 2 2 0 000-4z' },
  { id: 'activities', label: 'Activities', href: '/app/activities', section: 'family', status: 'soon', sequence: 5, icon: 'M8 2v4M16 2v4M3 10h18M5 6h14a2 2 0 012 2v11a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2z' },

  // — Smart Home —
  { id: 'switches', label: 'Smart switches', href: '/app/smart-switches', section: 'smarthome', status: 'soon', sequence: 1, icon: 'M9 2h6l1 7H8zM12 9v6m-4 4a4 4 0 008 0v-1H8z' },
  { id: 'cameras', label: 'Cameras', href: '/app/cameras', section: 'smarthome', status: 'soon', sequence: 2, icon: 'M3 7h13l5 4v6H3zM3 7V5a2 2 0 012-2h6M12 14a2 2 0 100-4 2 2 0 000 4z' },

  // — Parent & Child care —
  { id: 'care', label: 'Care & welfare', href: '/app/care', section: 'care', status: 'soon', sequence: 1, icon: 'M12 21s-7-4-7-11a7 7 0 0114 0c0 7-7 11-7 11zM9 9a3 3 0 016 0' },

  // — Profile Management (the System of Record we've built) —
  { id: 'profile', label: 'My profile', href: '/app/profile', section: 'profile', status: 'live', sequence: 1, icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM6 20a6 6 0 0112 0' },
  { id: 'library', label: 'Information library', href: '/app/library', section: 'profile', status: 'live', sequence: 2, icon: 'M4 6a2 2 0 012-2h6v16H6a2 2 0 00-2 2zM20 6a2 2 0 00-2-2h-6v16h6a2 2 0 012 2z' },
  { id: 'identity', label: 'Identity & documents', href: '/app/identity', section: 'profile', status: 'live', sequence: 3, icon: 'M4 5h16v14H4zM8 9h4M8 13h8M8 17h8' },
  { id: 'address', label: 'Address & contact', href: '/app/address', section: 'profile', status: 'live', sequence: 4, icon: 'M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z' },
  { id: 'contacts', label: 'Contacts', href: '/app/contacts', section: 'profile', status: 'live', sequence: 5, icon: 'M4 4h12v16H4zM16 8h4v12H8M8 10h4M8 14h4' },
  { id: 'bank', label: 'Finance & banking', href: '/app/bank', section: 'profile', status: 'soon', sequence: 6, icon: 'M3 10l9-6 9 6M4 10v9h16v-9M9 14v3M15 14v3' },
  { id: 'assets', label: 'Property & assets', href: '/app/assets', section: 'profile', status: 'soon', sequence: 7, icon: 'M3 7h18v12H3zM3 7l3-3h12l3 3M9 12h6' },

  // — Settings & Admin —
  { id: 'connections', label: 'Email config', href: '/app/connections', section: 'system', status: 'live', sequence: 1, icon: 'M4 4h16v12H7l-3 3zM4 9h6a2 2 0 004 0h6' },
  { id: 'settings', label: 'Members & settings', href: '/app/settings', section: 'system', status: 'live', sequence: 2, icon: 'M10.3 4.3a2 2 0 013.4 0l.6 1a2 2 0 002 .9l1.1-.2a2 2 0 012.3 2.3l-.2 1.1a2 2 0 00.9 2l1 .6a2 2 0 010 3.4l-1 .6a2 2 0 00-.9 2l.2 1.1a2 2 0 01-2.3 2.3l-1.1-.2a2 2 0 00-2 .9l-.6 1a2 2 0 01-3.4 0l-.6-1a2 2 0 00-2-.9l-1.1.2a2 2 0 01-2.3-2.3l.2-1.1a2 2 0 00-.9-2l-1-.6a2 2 0 010-3.4l1-.6a2 2 0 00.9-2l-.2-1.1a2 2 0 012.3-2.3l1.1.2a2 2 0 002-.9zM12 12a2.5 2.5 0 100-.01' },
  { id: 'admin', label: 'Admin console', href: '/admin', section: 'system', status: 'live', sequence: 3, icon: 'M12 3l8 4v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V7l8-4zM9 12l2 2 4-4' },
];
