// PersonName — the many names ONE person is known by, across audiences and time.
//
// A person keeps ONE golden record (never duplicated), but is addressed differently by
// different people: a legal name (passport/bank), a professional name (work), and
// nicknames per circle (family calls them "Bujji", friends "Raju"). These are all true
// at once — distinct from a marriage name-change, which is the SAME name kind moving from
// temporal `current` to `historic`. PersonName models both:
//   - simultaneous, audience-scoped names (via `audienceScope` / `circleId`), and
//   - history (via `temporal` current/historic, e.g. a maiden name).
//
// The name set is also the entity-resolution dictionary: emails/SMS/docs addressed to any
// of these names resolve to the one golden person in the knowledge graph.
//
// STRUCTURE only — no business data.

import type { CatalogRecordBase } from './catalog';
import type { SecurityLevel, Temporal } from './classification';
import type { Locale } from './jurisdiction';
import type { Provenance } from './provenance';

/** The role a name plays. */
export const NameKind = {
  legal: 'legal', // on official documents (passport, PAN) — usually verified + sensitive
  preferred: 'preferred', // the name to show by default (a.k.a. display name)
  professional: 'professional', // used at work / in public life
  nickname: 'nickname', // informal, audience-scoped (family/friends)
  maiden: 'maiden', // pre-marriage name — typically temporal:historic after marriage
  alias: 'alias', // other known-as, incl. transliterations
  religious: 'religious', // initiated/religious name
} as const;
export type NameKind = (typeof NameKind)[keyof typeof NameKind];

/** Who this name is used by — drives which name a viewer sees. */
export const AudienceScope = {
  everyone: 'everyone', // public / default
  family: 'family', // immediate family circle
  extended_family: 'extended_family', // aunts/uncles/cousins/grandparents
  household: 'household', // people living together
  close_friends: 'close_friends', // inner circle of friends
  friends: 'friends', // friends circle
  family_friends: 'family_friends', // friends of the family
  neighbours: 'neighbours', // neighbours
  work: 'work', // colleagues / employer
  professional: 'professional', // wider professional network
  community: 'community', // community / social groups
  care_circle: 'care_circle', // carers, medical, support
  social_media: 'social_media', // social networks (Facebook, Instagram, WhatsApp, …)
  online: 'online', // online services / public online profile / gaming / forums
  official: 'official', // banks, government, legal
  circle: 'circle', // a specific named circle (see circleId)
} as const;
export type AudienceScope = (typeof AudienceScope)[keyof typeof AudienceScope];

/** Optional structured components for a (usually legal) name. */
export interface NameComponents {
  given?: string;
  middle?: string;
  surname?: string;
  suffix?: string;
}

/**
 * One name a person is known by. A person has many of these. `value` is the rendered
 * string; `components` optionally breaks out a structured (legal) name.
 */
export interface PersonName extends CatalogRecordBase {
  personId: string;
  kind: NameKind;
  value: string;
  components?: NameComponents;
  /** Who addresses the person this way (drives name resolution). */
  audienceScope: AudienceScope;
  /** When audienceScope = 'circle', the specific circle this name belongs to. */
  circleId?: string;
  /** Script/locale the value is written in (e.g. 'te-IN' for Telugu). */
  locale?: Locale;
  /** current (in use) or historic (e.g. a maiden name after marriage). */
  temporal: Temporal;
  /** How sensitive this name is — a legal name is more protected than a nickname. */
  securityLevel: SecurityLevel;
  /** The default name to show when no audience context applies. */
  isPrimary: boolean;
  provenance?: Provenance;
}

/** A viewer's context, used to resolve which name to show them. */
export interface NameViewerContext {
  /** Audience the viewer falls into (e.g. a family member → 'family'). */
  audience: AudienceScope;
  /** The viewer's circle, to match circle-scoped names. */
  circleId?: string;
  /** Preferred locale/script of the viewer, to prefer a matching-script name. */
  locale?: Locale;
}
