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
