export type PortalStatus = 'live' | 'dev' | 'coming-soon';
export type PortalCategory = 'environments' | 'platform' | 'ops' | 'resources';

export interface PortalBlock {
  id: string;
  category: PortalCategory;
  title: string;
  description: string;
  href: string;
  status: PortalStatus;
  icon: string; // SVG path data
}

export const PORTAL_BLOCKS: PortalBlock[] = [
  // Environments
  {
    id: 'family-journey',
    category: 'environments',
    title: 'Family app — public preview',
    description: 'End-user journey: register → onboard → add family → connect accounts',
    href: '/signup',
    status: 'dev',
    icon: 'M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 10-4 0M17 7a3 3 0 11-6 0 3 3 0 016 0z',
  },
  {
    id: 'anvaya-prod',
    category: 'environments',
    title: 'Anvaya Production',
    description: 'Live family platform',
    href: 'https://app.anvaya.one',
    status: 'coming-soon',
    icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  },
  {
    id: 'anvaya-dev',
    category: 'environments',
    title: 'Anvaya Dev / Staging',
    description: 'Development & testing environment',
    href: 'https://dev.anvaya.one',
    status: 'dev',
    icon: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4',
  },
  {
    id: 'anvaya-admin',
    category: 'environments',
    title: 'Anvaya Admin',
    description: 'Back-office: tenants/families, users, support, billing — admin.anvaya.one',
    href: 'https://admin.anvaya.one',
    status: 'coming-soon',
    icon: 'M12 4.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM4 20a8 8 0 1116 0H4z',
  },
  // Platform
  {
    id: 'onefabric',
    category: 'platform',
    title: 'OneFabric',
    description: 'Universal data fabric — connectors, catalog, governance',
    href: 'https://fabric.anvaya.one',
    status: 'coming-soon',
    icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4',
  },
  {
    id: 'onefabric-admin',
    category: 'platform',
    title: 'OneFabric Admin',
    description: 'Catalog management, connector registry, policy editor',
    href: 'https://fabric.anvaya.one/admin',
    status: 'coming-soon',
    icon: 'M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4',
  },
  {
    id: 'onefabric-api',
    category: 'platform',
    title: 'OneFabric API',
    description: 'Strongly-typed data API (query/command) — api.anvaya.one',
    href: 'https://api.anvaya.one',
    status: 'coming-soon',
    icon: 'M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  },
  {
    id: 'admin-console',
    category: 'platform',
    title: 'Admin Console',
    description: 'OneFabric Catalogue, Control Library & back-office — platform admin sign-in',
    href: '/admin-login',
    status: 'live',
    icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
  },
  // Ops
  {
    id: 'sysops',
    category: 'ops',
    title: 'SysOps',
    description: 'Server monitoring, health checks, logs',
    href: 'http://192.248.147.205:9090',
    status: 'coming-soon',
    icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  },
  {
    id: 'github-repo',
    category: 'ops',
    title: 'GitHub Repo',
    description: 'Source code & backlog',
    href: 'https://github.com/kammelaraj-arch/Anvaya',
    status: 'live',
    icon: 'M10 20v-6m0 6H6m4 0h4m-4-6V4m0 0L6 8m4-4l4 4',
  },
  // Resources
  {
    id: 'backlog',
    category: 'resources',
    title: 'Backlog / Tasks',
    description: 'Feature tracker & issue log',
    href: 'https://github.com/kammelaraj-arch/Anvaya/issues',
    status: 'live',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  },
  {
    id: 'shitaleco',
    category: 'resources',
    title: 'ShitalEco Server',
    description: 'Shared hosting server (Vultr London)',
    href: 'https://shital.org.uk',
    status: 'live',
    icon: 'M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01',
  },
];

export const CATEGORY_LABELS: Record<PortalCategory, string> = {
  environments: 'Environments',
  platform: 'Platform',
  ops: 'Operations',
  resources: 'Resources',
};
