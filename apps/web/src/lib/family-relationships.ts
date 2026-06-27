// Shared relationship vocabulary for the family flows — friendly labels mapped to the atomic
// relationship-edge types + implied gender. Used by the roster and the (profile-based) add page so
// the add experience reuses one source of truth.

import type { AddFlow, AddRelativeInput } from '@/lib/api';

/** Immediate family: friendly label → edge type (from ME → them) + implied gender. */
export const IMMEDIATE: Record<string, { type: string; gender: 'male' | 'female' }> = {
  Husband: { type: 'spouse_of', gender: 'male' },
  Wife: { type: 'spouse_of', gender: 'female' },
  Son: { type: 'parent_of', gender: 'male' },
  Daughter: { type: 'parent_of', gender: 'female' },
  Father: { type: 'child_of', gender: 'male' },
  Mother: { type: 'child_of', gender: 'female' },
  Brother: { type: 'sibling_of', gender: 'male' },
  Sister: { type: 'sibling_of', gender: 'female' },
  'Step-son': { type: 'step_parent_of', gender: 'male' },
  'Step-daughter': { type: 'step_parent_of', gender: 'female' },
};

/** Extended: the DIRECT relationship to an existing member (chosen as "related to"). */
export const EXTENDED: Record<string, string> = {
  'Parent of them': 'parent_of',
  'Child of them': 'child_of',
  'Sibling of them': 'sibling_of',
  'Spouse of them': 'spouse_of',
};

export const SOCIAL_LABELS = ['Friend', 'Family friend', 'Colleague', 'Neighbour', 'Carer', 'Professional contact', 'Acquaintance', 'Other'];
export const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'];

export const genderCode = (g: string): AddRelativeInput['gender'] =>
  g === 'Male' ? 'male' : g === 'Female' ? 'female' : g === 'Other' ? 'other' : 'unknown';

export const FLOW_OPTS: { value: AddFlow | 'all'; label: string }[] = [
  { value: 'immediate', label: 'Immediate family' },
  { value: 'extended', label: 'Extended family' },
  { value: 'social', label: 'Social connection' },
  { value: 'all', label: 'All relationships' },
];

// The 4th "All relationships" picker — one flat, comprehensive list (English by default). Immediate
// ones map to atomic edges; the rest are stored as the stated relationship label. Covers the common
// Indian relations; the native term (Dada/Chacha/Mama…) is shown only when an Indian language is set.
export const ALL_RELATIONSHIPS: string[] = [
  'Husband', 'Wife', 'Partner',
  'Father', 'Mother', 'Son', 'Daughter', 'Brother', 'Sister',
  'Grandfather (paternal)', 'Grandfather (maternal)', 'Grandmother (paternal)', 'Grandmother (maternal)',
  'Grandson', 'Granddaughter', 'Great-grandfather', 'Great-grandmother', 'Great-grandson', 'Great-granddaughter',
  'Uncle (paternal)', 'Uncle (maternal)', 'Aunt (paternal)', 'Aunt (maternal)',
  'Nephew', 'Niece', 'Cousin', 'Grand-uncle', 'Grand-aunt', 'Grand-nephew', 'Grand-niece',
  'Father-in-law', 'Mother-in-law', 'Son-in-law', 'Daughter-in-law', 'Brother-in-law', 'Sister-in-law', 'Co-brother', 'Co-sister',
  'Step-father', 'Step-mother', 'Step-son', 'Step-daughter', 'Step-brother', 'Step-sister',
  'Guardian', 'Ward', 'Foster parent', 'Foster child', 'Godparent', 'Godchild', 'Other relative',
];

// Full list of countries of residence (ISO 3166 common names). Drives the add/edit form's
// jurisdiction; only IN/UK/US have their own region cell today (others fall back to the
// account's region — see COUNTRY_REGION in ProfileView). Commonly-used residencies first.
export const COUNTRIES = [
  'United Kingdom', 'India', 'United States', 'Canada', 'Australia', 'United Arab Emirates', 'Singapore',
  'Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola', 'Antigua and Barbuda', 'Argentina', 'Armenia',
  'Austria', 'Azerbaijan', 'Bahamas', 'Bahrain', 'Bangladesh', 'Barbados', 'Belarus', 'Belgium', 'Belize',
  'Benin', 'Bhutan', 'Bolivia', 'Bosnia and Herzegovina', 'Botswana', 'Brazil', 'Brunei', 'Bulgaria',
  'Burkina Faso', 'Burundi', 'Cabo Verde', 'Cambodia', 'Cameroon', 'Central African Republic', 'Chad',
  'Chile', 'China', 'Colombia', 'Comoros', 'Congo (Brazzaville)', 'Congo (Kinshasa)', 'Costa Rica',
  'Croatia', 'Cuba', 'Cyprus', 'Czechia', 'Denmark', 'Djibouti', 'Dominica', 'Dominican Republic',
  'Ecuador', 'Egypt', 'El Salvador', 'Equatorial Guinea', 'Eritrea', 'Estonia', 'Eswatini', 'Ethiopia',
  'Fiji', 'Finland', 'France', 'Gabon', 'Gambia', 'Georgia', 'Germany', 'Ghana', 'Greece', 'Grenada',
  'Guatemala', 'Guinea', 'Guinea-Bissau', 'Guyana', 'Haiti', 'Honduras', 'Hungary', 'Iceland', 'Indonesia',
  'Iran', 'Iraq', 'Ireland', 'Israel', 'Italy', 'Ivory Coast', 'Jamaica', 'Japan', 'Jordan', 'Kazakhstan',
  'Kenya', 'Kiribati', 'Kosovo', 'Kuwait', 'Kyrgyzstan', 'Laos', 'Latvia', 'Lebanon', 'Lesotho', 'Liberia',
  'Libya', 'Liechtenstein', 'Lithuania', 'Luxembourg', 'Madagascar', 'Malawi', 'Malaysia', 'Maldives',
  'Mali', 'Malta', 'Marshall Islands', 'Mauritania', 'Mauritius', 'Mexico', 'Micronesia', 'Moldova',
  'Monaco', 'Mongolia', 'Montenegro', 'Morocco', 'Mozambique', 'Myanmar', 'Namibia', 'Nauru', 'Nepal',
  'Netherlands', 'New Zealand', 'Nicaragua', 'Niger', 'Nigeria', 'North Korea', 'North Macedonia', 'Norway',
  'Oman', 'Pakistan', 'Palau', 'Palestine', 'Panama', 'Papua New Guinea', 'Paraguay', 'Peru', 'Philippines',
  'Poland', 'Portugal', 'Qatar', 'Romania', 'Russia', 'Rwanda', 'Saint Kitts and Nevis', 'Saint Lucia',
  'Saint Vincent and the Grenadines', 'Samoa', 'San Marino', 'Sao Tome and Principe', 'Saudi Arabia',
  'Senegal', 'Serbia', 'Seychelles', 'Sierra Leone', 'Slovakia', 'Slovenia', 'Solomon Islands', 'Somalia',
  'South Africa', 'South Korea', 'South Sudan', 'Spain', 'Sri Lanka', 'Sudan', 'Suriname', 'Sweden',
  'Switzerland', 'Syria', 'Taiwan', 'Tajikistan', 'Tanzania', 'Thailand', 'Timor-Leste', 'Togo', 'Tonga',
  'Trinidad and Tobago', 'Tunisia', 'Turkey', 'Turkmenistan', 'Tuvalu', 'Uganda', 'Ukraine', 'Uruguay',
  'Uzbekistan', 'Vanuatu', 'Vatican City', 'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe', 'Other',
];
