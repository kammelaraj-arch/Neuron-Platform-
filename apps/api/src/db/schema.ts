// Postgres schema (drizzle) — the system of record + control plane. Personal tables
// carry a `region` column; the RegionRouter selects the right cell so a tenant's data
// stays in its home region. Extended/per-field data lives in `attributes` (jsonb) so the
// metadata-driven catalog can evolve without migrations for every field; core identity is
// promoted to columns for indexing/search.

import { pgTable, varchar, text, boolean, jsonb, bigint } from 'drizzle-orm/pg-core';

// Standard auditable/lifecycle columns carried by EVERY entity table (mirrors the catalog's
// CatalogRecordBase): who/when created & updated + a lifecycle status to manage old/current.
// MANDATORY (NOT NULL) on every entity; the migration backfills existing rows before enforcing.
// `status` values come from EntityStatus (db/status.ts).
const audit = {
  status: varchar('status', { length: 24 }).notNull().default('active'),
  createdBy: varchar('created_by', { length: 64 }).notNull(),
  updatedBy: varchar('updated_by', { length: 64 }).notNull(),
};

export const organisations = pgTable('organisations', {
  id: varchar('id', { length: 64 }).primaryKey(),
  name: text('name').notNull(),
  homeRegion: varchar('home_region', { length: 4 }).notNull(),
  status: varchar('status', { length: 24 }).notNull().default('active'),
  createdBy: varchar('created_by', { length: 64 }).notNull(),
  updatedBy: varchar('updated_by', { length: 64 }).notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const circles = pgTable('circles', {
  circleId: varchar('circle_id', { length: 64 }).primaryKey(),
  organisationId: varchar('organisation_id', { length: 64 }).notNull(),
  circleType: varchar('circle_type', { length: 24 }).notNull().default('family'),
  region: varchar('region', { length: 4 }).notNull(),
  ...audit,
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const persons = pgTable('persons', {
  id: varchar('id', { length: 64 }).primaryKey(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  /** Country-specific profile id (e.g. UK-1A2B3C4D) — unique within this country cell. */
  profileRef: varchar('profile_ref', { length: 24 }),
  // Plaintext kept only for un-migrated legacy rows; scrubbed (set null) once names_enc is set.
  displayName: text('display_name'),
  legalFirstName: text('legal_first_name'),
  surname: text('surname'),
  maritalName: text('marital_name'),
  /** All four names SEALED at rest under the person's key; read via revealPersonNames. */
  namesEnc: jsonb('names_enc'),
  mobile: varchar('mobile', { length: 32 }),
  preferredLanguage: varchar('preferred_language', { length: 12 }),
  /** ACTOR kind — what sort of party this is. 'human' for real people (default). 'agent' is
   *  reserved for AI agents that act on behalf of a human/org (flagged, never mistaken for human). */
  actorKind: varchar('actor_kind', { length: 16 }).notNull().default('human'),
  /** PERSON kind — 'member' (a family member, with the rich profile + memberships) or 'external'
   *  (a lightweight address-book person: a sender, a professional). One identity either way. */
  personKind: varchar('person_kind', { length: 16 }).notNull().default('member'),
  /** Contact points for matching/de-dup + the address book (externals carry these). */
  emails: text('emails').array(),
  phones: text('phones').array(),
  /** Extended metadata-driven fields (encrypted at rest for sensitive ones). */
  attributes: jsonb('attributes').notNull().default({}),
  /** Data-protection regime(s) this person's data falls under (DPDP / UK-GDPR / CCPA). */
  compliance: text('compliance').array(),
  /** Identity Assurance Level (Principle 0): asserted → contact_verified → identity_verified.
   *  Only a verified Person with no account may be issued a login. */
  assuranceLevel: varchar('assurance_level', { length: 24 }).notNull().default('asserted'),
  /** Sex used ONLY to derive gendered kinship labels (uncle/aunt, mama/mami). Low-sensitivity,
   *  server-side; DOB/country-of-birth stay sealed in `attributes` (blind-indexed for dedup). */
  gender: varchar('gender', { length: 16 }).notNull().default('unknown'),
  /** Whether a login (users row) is bound to this Person. Principle 0: at most one. */
  hasAccount: boolean('has_account').notNull().default(false),
  ...audit,
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Atomic person↔person relationship EDGES — the authoritative family graph. ONE row per
// relationship; `edgeKey` is the direction-independent identity (parent_of(A,B)≡child_of(B,A))
// so the same tie can't be stored twice. Display labels (father-in-law, mama, cousin) are DERIVED
// by the kinship engine, never stored. Marriage/divorce open/close via validFrom/validTo; a second
// marriage is a NEW edge. `spouseStatus` carries a union's state (married/divorced/widowed/separated).
export const relationshipEdges = pgTable('relationship_edges', {
  id: varchar('id', { length: 64 }).primaryKey(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  fromPersonId: varchar('from_person_id', { length: 64 }).notNull(),
  toPersonId: varchar('to_person_id', { length: 64 }).notNull(),
  type: varchar('type', { length: 24 }).notNull(),
  spouseStatus: varchar('spouse_status', { length: 16 }),
  validFrom: bigint('valid_from', { mode: 'number' }),
  validTo: bigint('valid_to', { mode: 'number' }),
  /** Direction-independent identity (domain edgeKey); UNIQUE per circle while active. */
  edgeKey: varchar('edge_key', { length: 160 }).notNull(),
  ...audit,
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Consent-based linking & claim. A request to LINK an existing account, CLAIM a managed Person, or
// assert a RELATIONSHIP — confirmed by the OTHER party, never unilaterally. Tokens stored HASHED
// (never plaintext); the invited credential is a blind index. Data is linked, never absorbed.
export const connectionRequests = pgTable('connection_requests', {
  id: varchar('id', { length: 64 }).primaryKey(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  /** 'link_account' | 'claim_managed' | 'relationship'. */
  kind: varchar('kind', { length: 24 }).notNull(),
  fromPersonId: varchar('from_person_id', { length: 64 }).notNull(),
  toPersonId: varchar('to_person_id', { length: 64 }),
  /** Blind index of the invited email/phone (HMAC, no plaintext). */
  targetCredentialKey: varchar('target_credential_key', { length: 80 }),
  relationshipType: varchar('relationship_type', { length: 24 }),
  /** Hashed magic-link/claim token — never the plaintext token. */
  tokenHash: varchar('token_hash', { length: 80 }),
  state: varchar('state', { length: 16 }).notNull().default('pending'),
  expiresAt: bigint('expires_at', { mode: 'number' }),
  /** How much of the requester's profile they offer to share on accept: 'basic' | 'full'. */
  shareLevel: varchar('share_level', { length: 8 }),
  ...audit,
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Key hierarchy (per cell): a circle/person OWNER key, stored WRAPPED under the region KEK.
// region KEK → (this wrapped owner key) → per-record DEK → field values. Lets a family share
// under one key, a person keep private records under their own, and keys rotate per owner.
export const cryptoKeys = pgTable('crypto_keys', {
  id: varchar('id', { length: 80 }).primaryKey(), // `${scope}:${ownerId}` e.g. circle:c_… / person:p_…
  scope: varchar('scope', { length: 16 }).notNull(), // 'circle' | 'person'
  ownerId: varchar('owner_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  wrapped: jsonb('wrapped').notNull(), // WrappedKey (owner key under the region KEK)
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

// Admin-authored VIEW templates per fabric: a saved quick-card layout for an entity (which
// fields, in what order/width, an optional photo field). `layout` is the ordered field list +
// options; `isQuickCard` marks the one used to DISPLAY records of that entity.
export const viewTemplates = pgTable('view_templates', {
  id: varchar('id', { length: 64 }).primaryKey(),
  entityId: varchar('entity_id', { length: 64 }).notNull(),
  name: text('name').notNull(),
  layout: jsonb('layout').notNull().default({}),
  isQuickCard: boolean('is_quick_card').notNull().default(false),
  status: varchar('status', { length: 24 }).notNull().default('active'),
  updatedBy: varchar('updated_by', { length: 64 }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Blind-index of a person's strong identifiers (national IDs / passport / licence) — the
// de-duplication store. `idKey` is the region-scoped HMAC of the normalized identifier (no
// plaintext), PRIMARY KEY so two profiles in the same country cannot claim the same ID.
export const identityClaims = pgTable('identity_claims', {
  idKey: varchar('id_key', { length: 80 }).primaryKey(),
  personId: varchar('person_id', { length: 64 }).notNull(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  kind: varchar('kind', { length: 32 }).notNull(),
  label: text('label').notNull(),
  createdBy: varchar('created_by', { length: 64 }).notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

export const memberships = pgTable('memberships', {
  id: varchar('id', { length: 80 }).primaryKey(),
  personId: varchar('person_id', { length: 64 }).notNull(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  role: varchar('role', { length: 24 }).notNull(),
  scope: text('scope').array().notNull(),
  relationship: varchar('relationship', { length: 32 }),
  /** The region where THIS member's Person record physically lives. Usually the circle's region,
   *  but a cross-region member (e.g. an India-resident parent in a UK family) lives in their own
   *  cell — so reads of their Person route to `home_region`, not the circle's region. */
  homeRegion: varchar('home_region', { length: 4 }),
  since: bigint('since', { mode: 'number' }).notNull(),
  ...audit,
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const users = pgTable('users', {
  id: varchar('id', { length: 64 }).primaryKey(),
  organisationId: varchar('organisation_id', { length: 64 }).notNull(),
  personId: varchar('person_id', { length: 64 }),
  /** Internal account reference (e.g. ANV-1A2B3C4D5E) — stable, shown to the user/support. */
  accountRef: varchar('account_ref', { length: 24 }),
  // `username` holds a BLIND INDEX (HMAC of the normalized email) once migrated — never the
  // plaintext email — so login can look a user up by email without the email being on disk.
  // Legacy rows still hold the plaintext email here until their next login migrates them.
  username: varchar('username', { length: 160 }).notNull().unique(),
  // Plaintext kept only for un-migrated legacy rows; scrubbed (email='') once *Enc is populated.
  email: varchar('email', { length: 200 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name'),
  /** Email + display name SEALED at rest (envelope-encrypted); the plaintext columns are
   *  scrubbed once these are set. Read via revealIdentity (falls back to plaintext if absent). */
  emailEnc: jsonb('email_enc'),
  displayNameEnc: jsonb('display_name_enc'),
  region: varchar('region', { length: 4 }).notNull(),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  ...audit,
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  lastLogin: bigint('last_login', { mode: 'number' }),
});

// Per-fabric DATA SOURCES (Level 0) — a database, REST/GraphQL API, address provider, OAuth
// app, storage, etc. added from platform admin. Lives in EACH fabric's OWN database (IN/UK/US
// in their cells; the Main/gateway fabric in the Common DB) so a country's connections never
// leave that country. `kind` selects its connection type (connection-types.ts catalogue).
export const dataSources = pgTable('data_sources', {
  id: varchar('id', { length: 64 }).primaryKey(),
  kind: varchar('kind', { length: 64 }).notNull(),
  name: text('name').notNull(),
  status: varchar('status', { length: 24 }).notNull().default('active'),
  updatedBy: varchar('updated_by', { length: 64 }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Per-fabric AUTHORED ENTITY MODEL — the fabric admin defines entities and their fields here
// (Common defaults + per-country overrides). A field references a validation pattern by id and
// carries all its options (control type, category/importance, required, classification, info,
// control options). The app renders from these authored definitions.
export const catalogEntities = pgTable('catalog_entities', {
  id: varchar('id', { length: 64 }).primaryKey(),
  name: varchar('name', { length: 64 }).notNull(),
  label: text('label').notNull(),
  description: text('description'),
  sequence: bigint('sequence', { mode: 'number' }).notNull().default(0),
  status: varchar('status', { length: 24 }).notNull().default('active'),
  updatedBy: varchar('updated_by', { length: 64 }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});
export const catalogFields = pgTable('catalog_fields', {
  id: varchar('id', { length: 160 }).primaryKey(),
  entityId: varchar('entity_id', { length: 64 }).notNull(),
  name: varchar('name', { length: 64 }).notNull(),
  label: text('label').notNull(),
  dataType: varchar('data_type', { length: 24 }).notNull().default('string'),
  controlType: varchar('control_type', { length: 32 }).notNull().default('text'),
  validationPatternId: varchar('validation_pattern_id', { length: 64 }),
  category: varchar('category', { length: 16 }).notNull().default('primary'),
  required: boolean('required').notNull().default(false),
  readOnly: boolean('read_only').notNull().default(false),
  isPrimaryKey: boolean('is_primary_key').notNull().default(false),
  isForeignKey: boolean('is_foreign_key').notNull().default(false),
  isUnique: boolean('is_unique').notNull().default(false),
  fkEntityId: varchar('fk_entity_id', { length: 64 }),
  securityLevel: varchar('security_level', { length: 24 }).notNull().default('personal'),
  info: text('info'),
  defaultValue: text('default_value'),
  options: jsonb('options').notNull().default([]),
  controlOptions: jsonb('control_options').notNull().default({}),
  sequence: bigint('sequence', { mode: 'number' }).notNull().default(0),
  status: varchar('status', { length: 24 }).notNull().default('active'),
  updatedBy: varchar('updated_by', { length: 64 }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Per-fabric VALIDATION PATTERNS (regex catalogue). Common holds the shared defaults; a
// country cell inherits them and may override/add its own. Each entity field references one
// by id (validationPatternId). Authored by the fabric admin; carries a localizable message.
export const validationPatterns = pgTable('validation_patterns', {
  id: varchar('id', { length: 64 }).primaryKey(),
  name: text('name').notNull(),
  pattern: text('pattern').notNull(),
  example: text('example'),
  message: text('message').notNull(),
  messageI18n: jsonb('message_i18n').notNull().default({}),
  status: varchar('status', { length: 24 }).notNull().default('active'),
  updatedBy: varchar('updated_by', { length: 64 }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Per-fabric CONFIGURATION ENTRIES (Level 1) — the typed key/value settings of a data source
// (connection string, host, URL, API key, client secret, …). Secret values are stored
// ENCRYPTED (envelope), never plaintext. id = `${sourceId}.${key}` (unique within the fabric).
export const settings = pgTable('settings', {
  id: varchar('id', { length: 160 }).primaryKey(),
  sourceId: varchar('source_id', { length: 64 }).notNull(),
  key: varchar('key', { length: 64 }).notNull(),
  valueEnvelope: jsonb('value_envelope').notNull(),
  secret: boolean('secret').notNull().default(true),
  status: varchar('status', { length: 24 }).notNull().default('active'),
  updatedBy: varchar('updated_by', { length: 64 }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// One login (user) can own several region-ACCOUNTS — e.g. a UK account (data in the UK
// cell) and an India account (data in the India cell) — and switch between them. Each
// account is its own organisation + circle + person, all reachable by the same user.
export const userAccounts = pgTable('user_accounts', {
  userId: varchar('user_id', { length: 64 }).notNull(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  organisationId: varchar('organisation_id', { length: 64 }).notNull(),
  personId: varchar('person_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  label: text('label').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
  ...audit,
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const connections = pgTable('connections', {
  id: varchar('id', { length: 64 }).primaryKey(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  providerId: varchar('provider_id', { length: 64 }).notNull(),
  /** The connected account's identifier (e.g. the Gmail address) — lets one circle connect
   *  MULTIPLE accounts of the same provider, each its own row/token. */
  account: varchar('account', { length: 200 }),
  kind: varchar('kind', { length: 32 }).notNull(),
  authKind: varchar('auth_kind', { length: 16 }).notNull(),
  /** Vault handle (e.g. secret://IN/circle/onedrive_token) — never the secret itself. */
  credentialsRef: text('credentials_ref'),
  config: jsonb('config').notNull().default({}),
  syncMode: varchar('sync_mode', { length: 24 }).notNull().default('on_demand'),
  syncIntervalMinutes: bigint('sync_interval_minutes', { mode: 'number' }),
  lastSyncedAt: bigint('last_synced_at', { mode: 'number' }),
  lastSyncStatus: varchar('last_sync_status', { length: 16 }),
  status: varchar('status', { length: 24 }).notNull().default('active'),
  createdBy: varchar('created_by', { length: 64 }).notNull(),
  updatedBy: varchar('updated_by', { length: 64 }).notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Information Library records — the family's life information filed by category/type
// (passport, mortgage, home insurance, …). Structured fields live in `data` (jsonb);
// large files are referenced, not stored inline. Pinned to a circle + home region.
export const records = pgTable('records', {
  id: varchar('id', { length: 64 }).primaryKey(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  /** Whose record (a family member), or null for a circle-level record. */
  personId: varchar('person_id', { length: 64 }),
  /** Encryption + access OWNER: 'circle' (shared with the family) or 'person' (private to
   *  ownerPersonId — sealed under that person's key and not revealed to other members). */
  ownerScope: varchar('owner_scope', { length: 16 }).notNull().default('circle'),
  ownerPersonId: varchar('owner_person_id', { length: 64 }),
  category: varchar('category', { length: 48 }).notNull(),
  type: varchar('type', { length: 48 }).notNull(),
  /** OneFabric catalog entity this record instantiates (e.g. e_passport_uk). Documents
   *  that differ by country are catalogued as SEPARATE entities; this is the addressing
   *  key. Storage stays one table — the entity is the logical, catalogued model. */
  entityId: varchar('entity_id', { length: 64 }),
  /** Jurisdiction the record PERTAINS to (e.g. an India property for a UK resident).
   *  Distinct from `region` (residency / where the bytes are stored). */
  country: varchar('country', { length: 4 }),
  /** Security zone derived from sensitivity (standard | sensitive | restricted) — drives
   *  which encryption key + access policy applies; the most sensitive can be isolated. */
  zone: varchar('zone', { length: 16 }),
  /** Data-protection regime(s) this record falls under — one or more of DPDP / UK-GDPR /
   *  CCPA / GDPR (derived from its jurisdiction). Drives consent/retention/erasure handling. */
  compliance: text('compliance').array(),
  title: text('title').notNull(),
  data: jsonb('data').notNull().default({}),
  /** current = in force; historic = superseded by a newer version (kept for history). */
  status: varchar('status', { length: 16 }).notNull().default('current'),
  version: bigint('version', { mode: 'number' }).notNull().default(1),
  /** The record this version replaces (its previous version), if any. */
  supersedesId: varchar('supersedes_id', { length: 64 }),
  validFrom: bigint('valid_from', { mode: 'number' }),
  validTo: bigint('valid_to', { mode: 'number' }),
  createdBy: varchar('created_by', { length: 64 }).notNull(),
  updatedBy: varchar('updated_by', { length: 64 }).notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Attachments — the actual scan/photo of a record (passport image, licence photo, PDF).
// Stored as base64 alongside the record; metadata is listed without the bytes.
export const recordFiles = pgTable('record_files', {
  id: varchar('id', { length: 64 }).primaryKey(),
  recordId: varchar('record_id', { length: 64 }).notNull(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  name: text('name').notNull(),
  mime: varchar('mime', { length: 120 }).notNull(),
  size: bigint('size', { mode: 'number' }).notNull(),
  dataBase64: text('data_base64').notNull(),
  status: varchar('status', { length: 24 }).notNull().default('active'),
  createdBy: varchar('created_by', { length: 64 }).notNull(),
  updatedBy: varchar('updated_by', { length: 64 }).notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Contacts — the family's address book of EXTERNAL people/organisations (not family members;
// those are `persons`). Personal by DEFAULT (ownerScope 'person', owned by ownerPersonId) and
// optionally shared with the whole family (ownerScope 'circle'). May link to a `persons` row
// (linkedPersonId) when the contact IS a known family member's external identity, or to none.
// Pinned to a circle + home region like all personal data. Imported contacts dedupe on email.
export const contacts = pgTable('contacts', {
  id: varchar('id', { length: 64 }).primaryKey(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  /** Who owns/can see this contact when personal. */
  ownerPersonId: varchar('owner_person_id', { length: 64 }).notNull(),
  /** 'person' = personal to ownerPersonId (default); 'circle' = shared with the family. */
  ownerScope: varchar('owner_scope', { length: 16 }).notNull().default('person'),
  /** Optional link to a family member (persons.id) this contact represents. */
  linkedPersonId: varchar('linked_person_id', { length: 64 }),
  name: text('name'),
  organisation: text('organisation'),
  emails: text('emails').array(),
  phones: text('phones').array(),
  notes: text('notes'),
  /** How it got here: 'manual' | 'email' (saved from a message) | 'imported' (provider import). */
  source: varchar('source', { length: 24 }).notNull().default('manual'),
  sourceAccount: text('source_account'),
  ...audit,
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Companies — the Person platform's LOCAL, lightweight directory of organisations the family deals
// with (insurer, bank, AA, employer). NOT the (separate) Organisation platform's record; it can be
// FEDERATED to org.Anvaya.one later for verification. Distinct from the tenant `organisations` table.
export const companies = pgTable('companies', {
  id: varchar('id', { length: 64 }).primaryKey(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  name: text('name').notNull(),
  domains: text('domains').array(),
  notes: text('notes'),
  /** Rich structured contact details (labelled phones/emails/addresses, sector, reg no, …) —
   *  metadata-driven enrichment without a migration per field. */
  attributes: jsonb('attributes').notNull().default({}),
  /** Federation link to the authoritative org record once the Org platform exists (a global URI). */
  orgRef: text('org_ref'),
  /** Whether the company has been verified against the Org platform (federation/assurance). */
  verified: boolean('verified').notNull().default(false),
  source: varchar('source', { length: 24 }).notNull().default('manual'),
  ...audit,
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Party identity index — the DE-DUP guarantee. Each normalised identifier (email / phone / domain)
// is stored as a region-scoped blind index (HMAC, no plaintext) bound to ONE party, with the key
// UNIQUE per region so two parties in a cell can never claim the same identifier. Resolved before
// creating any person/company so the same human/company is never stored twice.
export const partyIdentifiers = pgTable('party_identifiers', {
  idKey: varchar('id_key', { length: 80 }).primaryKey(),
  partyKind: varchar('party_kind', { length: 16 }).notNull(), // 'person' | 'company'
  partyId: varchar('party_id', { length: 64 }).notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),            // 'email' | 'phone' | 'domain'
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

// Address book — the CONTACT edge. "This party (a Person or a Company) is in my/our address book."
// Holds NO identity (that lives on persons/companies) — only ownership, sharing scope and notes.
// Personal by default; shareable to the circle. Same party in two members' books = two rows.
export const addressBook = pgTable('address_book', {
  id: varchar('id', { length: 64 }).primaryKey(),
  circleId: varchar('circle_id', { length: 64 }).notNull(),
  region: varchar('region', { length: 4 }).notNull(),
  ownerPersonId: varchar('owner_person_id', { length: 64 }).notNull(),
  partyKind: varchar('party_kind', { length: 16 }).notNull(), // 'person' | 'company'
  partyId: varchar('party_id', { length: 64 }).notNull(),
  /** 'personal' = only the owner; 'circle' = shared with the family. */
  scope: varchar('scope', { length: 16 }).notNull().default('personal'),
  notes: text('notes'),
  source: varchar('source', { length: 24 }).notNull().default('manual'),
  sourceAccount: text('source_account'),
  ...audit,
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Org-platform MOCK — a stand-in for the (separate) Organisation platform's authoritative directory,
// queried over the federation API so the seam is real NOW. When org.Anvaya.one is built we repoint
// the federation client at it and drop this table. Reference scaffolding, clearly labelled — not
// family business data. Common-DB scoped (the "other platform" is not per-family).
export const orgMock = pgTable('org_mock', {
  id: varchar('id', { length: 64 }).primaryKey(),  // global ref, e.g. org://org.anvaya.one/<id>
  name: text('name').notNull(),
  domains: text('domains').array(),
  sector: text('sector'),
  country: varchar('country', { length: 4 }),
  verified: boolean('verified').notNull().default(true),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

export const auditLog = pgTable('audit_log', {
  id: varchar('id', { length: 64 }).primaryKey(),
  region: varchar('region', { length: 4 }).notNull(),
  entity: varchar('entity', { length: 80 }).notNull(),
  operation: varchar('operation', { length: 16 }).notNull(),
  rowId: varchar('row_id', { length: 80 }).notNull(),
  beforeHash: text('before_hash'),
  afterHash: text('after_hash'),
  prevEntryHash: text('prev_entry_hash'),
  entryHash: text('entry_hash').notNull(),
  changedBy: varchar('changed_by', { length: 64 }).notNull(),
  changedAt: bigint('changed_at', { mode: 'number' }).notNull(),
});
