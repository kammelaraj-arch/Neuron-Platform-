# OneFabric Family Domain — people, relationships, and life events

How Anvaya models a family in the OneFabric catalog, and specifically **how two
people joining a family (marriage) — and leaving it (divorce/death) — are handled
without ever duplicating a person**. This documents structure and behaviour only; no
business data lives in the repo (synthetic scenarios live in
`@anvaya/contracts/fixtures`).

## Core principles

1. **A Person is a single golden record (Digital DNA reference).** A person has one
   stable id for life. Life events never create a second Person record.
2. **Relationships are typed, temporal edges — not fields on Person.** Marriage is a
   `spouse_of` edge between two Person ids, not a `spouse_id` column. The catalogued
   edge is `CatalogRelationship` (`packages/contracts/src/types/catalog.ts`) with
   `relationshipType`, `validFrom`, and `validTo`.
3. **Attributes are versioned, not overwritten.** A surname change on marriage marks
   the old value `Classification.temporal = 'historic'` and adds a new `current`
   value, each with its own `Provenance` (e.g. the marriage certificate).
4. **Family is a `Circle`.** `circleType = 'family'`; people are linked by
   `Membership` (role + scope). Generalises to friends/care-circles later with no
   core rework.
5. **Server is the authority; every change is audited.** Edits/reveals flow through
   the Control Contract and the hash-chained `AuditLogEntry` — never logging plaintext.

## Contract types used

| Concern | Type | File |
| --- | --- | --- |
| Typed temporal edge | `CatalogRelationship` (`validFrom`/`validTo`) | `src/types/catalog.ts` |
| Relationship vocabulary | `RelationshipType`, `MaritalStatus` | `src/types/relationship.ts` |
| Family grouping | `Circle`, `Membership`, `CircleRole` | `src/types/circle.ts` |
| Attribute versioning | `Classification.temporal` (`current`/`historic`) | `src/types/classification.ts` |
| Evidence | `Provenance` (sourceDocumentId, verification, assurance) | `src/types/provenance.ts` |
| As-of reads | `FabricQuery.asOf` | `src/types/fabric-api.ts` |

`RelationshipType` values: `spouse_of`, `partner_of`, `parent_of`, `child_of`,
`guardian_of`, `ward_of`, `sibling_of`, `member_of`, `owns`. `spouse_of`,
`partner_of`, `sibling_of` are **symmetric**; `parent_of`↔`child_of` and
`guardian_of`↔`ward_of` are **directed inverses**.

## Helpers (`@anvaya/domain`)

Pure, server-side, fully unit-tested (`packages/domain/src/family/`):

- `isActiveAsOf(rel, at)` — is an edge valid at instant `at`? (`[validFrom, validTo)`)
- `openRelationship(rel, at)` / `closeRelationship(rel, at)` — set `validFrom` /
  `validTo` (immutably; closing never deletes).
- `activeRelationships(rels, personId, asOf, type?)` — edges touching a person,
  active at an instant.
- `resolveSpouseAsOf(rels, personId, asOf)` — current spouse id (or `undefined`).
- `applyChange(history, { value, provenance, classification? })` — retire the current
  attribute version to `historic` and append the new `current` value (invariant: at
  most one `current`).

## Before / after marriage (Asha + Meera, synthetic)

**Before** — two independent persons; a `spouse_of` edge may exist as a `draft` with
no validity window (`fixtureSpouseEdgeBefore`). `resolveSpouseAsOf` returns
`undefined`.

**The wedding (life event at `T`)**
1. **Open the edge:** `openRelationship(spouseEdge, T)` → `validFrom = T`. The same
   edge is symmetric, so it resolves from either person.
2. **Version the changed attributes** (only if a name changes): `applyChange` retires
   the maiden name to `historic` and sets the married name `current`, carrying the
   marriage-certificate `Provenance`. The Person id is unchanged.
3. **Family circle:** ensure a `Circle{circleType:'family'}` and add a `Membership`
   for each spouse (role `owner`, `since = T`). Each person keeps their own
   pre-existing memberships (e.g. their birth families).
4. **Audit:** the edit emits an `AuditEvent`; the server persists a hash-chained
   `AuditLogEntry` (no plaintext).

**After** — `resolveSpouseAsOf(rels, personA, afterT)` returns person B; the married
name is the single `current` version; the maiden name remains queryable as `historic`.

## Divorce / death

`closeRelationship(spouseEdge, T2)` sets `validTo = T2`. The edge is **not deleted** —
it remains for history and audit. `resolveSpouseAsOf` returns `undefined` for any
instant ≥ `T2`; a `FabricQuery.asOf` before `T2` still shows the marriage as active.
A remarriage is simply a new `spouse_of` edge opened later — `activeRelationships`
yields exactly the spouse valid at each instant (see the domain tests for the
two-marriages timeline).

## Why this design

- **No rework when extending beyond family:** edges + `Circle` + polymorphic share
  recipients already anticipate friends/care-circles/communities.
- **Truthful history:** as-of queries reconstruct the family at any past instant,
  which is essential for legacy transfer and assurance.
- **Privacy by construction:** sensitive attributes carry `Classification` +
  `Provenance`; the Control Contract masks/redacts per the server's decision; audit
  never stores values.
