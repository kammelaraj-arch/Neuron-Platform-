// Knowledge-graph linking — connect incoming items (emails, SMS, calls, documents) to
// the ENTITIES they concern: a person (family member) or an organisation (bank, school,
// employer, government). This is the CRM/360° core: pick any entity → see everything
// linked to it. One item can link to several entities (a bank statement → the bank AND
// the account holder).
//
// Linking is by IDENTIFIER: an entity owns a set of identifiers (a person's email
// addresses, phone numbers and the many NAMES they're known by; an organisation's
// sending domains). An incoming item carries sender/recipient addresses and names; the
// linker matches those against the identifier index. The PersonName set (see
// person-name.ts) feeds the `name` identifiers, so an email to "Raj" and a letter to
// "Sree Rama Krishna" resolve to the same golden person.
//
// STRUCTURE only — no business data.

/** What kind of entity an item links to. (Named to avoid clashing with the catalog
 *  meta-model's EntityKind — this is the graph-link target kind.) */
export const LinkedEntityKind = {
  person: 'person',
  organisation: 'organisation',
} as const;
export type LinkedEntityKind = (typeof LinkedEntityKind)[keyof typeof LinkedEntityKind];

/** A reference to a golden entity (person or organisation). */
export interface EntityRef {
  kind: LinkedEntityKind;
  id: string;
}

/** The kinds of identifier an entity can be matched by. */
export const IdentifierKind = {
  email: 'email', // an email address the entity owns/uses
  phone: 'phone', // a phone number (E.164)
  domain: 'domain', // a sending domain (organisations)
  name: 'name', // a name the entity is known by (from PersonName)
  handle: 'handle', // other handle/account id
} as const;
export type IdentifierKind = (typeof IdentifierKind)[keyof typeof IdentifierKind];

/** One identifier owned by an entity — an entry in the matching dictionary. */
export interface EntityIdentifier {
  entity: EntityRef;
  kind: IdentifierKind;
  value: string;
}

/** Kinds of ingested item the linker handles. */
export const IngestedItemKind = {
  email: 'email',
  sms: 'sms',
  call: 'call',
  document: 'document',
} as const;
export type IngestedItemKind = (typeof IngestedItemKind)[keyof typeof IngestedItemKind];

/** An incoming item to be linked to entities. */
export interface IngestedItem {
  id: string;
  kind: IngestedItemKind;
  fromName?: string;
  fromAddress?: string; // email or phone
  toAddresses?: string[];
  subject?: string;
  /** Free text snippet (mentions can be matched against names). */
  text?: string;
  occurredAt?: number; // epoch ms
}

/** How a link was established, for provenance and ranking. */
export const LinkVia = {
  from_address: 'from_address',
  to_address: 'to_address',
  from_domain: 'from_domain',
  name_match: 'name_match',
  mention: 'mention',
} as const;
export type LinkVia = (typeof LinkVia)[keyof typeof LinkVia];

/** A resolved edge: this item concerns this entity. One item may yield several. */
export interface EntityLink {
  itemId: string;
  entity: EntityRef;
  via: LinkVia;
  /** Matching confidence 0.0–1.0 (exact address > domain > name > mention). */
  confidence: number;
  /** The identifier value that matched, for audit/explainability. */
  matchedValue: string;
}
