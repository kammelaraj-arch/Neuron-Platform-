// OneFabric Catalog meta-model — the "Digital Space" data dictionary.
//
// OneFabric treats EVERY system as a data source and describes its shape as
// metadata, so governance/security/policy apply uniformly behind one typed API.
// A cooking-appliance DB, a TV app, an external API — all are catalogued the
// same way, with no difference.
//
// This meta-model is adapted from a proven legacy data-dictionary
// (OneOrg: Organisation -> Application -> Entity -> EntityField, plus
// Relationship and a shared Regex registry). The good bones are kept; the
// governance is upgraded to Anvaya's model:
//   - `issecure` (boolean)      -> full `Classification` (5-level + scope +
//                                  category + retention + temporal)
//   - opaque INTEGER `datatype` -> typed `FieldDataType` enum
//   - INTEGER `Status`          -> `LifecycleStatus` enum
//   - autoincrement int ids     -> stable string ids (ULID), region-portable
//   - field-level governance     (legacy only governed at entity level)
//   - data-residency `homeRegion` on sources (region cells: IN/UK/US)
//   - jurisdiction-aware shared validation patterns (US SSN, UK NI, India PAN)
//
// NOTE: this file defines STRUCTURE only — no business data. Catalog instances
// are authored/served by OneFabric, never hardcoded.

import type { Classification } from './classification';
import type { JurisdictionCode } from './jurisdiction';
import type { ControlType } from './metadata';

// --- Region cells (data residency). A source's data + keys never leave its home region. ---
export const RegionCode = {
  IN: 'IN',
  UK: 'UK',
  US: 'US',
} as const;
export type RegionCode = (typeof RegionCode)[keyof typeof RegionCode];

// --- Catalog object lifecycle (replaces the legacy INTEGER `Status`). ---
export const LifecycleStatus = {
  draft: 'draft',
  active: 'active',
  deprecated: 'deprecated',
  archived: 'archived',
} as const;
export type LifecycleStatus = (typeof LifecycleStatus)[keyof typeof LifecycleStatus];

// --- Common auditable base (from the legacy IsActive/Status/Created*/Updated* columns). ---
export interface CatalogRecordBase {
  /** Stable catalog id (ULID) — region-portable, not a DB autoincrement int. */
  id: string;
  isActive: boolean;
  status: LifecycleStatus;
  createdAt: number; // epoch ms
  createdBy?: string;
  updatedAt: number; // epoch ms
  updatedBy?: string;
}

// --- Organisation: catalog owner / tenant root (legacy `Organisation`). ---
// MVP families are modelled as Circles; organisation actors are designed-for
// (post-MVP) and present here structurally so the catalog never needs rework.
export interface CatalogOrganisation extends CatalogRecordBase {
  name: string;
  description?: string;
  /** Home region cell — pins this org's data + keys at creation. */
  homeRegion: RegionCode;
}

// --- Data source kinds (legacy `Application.type`/`database_type`, formalised). ---
export const DataSourceKind = {
  /** Anvaya's own store treated as a source (eat-your-own-dogfood). */
  internal: 'internal',
  database: 'database',
  api: 'api',
  file: 'file',
  iot: 'iot',
  mailbox: 'mailbox',
  drive: 'drive',
} as const;
export type DataSourceKind = (typeof DataSourceKind)[keyof typeof DataSourceKind];

// --- DataSource: a registered system OneFabric connects to (legacy `Application`). ---
export interface DataSource extends CatalogRecordBase {
  name: string;
  displayName: string;
  kind: DataSourceKind;
  organisationId: string; // legacy orgId
  parentId?: string; // legacy parent_id — source hierarchy
  /** Connection metadata (legacy database_name/database_type/source_location). */
  databaseName?: string;
  databaseType?: string;
  sourceLocation?: string;
  /** Residency: which region cell this source's data lives in. */
  homeRegion: RegionCode;
}

// --- Entity kinds (legacy `Entity.Type` INTEGER, named). ---
export const EntityKind = {
  primary: 'primary',
  lookup: 'lookup',
  junction: 'junction',
  view: 'view',
} as const;
export type EntityKind = (typeof EntityKind)[keyof typeof EntityKind];

// --- CatalogEntity: an object-type within a source (legacy `Entity`). ---
export interface CatalogEntity extends CatalogRecordBase {
  name: string;
  displayName: string;
  dataSourceId: string; // legacy appid
  parentId?: string; // legacy parentid — entity inheritance/hierarchy
  pkField: string; // legacy pkfield
  kind: EntityKind;
  /**
   * Default governance for the entity (upgrades legacy `issecure` boolean).
   * Individual fields may override via CatalogField.classification.
   */
  defaultClassification: Classification;
  /** legacy `enableaudit` — emit audit events for actions on this entity. */
  auditEnabled: boolean;
}

// --- Field data types (legacy `datatype` INTEGER, named + extensible). ---
export const FieldDataType = {
  string: 'string',
  text: 'text',
  integer: 'integer',
  decimal: 'decimal',
  boolean: 'boolean',
  date: 'date',
  datetime: 'datetime',
  json: 'json',
  binary: 'binary',
  reference: 'reference', // FK to another entity
} as const;
export type FieldDataType = (typeof FieldDataType)[keyof typeof FieldDataType];

// --- Localized text: BCP-47 locale tag → string (e.g. { 'en':'Mobile', 'hi':'मोबाइल' }). ---
// Supports all 22 scheduled Indian languages + English; multi-script and RTL-aware
// (the locale's script/direction live in LocaleContext). Lookups fall back from the
// full tag (hi-IN) to the language (hi) to the field's base displayName.
export type LocalizedText = Record<string, string>;

// --- Field criticality (legacy `criticality`) — data-criticality / DQ severity axis. ---
export const Criticality = {
  low: 'low',
  medium: 'medium',
  high: 'high',
  critical: 'critical',
} as const;
export type Criticality = (typeof Criticality)[keyof typeof Criticality];

// --- Data-quality check (legacy `dq_check` JSON), structured + typed. ---
export interface DataQualityCheck {
  minLength?: number;
  maxLength?: number;
  /** Referential-integrity target, e.g. 'sys_role.id'. */
  foreignKey?: string;
}

// --- Search/list behaviour for a field (legacy is_quick_searchable / is_advanced_searchable / is_quick_view). ---
export interface FieldSearchBehavior {
  quickSearchable: boolean;
  advancedSearchable: boolean;
  quickView: boolean; // surfaced in compact/list views
}

// --- CatalogField: an attribute of an entity (legacy `EntityField`). ---
// This is the catalog-side twin of FieldMetadata/ControlContract: the catalog
// declares the field; the server projects it into a ControlContract per viewer.
export interface CatalogField extends CatalogRecordBase {
  entityId: string; // legacy entityid
  name: string;
  displayName: string; // base label (English / fallback)
  /** Localized labels per locale (multi-language). Falls back to displayName. */
  displayNameI18n?: LocalizedText;
  /** Help / info text for the field (shown on hover of the info icon). Stored at the fabric
   *  field level. Base (English / fallback). */
  infoText?: string;
  /** Localized help text per locale (multi-language). Falls back to infoText. */
  infoTextI18n?: LocalizedText;
  /**
   * Semantic field kind (e.g. 'postal_code', 'phone', 'national_id'). When set, the
   * renderer resolves the country-correct label/regex/format from the central
   * Jurisdiction RuleSet for the active jurisdiction — no per-control hard-coding.
   * Typed as string here to avoid a cycle with the reference module (values are FieldKind).
   */
  fieldKind?: string;
  dataType: FieldDataType; // legacy datatype
  /** Preferred UI control; if absent the renderer derives one from dataType. */
  controlType?: ControlType;
  nullable: boolean;
  dataLength?: number; // legacy datalength
  isPrimaryKey: boolean; // legacy isPK
  isForeignKey: boolean; // legacy isFK
  fkEntityId?: string; // legacy fkid -> referenced entity
  /** Reference into the shared validation-pattern registry (legacy regexid). */
  validationPatternId?: string;
  defaultValue?: string;
  /**
   * Field-level governance (NEW — legacy governed only at entity level).
   * Server is the sole authority; this is the catalogued default.
   */
  classification: Classification;
  /** Jurisdiction whose rules drive validation/formatting/masking for this field. */
  jurisdiction?: JurisdictionCode;
  // --- Operational governance (legacy is_required/is_readonly/criticality/dq_check + search flags) ---
  // NOTE: legacy is_public / is_secure intentionally collapse into
  // `classification.securityLevel` — the Classification is the single authority.
  isRequired: boolean;
  isReadOnly: boolean;
  criticality: Criticality;
  dataQuality?: DataQualityCheck;
  search: FieldSearchBehavior;
  /** Data-protection flag — whether this field is regulated personal data and under which
   *  privacy regime(s). Derived from classification + jurisdiction; drives consent,
   *  retention, masking and DSAR/erasure handling. */
  compliance?: FieldCompliance;
}

// --- Per-field data-protection / privacy-regime flag. ---
export interface FieldCompliance {
  /** Personal data (vs public / non-personal). */
  pii: boolean;
  /** Applicable privacy regime(s), e.g. 'UK-GDPR', 'DPDP', 'CCPA', 'GDPR'. */
  regimes: string[];
  /** Special-category / sensitive personal data (extra protection, e.g. GDPR Art. 9). */
  special?: boolean;
}

// --- Relationship cardinality (NEW — legacy had none). ---
export const Cardinality = {
  one_to_one: 'one_to_one',
  one_to_many: 'one_to_many',
  many_to_many: 'many_to_many',
} as const;
export type Cardinality = (typeof Cardinality)[keyof typeof Cardinality];

// --- CatalogRelationship: a typed edge between entities (legacy `Relationship`). ---
// Aligns with the graph model (Neo4j) — relationship_type is catalogued, not free text.
export interface CatalogRelationship extends CatalogRecordBase {
  fromEntityId: string; // legacy entity_id_1
  toEntityId: string; // legacy entity_id_2
  relationshipType: string; // catalogued type, e.g. 'owns', 'member_of', 'spouse_of', 'parent_of'
  cardinality: Cardinality;
  parentId?: string; // legacy parent_id
  // --- Temporal validity (NEW) — relationships have a lifespan, not just a value. ---
  // A life event (marriage, divorce, adoption) opens/closes an edge rather than
  // creating a new Person: e.g. a `spouse_of` edge gets a validFrom on the wedding
  // date; a prior relationship can be closed with validTo. The Person golden record
  // is unchanged; name changes are versioned attributes (temporal current/historic).
  validFrom?: number; // epoch ms — when this relationship took effect
  validTo?: number; // epoch ms — when it ended (absent = still current)
}

// --- ValidationPattern: shared, reusable regex registry (legacy `Regex`). ---
// Jurisdiction-aware so the same registry can hold US SSN, UK NI, India PAN, etc.
export interface ValidationPattern extends CatalogRecordBase {
  pattern: string; // legacy regex_pattern
  title?: string;
  description?: string; // base (English / fallback) failure message
  /** Localized failure messages per locale (multi-language). Falls back to description. */
  descriptionI18n?: LocalizedText;
  /** When set, the pattern is specific to this jurisdiction. */
  jurisdictionCode?: JurisdictionCode;
}

// --- Catalog snapshot: the resolved meta-model graph for a source/entity tree. ---
export interface CatalogSnapshot {
  organisation: CatalogOrganisation;
  dataSources: DataSource[];
  entities: CatalogEntity[];
  fields: CatalogField[];
  relationships: CatalogRelationship[];
  validationPatterns: ValidationPattern[];
}
