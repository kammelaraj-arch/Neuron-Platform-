# Country-Specific Identity Enrichment via Org Federation (dedapi)

Status: **in progress — built** (`ORG-001` shipped; `ORG-003/004` realised as a standalone app).
me.anvaya consumes governed guidance via `GET /federation/guidance` (`apps/api/src/federation/*`,
live dedapi when configured, else the governed reference catalogue in `@anvaya/contracts`). The
SOURCE OF TRUTH + dedapi provider is now a **separate, independent production app**:
- `apps/org-api` — org.anvaya.one governance API (org admins, governed guidance catalogue +
  governance rules, hash-chained audit) and the **dedapi** channel (`/dedapi/guidance`,
  `/dedapi/rules`, `/dedapi/metadata`, `/dedapi/validate-profile`) authenticated by issued API keys.
  Mirrors me.anvaya's **fabric topology** via `OrgRegionRouter`: a **Common DB** (org admins, API
  keys, audit) + **per-country cells** (DB India/UK/US) holding each country's governed guidance +
  rules; the cell split is config (`ORG_DATABASE_URL_<REGION>`), not a rewrite.
- `apps/org-web` — the org.anvaya.one governance console (bootstrap owner, manage catalogue/rules,
  issue dedapi keys, manage admins, audit-chain integrity).
- Deployed independently (`infra/scripts/deploy-org.sh`, `.github/workflows/deploy-org.yml`) with its
  own Postgres + containers + vhosts (`org.anvaya.one` + `dedapi.org.anvaya.one`).

This is the governed source of all country-specific identity information; **no bypass / alternative
flows are permitted** — the client only renders what the federation (dedapi) channel returns.

## 1. What it delivers
When a profile is created/updated, the system attaches **useful, governed, country-specific
information & links** to each identity/record type, per the person's country (IN / UK / US / …):
- Government guidance (e.g. Passport: Apply, Renew, Lost or Stolen, Contact, Embassy abroad,
  Emergency contact); Education links; Health & safety; Identity & verification requirements;
  Age-based rules & legal guardrails; Local support services.
- Applies to **every applicable type**: Passport, Driving licence, National Insurance (UK), NHS (UK),
  Aadhaar / PAN (IN), SSN (US), Finance / bank-specific, organisation-specific identifiers, etc.
- Content must be **accurate, governed, and continuously updated**.

## 2. Ownership & governance
- Country-specific information, metadata and rules are managed on **org.anvaya.one** (the
  organisation governance platform) — by **org administrators**, or the organisation itself when
  delegated permissions are enabled.
- Administrators ensure: compliance with regional law; alignment with Anvaya governance/guardrails;
  no unapproved/external flows; **full auditability** of changes. Only authorised admins may add /
  update / remove items.

## 3. The dedicated secure channel (dedapi)
A secure, organisation-bound connection between:
- **me.anvaya.one** (user-facing) ⇄ **org.anvaya.one** (governance), via
- **dedapi.org.anvaya.one** — the dedicated API channel, the **single source of truth** for
  identity-related information. Used to: fetch identity metadata, retrieve recommended links, pull
  governance rules, validate profile-creation requirements, and sync updates automatically.

In code this is the existing **federation plane**: `org_federation` data-source config per region
(`endpoint` + `api_key`) → point it at `https://dedapi.org.anvaya.one`. Until that host exists, the
seam resolves from a **governed seed catalog** in the control plane (like `org_mock` today) and a
**dummy/template connector** so organisations can integrate their own systems while respecting
Anvaya's governance framework.

## 4. Dummy / template API connector
`org.anvaya.one` provides a **template connector** that lets an organisation:
fetch country-specific metadata · retrieve recommended links · pull governance rules · validate
profile-creation requirements · sync updates automatically. It is a template to integrate the org's
own systems behind Anvaya's guardrails — never a bypass.

## 5. Data shape (proposed)
`GuidanceItem`: `{ id, country: RegionCode, entityType (passport|driving_licence|ni|nhs|aadhaar|…),
kind (apply|renew|lost|contact|embassy|emergency|guidance|support), label, url, summary?,
governedBy: 'org.anvaya.one', updatedBy, updatedAt }`. Served by region via the federation channel;
rendered as the action cards on each Information Library **type** page, filtered to the active
profile's country.

## 6. Build phases (backlog)
- **ORG-001 (first slice):** federation endpoint `GET /federation/guidance?type=&country=` serving a
  **governed seed catalog** (Passport for IN/UK/US to start), consumed by the library type page as
  the action cards. Provenance shown ("Governed by org.anvaya.one"). Repointable to `dedapi`.
- **ORG-002:** extend the seed to all applicable types × countries (driving licence, NI, NHS,
  Aadhaar/PAN, SSN, finance/bank, org-specific).
- **ORG-003:** the dummy/template connector contract + `dedapi` endpoint wiring + sync.
- **ORG-004:** org.anvaya.one admin governance UI (add/update/remove, audit, delegated permissions)
  — the separate platform; me.anvaya only consumes.

## 7. Non-negotiable
All identity handling, country-specific enrichment and governance flows follow the official Anvaya
federation process only. No alternative or bypass methods. The client never hardcodes this content;
it renders what `dedapi` (federation) returns.
