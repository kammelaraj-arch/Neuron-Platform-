# OneFabric Catalog — meta-model (origin & mapping)

OneFabric is Anvaya's "Digital Space": it treats **every** system as a data
source and describes its shape as **metadata**, so security, governance and
policy apply uniformly behind one strongly-typed API. A cooking-appliance DB, a
TV app, a mailbox, an external API — all are catalogued the same way, **no
difference**.

The catalog meta-model in `@anvaya/contracts` (`src/types/catalog.ts`) is adapted
from a proven legacy data-dictionary (`OneOrg.db`). The good bones were kept; the
governance was upgraded to Anvaya's model. **Only the structure was reused — no
data from the source databases was imported** (per the no-mock-data rule).

## Legacy → OneFabric mapping

| Legacy (`OneOrg.db`) | OneFabric contract | Key changes |
|---|---|---|
| `Organisation` | `CatalogOrganisation` | + `homeRegion` (data residency: IN/UK/US) |
| `Application` | `DataSource` | `type`→`DataSourceKind` enum; + `homeRegion`; keeps `database_name`/`database_type`/`source_location`, `parent_id` hierarchy |
| `Entity` | `CatalogEntity` | `issecure` (bool) → `defaultClassification` (5-level + scope + category + retention + temporal); `enableaudit`→`auditEnabled`; `Type` (int)→`EntityKind`; keeps `pkfield`, `parentid` hierarchy |
| `EntityField` | `CatalogField` | `datatype` (int)→`FieldDataType`; **field-level `classification`** (legacy only governed at entity); + `jurisdiction`; + optional `controlType`; keeps `nullable`/`datalength`/`isPK`/`isFK`/`fkid`/`regexid`/`DefaultValue` |
| `Relationship` | `CatalogRelationship` | + `cardinality`; `relationship_type` becomes a catalogued type (graph/Neo4j-aligned) |
| `Regex` | `ValidationPattern` | + `jurisdictionCode` (US SSN, UK NI, India PAN, …) — one registry, jurisdiction-aware |
| `IsActive`/`Status`/`Created*`/`Updated*` (every table) | `CatalogRecordBase` | `Status` (int)→`LifecycleStatus` enum; autoincrement int ids → stable string (ULID) ids, region-portable |

## Why these upgrades

- **Field-level governance** — the legacy schema only flagged whole entities as
  secure; Anvaya classifies per field, which the Control Contract requires.
- **Residency (`homeRegion`)** — region cells (IN first, then UK, US); a source's
  data + keys never leave its home region.
- **Jurisdiction-aware validation registry** — the same `Regex`/`ValidationPattern`
  table now carries country-specific ID formats as metadata, never hardcoded.
- **Typed enums over opaque integers** — `datatype`/`Type`/`Status` integers became
  named, extensible string-literal unions (strict TypeScript, self-documenting).
- **Graph-aligned relationships** — `relationshipType` + `cardinality` map onto the
  Neo4j model used by the Digital DNA graph.

## How it's consumed

The catalog declares the shape; the **server** projects each `CatalogField` into a
per-viewer `ControlContract` (applying permissions, masking, locale). The
`@anvaya/metadata-renderer` package (M1 step 11) renders forms/tables/detail views
from a `CatalogSnapshot` — proving the "metadata-driven, server-is-authority,
no-mock-data" guarantees end-to-end.

---

## Platform expansion (from `org_platform20.db`)

A second, more mature reference DB (`org_platform20`) is a **complete
metadata-driven platform** — not just a data dictionary. It added three layers on
top of the catalog, all folded into `@anvaya/contracts`. (`org_system.db` was empty.)
As before, **only structure was reused — no data imported**, and the legacy
`sys_user.password` column was **deliberately not modelled** (auth/secrets stay
server-side).

### 1. Richer field governance (`sys_entity_field` → `CatalogField`)
| Legacy | OneFabric | Notes |
|---|---|---|
| `criticality` | `Criticality` enum | low/medium/high/critical |
| `dq_check` (JSON) | `DataQualityCheck` | typed `minLength`/`maxLength`/`foreignKey` |
| `is_quick_searchable`/`is_advanced_searchable`/`is_quick_view` | `FieldSearchBehavior` | search/list behaviour |
| `is_required`/`is_readonly` | `isRequired`/`isReadOnly` | |
| `is_public`/`is_secure` | → `classification.securityLevel` | collapsed into the single Classification authority |

### 2. Presentation layer (`src/types/catalog-presentation.ts`) — UI generation
| Legacy | OneFabric |
|---|---|
| `sys_forms` | `FormDefinition` (primary entity, crud/read-only, action, layout template) |
| `sys_form_fields` | `FormFieldDefinition` (group/sequence/`layoutSection`/`layoutColumn`, `FormFieldAction` edit/select/view) |
| `sys_controls` | `ControlDefinition` (`controlType`→`ControlType`, `properties` JSON) |
| `sys_menu` | `MenuItem` (hierarchical via `parentId`, url/icon/sequence) |

This **is** the input model for `@anvaya/metadata-renderer`.

### 3. Access control (`src/types/access-control.ts`) — server-authority RBAC
| Legacy | OneFabric |
|---|---|
| `sys_role` | `Role` |
| `sys_function` | `SystemFunction` (`FunctionCategory` data/security/audit/integration, `FunctionKind` system/api, `isSensitive`/`isPublic`) |
| `sys_role_function` | `RoleFunctionGrant` (`Permission`) |
| `sys_role_menu` | `RoleMenuGrant` (`Permission[]`) |
| `sys_user` | `UserAccount` — **identity only, no password/secret** |
| `sys_user_role` | `UserRoleAssignment` |

### 4. Audit (`sys_logs`/`audit_log` → `AuditLogEntry` in `types/audit.ts`)
Persisted, append-only, **hash-chained** (`prevEntryHash`/`entryHash`),
`AuditOperation` enum. The legacy table stored raw `old_values`/`new_values` JSON;
we store only `beforeHash`/`afterHash` so the log never holds plaintext or PII.

### Data sources
The catalog spine still leads with `DataSource`/`DataSourceKind`
(`internal|database|api|file|iot|mailbox|drive`) + `homeRegion`. `org_platform20`
folds everything under one platform source; OneFabric generalises that so a cooking
DB, a TV app, a mailbox or an external API are all registered the same way.

## CatalogField → ControlContract mapping (every control property has a metadata source)

`resolveControl` (`packages/metadata-renderer/src/resolve/resolve-control.ts`) is the
single place field metadata becomes a control. The mapping is verified by
`resolve-control.test.ts` (11 assertions) so it cannot silently drift:

| ControlContract property | Source in Fabric field metadata |
| --- | --- |
| `fieldName` | `CatalogField.name` |
| `label` | `CatalogField.displayName` |
| `controlType` | `CatalogField.controlType` ?? derived from `dataType` |
| `classification` (sensitivity tier) | `CatalogField.classification` |
| `readOnly` | `CatalogField.isReadOnly` (or server `!canEdit`) |
| `validation` required | `CatalogField.isRequired` |
| `validation` maxLength | `CatalogField.dataLength` (string/text) |
| `validation` regex | `CatalogField.validationPatternId` → `ValidationPattern.pattern` |
| `formatting.dateFormat` | `CatalogField.jurisdiction` (date controls) |
| `formatting.decimalPlaces` | `CatalogField.dataType` (decimal=2, integer=0) |
| `jurisdiction` | `CatalogField.jurisdiction` (else ambient) |
| `reference` | `CatalogField.fkEntityId` (reference/lookup controls) |
| `label` (localized) | `CatalogField.displayNameI18n[locale]` → `displayName` (multi-language) |
| `validation` message (localized) | `ValidationPattern.descriptionI18n[locale]` → `description` |
| `binding` (entity.field.record) | `CatalogField.entityId` + `CatalogField.id` + per-record id — required for field-level encryption keys & field-level updates |
| `value` / `displayValue` / `maskingState` / `permissions` / `provenance` | per-record, from the server (FabricApi) — runtime data, not catalog shape |

**Intentionally not single-control properties:** `criticality`, `dataQuality`, and
`search` (FieldSearchBehavior) are governance/grid concerns, surfaced elsewhere (DQ
pipeline, DataGrid), not on an individual control. `defaultValue` arrives as the
per-record `value` for new records.

## Regional variation — central Jurisdiction RuleSets (India / UK / USA)

Country-specific formats are managed in ONE catalogued place, not hard-coded per
control: `packages/contracts/src/reference/jurisdiction-rules.ts` holds a
`JurisdictionRuleSet` per `JurisdictionCode` (IN/UK/US) with `currencyCode`,
`dateFormat`, and per-`FieldKind` rules (label · regex · example · message).

A field declares a semantic `CatalogField.fieldKind` (e.g. `postal_code`, `phone`,
`national_id`); `resolveControl` resolves the **country-correct** label/regex/format
for the effective jurisdiction from the ruleset:

| fieldKind | IN | UK | US |
| --- | --- | --- | --- |
| postal_code | PIN code `^[1-9][0-9]{5}$` | Postcode `^[A-Z]{1,2}…[0-9][A-Z]{2}$` | ZIP `^[0-9]{5}(-[0-9]{4})?$` |
| phone | +91 (10) | +44 (10) | +1 (10) |
| national_id | PAN | NI number | SSN |
| currency / date | INR · DD/MM/YYYY | GBP · DD/MM/YYYY | USD · MM/DD/YYYY |

Change a rule once → every control of that kind in that country updates. An explicit
per-field `validationPatternId` still overrides the jurisdiction default. In production
the ruleset is served by the OneFabric catalogue; the module is the in-repo source.
