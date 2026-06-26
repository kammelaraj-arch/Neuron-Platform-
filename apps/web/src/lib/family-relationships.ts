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

export const SOCIAL_LABELS = ['Friend', 'Family friend', 'Colleague', 'Neighbour', 'Carer', 'Professional contact'];
export const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'];

export const genderCode = (g: string): AddRelativeInput['gender'] =>
  g === 'Male' ? 'male' : g === 'Female' ? 'female' : g === 'Other' ? 'other' : 'unknown';

export const FLOW_OPTS: { value: AddFlow; label: string }[] = [
  { value: 'immediate', label: 'Immediate family' },
  { value: 'extended', label: 'Extended family' },
  { value: 'social', label: 'Social connection' },
];
