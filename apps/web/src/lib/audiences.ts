// Audience scopes ("Used by") — the granular set of people a name/photo can be shown to.
// Single source of truth for labels + option lists so every surface (Also-known-as,
// per-audience photos, sharing) stays in step with the contract enum.

import type { AudienceScope } from '@anvaya/contracts';
import { AudienceScope as Scopes } from '@anvaya/contracts';

export const AUDIENCE_LABEL: Record<AudienceScope, string> = {
  everyone: 'Everyone',
  family: 'Family',
  extended_family: 'Extended family',
  household: 'Household',
  close_friends: 'Close friends',
  friends: 'Friends',
  family_friends: 'Family friends',
  neighbours: 'Neighbours',
  work: 'Work',
  professional: 'Professional',
  community: 'Community',
  care_circle: 'Care circle',
  social_media: 'Social media',
  online: 'Online / public',
  official: 'Banks & government',
  circle: 'A specific circle',
};

// Selectable audiences (a specific named circle is chosen elsewhere, so it is excluded here).
export const AUDIENCE_VALUES: AudienceScope[] = Object.values(Scopes).filter((a) => a !== 'circle');
export const AUDIENCE_OPTIONS: string[] = AUDIENCE_VALUES.map((a) => AUDIENCE_LABEL[a]);

export const audienceFromLabel = (label: string): AudienceScope =>
  AUDIENCE_VALUES.find((a) => AUDIENCE_LABEL[a] === label) ?? 'everyone';
