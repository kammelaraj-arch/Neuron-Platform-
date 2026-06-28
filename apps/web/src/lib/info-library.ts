// Information Library — the taxonomy of a family's life information, as an expandable
// tree. Top-level CATEGORIES (Identity, Property, Finance, Insurance, Utilities, …) each
// hold TYPES (passport, mortgage, home insurance, electricity bill, …) — the things a
// family actually keeps and needs through life. This is the information architecture of
// the product; items are filed under a type and linked to the person/org they concern.
//
// Structure only — no business data. Counts come from real records at runtime.

import type { RegionCode } from '@anvaya/contracts';

export interface InfoType {
  id: string;
  label: string;
  /** Short hint shown under the type. */
  hint?: string;
  /** Higher-sensitivity types (national IDs, wills) flagged for the secure treatment. */
  sensitive?: boolean;
  /** If set, the type only shows for these jurisdictions (e.g. Aadhaar → IN). */
  regions?: RegionCode[];
}

// Information access level (matches the LEVEL 0–3 selector): 0 Open · 1 Personal · 2 Sensitive ·
// 3 Restricted. A category is locked until the user has stepped up to at least its level.
export type AccessLevel = 0 | 1 | 2 | 3;

export interface InfoCategory {
  id: string;
  label: string;
  /** 24x24 stroke SVG path. */
  icon: string;
  /** Accent gradient for the category icon chip. */
  accent: string;
  blurb: string;
  types: InfoType[];
}

// Per-category access level (the agreed mapping). Wills/POA/locker stay at L3 (Restricted) — the
// extra protection for legacy items is a "Locker" control/workflow on top of L3, not a 4th level.
export const CATEGORY_LEVEL: Record<string, AccessLevel> = {
  identity: 3, contact: 1, property: 1, utilities: 0, finance: 3,
  insurance: 2, vehicles: 1, health: 3, legal: 3, education: 1, subscriptions: 0,
};

export const INFO_LIBRARY: InfoCategory[] = [
  {
    id: 'identity',
    label: 'Identity & personal',
    icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM6 20a6 6 0 0112 0',
    accent: 'linear-gradient(135deg,#4F46E5,#7C3AED)',
    blurb: 'Who you are — official identity and personal documents.',
    types: [
      { id: 'passport', label: 'Passport', hint: 'Number, country, expiry, scan', sensitive: true },
      { id: 'oci', label: 'OCI card', hint: 'Overseas Citizen of India', sensitive: true, regions: ['IN'] },
      { id: 'aadhaar', label: 'Aadhaar', hint: '12-digit UIDAI number', sensitive: true, regions: ['IN'] },
      { id: 'pan', label: 'PAN card', hint: 'Permanent Account Number', sensitive: true, regions: ['IN'] },
      { id: 'voter_id', label: 'Voter ID (EPIC)', hint: 'Electoral photo ID', sensitive: true, regions: ['IN'] },
      { id: 'ni_number', label: 'National Insurance', hint: 'NI number', sensitive: true, regions: ['UK'] },
      { id: 'ssn', label: 'Social Security', hint: 'SSN', sensitive: true, regions: ['US'] },
      { id: 'driving_licence', label: 'Driving licence', hint: 'Number, categories, expiry' },
      { id: 'birth_certificate', label: 'Birth certificate' },
      { id: 'marriage_certificate', label: 'Marriage certificate' },
      { id: 'visa_immigration', label: 'Visa & immigration', hint: 'Visas, residence permits, BRP' },
    ],
  },
  {
    id: 'contact',
    label: 'Address & contact',
    icon: 'M12 21s-7-5.5-7-11a7 7 0 1114 0c0 5.5-7 11-7 11zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
    accent: 'linear-gradient(135deg,#0EA5E9,#6366F1)',
    blurb: 'Where you live and how to be reached — with address lookup.',
    types: [
      { id: 'address', label: 'Address', hint: 'Home / correspondence address (with lookup)' },
    ],
  },
  {
    id: 'property',
    label: 'Property & home',
    icon: 'M3 12l9-9 9 9M5 10v10h14V10',
    accent: 'linear-gradient(135deg,#0EA5E9,#22C55E)',
    blurb: 'Where you live — ownership, mortgage and tenancy.',
    types: [
      { id: 'mortgage', label: 'Mortgage', hint: 'Lender, balance, rate, term' },
      { id: 'title_deeds', label: 'Title deeds / ownership' },
      { id: 'tenancy', label: 'Tenancy / rental agreement' },
      { id: 'property_tax', label: 'Council tax / property tax' },
      { id: 'home_improvements', label: 'Home improvements & warranties' },
    ],
  },
  {
    id: 'utilities',
    label: 'Utilities',
    icon: 'M13 2L3 14h7l-1 8 10-12h-7l1-8z',
    accent: 'linear-gradient(135deg,#F59E0B,#F97316)',
    blurb: 'The services that run your home.',
    types: [
      { id: 'electricity', label: 'Electricity' },
      { id: 'gas', label: 'Gas' },
      { id: 'water', label: 'Water' },
      { id: 'broadband', label: 'Broadband / internet' },
      { id: 'mobile', label: 'Mobile & phone' },
      { id: 'tv', label: 'TV & streaming' },
    ],
  },
  {
    id: 'finance',
    label: 'Finance & banking',
    icon: 'M3 10l9-6 9 6M4 10v9h16v-9M9 14v3M15 14v3',
    accent: 'linear-gradient(135deg,#10B981,#0EA5E9)',
    blurb: 'Accounts, cards, loans and long-term savings.',
    types: [
      { id: 'bank_accounts', label: 'Bank accounts', hint: 'Sort code / IFSC / routing, IBAN', sensitive: true },
      { id: 'credit_cards', label: 'Cards', hint: 'Credit, debit & charge cards', sensitive: true },
      { id: 'loans', label: 'Loans' },
      { id: 'investments', label: 'Investments' },
      { id: 'pensions', label: 'Pensions' },
      { id: 'crypto', label: 'Crypto & digital assets', hint: 'Exchanges & wallets', sensitive: true },
      { id: 'tax', label: 'Tax returns' },
    ],
  },
  {
    id: 'insurance',
    label: 'Insurance',
    icon: 'M12 3l8 3v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6z',
    accent: 'linear-gradient(135deg,#6366F1,#0A84FF)',
    blurb: 'Cover for your home, health, life and vehicles.',
    types: [
      { id: 'home_insurance', label: 'Home & contents' },
      { id: 'life_insurance', label: 'Life' },
      { id: 'health_insurance', label: 'Health / medical' },
      { id: 'motor_insurance', label: 'Vehicle / motor' },
      { id: 'travel_insurance', label: 'Travel' },
    ],
  },
  {
    id: 'vehicles',
    label: 'Vehicles',
    icon: 'M5 16l1-5h12l1 5M4 16h16v3H4zM7 19v2M17 19v2',
    accent: 'linear-gradient(135deg,#0EA5E9,#6366F1)',
    blurb: 'Cars and vehicles you own or run.',
    types: [
      { id: 'registration', label: 'Registration & ownership' },
      { id: 'mot_service', label: 'MOT / PUC / inspection', hint: 'Roadworthiness & emissions' },
      { id: 'vehicle_finance', label: 'Finance / lease' },
    ],
  },
  {
    id: 'health',
    label: 'Health',
    icon: 'M12 21s-7-4.3-7-10a4 4 0 017-2.6A4 4 0 0119 11c0 5.7-7 10-7 10z',
    accent: 'linear-gradient(135deg,#EC4899,#EF4444)',
    blurb: 'Medical records and care.',
    types: [
      { id: 'medical_records', label: 'Medical records', sensitive: true },
      { id: 'prescriptions', label: 'Prescriptions' },
      { id: 'vaccinations', label: 'Vaccinations' },
      { id: 'gp_dental', label: 'GP & dental' },
    ],
  },
  {
    id: 'legal',
    label: 'Legal & estate',
    icon: 'M6 3h9l3 3v15H6zM9 8h6M9 12h6M9 16h4',
    accent: 'linear-gradient(135deg,#8B5CF6,#6366F1)',
    blurb: 'Wills, powers of attorney and what you leave behind.',
    types: [
      { id: 'will', label: 'Will', sensitive: true },
      { id: 'power_of_attorney', label: 'Power of attorney', sensitive: true },
      { id: 'trusts', label: 'Trusts' },
      { id: 'nominations', label: 'Nominations & beneficiaries' },
    ],
  },
  {
    id: 'education',
    label: 'Education & work',
    icon: 'M3 9l9-5 9 5-9 5zM7 11v5l5 3 5-3v-5',
    accent: 'linear-gradient(135deg,#F59E0B,#EAB308)',
    blurb: 'Qualifications and employment.',
    types: [
      { id: 'certificates', label: 'Certificates & degrees' },
      { id: 'employment', label: 'Employment & contracts' },
      { id: 'enrolments', label: 'School / college enrolments' },
    ],
  },
  {
    id: 'subscriptions',
    label: 'Subscriptions & memberships',
    icon: 'M4 5h16v14H4zM4 9h16M8 13h5',
    accent: 'linear-gradient(135deg,#14B8A6,#0EA5E9)',
    blurb: 'Recurring memberships and services.',
    types: [
      { id: 'streaming', label: 'Streaming & media' },
      { id: 'gym', label: 'Gym & wellbeing' },
      { id: 'clubs', label: 'Clubs & associations' },
    ],
  },
];

export const INFO_TYPE_COUNT = INFO_LIBRARY.reduce((n, c) => n + c.types.length, 0);
