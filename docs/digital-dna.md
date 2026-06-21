# Digital DNA — the enterprise genetic code (Anvaya's foundation)

> **Status: canonical reference. Store and follow.** This is the guiding model for
> everything Anvaya builds and runs. It supersedes the earlier 7-layer description in
> the README (which omitted *Ontology & Semantics*). The model is the Cummins
> "Digital DNA" enterprise genetic code, applied to **families** (persons and the
> circles they belong to) rather than an enterprise.

**Digital DNA defines who we are, what things mean, what we know, how we connect,
how we operate, how we observe, how we think and how we act.** Every capability we
build inherits from it.

## The trinity (build pipeline)

```
DIGITAL DNA            →  DIGITAL SPACE            →  DIGITAL BRAIN            →  INTELLIGENT OUTCOMES
(Identity · Ontology ·    (Shared fabrics &           (AI fabric · knowledge      (outcomes at scale:
 Knowledge · Governance)   enterprise capabilities)     models · agents ·           the "magic moment")
                                                         reasoning)
```

For Anvaya:
- **Digital DNA = family memory** — the family's identity, meaning, knowledge,
  relationships, rules, senses, intelligence and actions, stored in the per-country
  cells (Postgres now, knowledge graph alongside) governed by OneFabric.
- **Digital Space = OneFabric** — the universal data fabric + metadata catalog +
  connectors + identity + sync + events + governance + the control library/UI. The
  per-country One Fabric cells + the gateway "Anvaya One Fabric" + the Common DB are
  this layer.
- **Digital Brain = family intelligence** — reasoning over the graph along the
  maturity ladder (Reporting → Insights → Prediction → Recommendation → Automation →
  Autonomous). MVP sits at Reporting/Insights. See the companion canonical reference
  [`docs/digital-brain.md`](digital-brain.md) — **mandatory; implement this way only.**

## The 8 layers (the genetic code)

Each layer is **catalogue-driven metadata**, never hardcoded business data.

| # | Layer | "..." | Defines | Anvaya / OneFabric mapping |
|---|-------|-------|---------|----------------------------|
| 1 | **Identity** | Who we are | Identity, values, principles, core entities | Person, Circle/Family, Organisation; the entity catalog (one entity per record type per cell, e.g. `e_passport`); global login + per-country accounts (Common DB `users` / `user_accounts`). |
| 2 | **Ontology & Semantics** | What things mean | Common meaning, taxonomy, ontology, vocabulary, reference definitions | The OneFabric catalog: `CatalogEntity` / `CatalogField` / validation patterns / classifications; jurisdiction RuleSets; the data dictionary surfaced in `/admin` Entity Model + Catalogue. **This is the layer added in this update.** |
| 3 | **Relationships** | How we connect | How entities relate and interact | Typed relationships (spouse_of, parent_of, member_of, owns, …); `Membership` edges; the knowledge-graph mirror (`(:Person)-[:HOLDS]->(:Document)`, person↔person edges) in each cell's Neo4j. |
| 4 | **Knowledge** | What we know | Captured, organised, governed knowledge | The Information Library — structured **facts** (the product) linked to **documents** (evidence); records + record_files; the per-field compliance + classification metadata. |
| 5 | **Rules & Governance** | How we operate | Constitution, rules, decision rights, accountability | RBAC (`resolveAccess`/`can`), the command pipeline (Authorize → Validate → SecurityPolicy → Encrypt → Persist → Audit), data residency enforcement, retention/consent, envelope encryption (per-region KEK), tamper-evident hash-chained audit. |
| 6 | **Senses, Observability & Awareness** | How we observe | Collects, monitors, interprets signals | OpenTelemetry traces+metrics+structured logs; correlation IDs (x-request-id); Cells Health + Audit Log in `/admin`; health checks. (Future: Vision AI / OCR-MRZ document capture = "see".) |
| 7 | **Intelligence** | How we think | Turns data into insight, predictions, recommendations | Digital Brain: the maturity ladder over the graph; entity resolution to a golden record; AI document extraction (OCR/MRZ/barcode). MVP = Reporting/Insights. |
| 8 | **Actions & Adaptation** | How we respond | Executes, automates, continuously improves | Workflows, reminders/tasks, sharing/disclosure execution, legacy transfer; self-healing ops; the deploy/build factory. |

## What Digital DNA delivers

Trusted context · consistent & reusable capabilities · faster delivery / lower cost ·
secure by design · better decisions & outcomes · scalable innovation.

## How to follow this (engineering rules)

When adding or changing any capability, place it against a DNA layer and respect that
layer's concerns:

1. **Start physical, then fabric, then API** — add the physical table/columns first,
   surface it through the OneFabric entity model (CatalogEntity/CatalogField with
   validation regex, classification, **compliance flag**, audit base, temporal/status),
   then expose it via the API. (Standing rule.)
2. **Every entity carries the common mandatory fields** (createdBy/updatedBy/createdAt/
   updatedAt/status + compliance regimes) — Identity + Governance layers, physical and
   NOT NULL.
3. **Meaning lives in the catalog** (layer 2): no field exists without its ontology —
   label, type, validation pattern, classification, and compliance. Nothing hardcoded.
4. **Governance is built in, not bolted on** (layer 5): every mutation is audited
   (hash-chained), residency-routed to the correct country cell, and sealed with that
   region's KEK.
5. **Observability at every level** (layer 6): structured logs + traces + correlation
   IDs on every request; no PII/secrets in logs.
6. **Relationships are first-class** (layer 3): mirror persons/records and their edges
   into the per-cell graph as part of the write path.

These rules already govern the codebase; this document is the canonical statement of
*why* — the genetic code the platform is grown from.
