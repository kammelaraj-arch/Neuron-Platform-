#!/usr/bin/env python3
"""Generate the Anvaya program backlog tracker (docs/anvaya-backlog.xlsx).

This workbook is the living task/feature tracker for the Anvaya / OneFabric
programme. It contains PROGRAMME METADATA (tasks and features) only -- never any
product business data -- so it does not violate the project's no-mock-data rule.

Re-run to regenerate the seed workbook:
    python3 tools/backlog/generate_backlog.py

Status of individual rows is intended to be updated directly in Excel (the Status
and Priority columns are dropdown-validated). Regenerating overwrites the file, so
update the SEED below when adding new tasks, and keep status changes in the sheet
or reflect them here.
"""
from __future__ import annotations

import os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.utils import get_column_letter

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "docs", "anvaya-backlog.xlsx")

STATUSES = ["Not started", "In progress", "Done", "Blocked"]
PRIORITIES = ["P0", "P1", "P2", "P3"]
# Catalog-processing lifecycle (richer than backlog status).
CATALOG_STATUSES = ["Not started", "In progress", "Modeled", "Tested", "Done", "Deferred", "N/A"]
AREAS = [
    "Control Library", "OneFabric", "Anvaya Domain", "Backend Platform",
    "Digital Brain", "UI/UX", "Connectors", "Governance/Security",
]

# Backlog seed: (ID, Area, Milestone, Feature/Task, Description, Priority, Status, Dependencies, Notes)
BACKLOG = [
    # ---- Milestone 1: Standard UI Control Library (DETAILED) ----
    ("CL-001", "Control Library", "M1 Control Library", "Monorepo scaffold",
     "pnpm workspace + Turborepo, root tsconfig + project refs, ESLint/Prettier, Vitest base, CI (turbo lint/typecheck/test/build), /fixtures import ban rule.",
     "P0", "Not started", "", "Foundation for all packages"),
    ("CL-002", "Control Library", "M1 Control Library", "@anvaya/contracts package",
     "ControlContract interface, metadata types (Entity/Field/Catalog), permissions, audit, validation, enums. Built with tsup (ESM/CJS/d.ts).",
     "P0", "Not started", "CL-001", "Heart of the standard"),
    ("CL-003", "Control Library", "M1 Control Library", "Quarantined test fixtures",
     "Synthetic fixtures behind separate @anvaya/contracts/fixtures export; factories makeFieldMeta/makeContract; obviously-fake values; banned from production by lint+CI grep.",
     "P0", "Not started", "CL-002", "Test data only, never production"),
    ("CL-004", "Control Library", "M1 Control Library", "@anvaya/design-tokens",
     "TS-object tokens: base palette, sensitivity palette (green/amber/red + icon + text tokens), spacing, typography, radii, elevation, breakpoints (PWA), theme objects.",
     "P0", "Not started", "CL-001", "Consumable by web + RN"),
    ("CL-005", "Control Library", "M1 Control Library", "@anvaya/ui-core (headless)",
     "Reveal state machine (pure reducer), policy resolution, validation runners, formatting, audit builder. Peer react only (no react-dom/DOM).",
     "P0", "Not started", "CL-002", "Reused by ui-web and future ui-mobile"),
    ("CL-006", "Control Library", "M1 Control Library", "ui-core hooks",
     "useFieldPolicy, useReveal, useValidation, useAudit, useFormatting. Heavy unit tests (correctness proven here).",
     "P0", "Not started", "CL-005", ""),
    ("CL-007", "Control Library", "M1 Control Library", "Jurisdiction-aware validation/formatting",
     "ui-core validation/formatting + ControlContract accept jurisdiction/locale context; country-specific formats/validation for US/India/UK; demo via synthetic US/India/UK fixtures.",
     "P1", "Not started", "CL-006", "Country-specific rules, metadata-driven"),
    ("CL-015", "Control Library", "M1 Control Library", "i18n / localisation layer",
     "Locale + message-catalog layer in ui-core/ui-web; Intl date/number/currency formatting; multi-script rendering (Devanagari/Bengali/Tamil/Telugu/Kannada/Malayalam/Gurmukhi/Gujarati...) + fonts; RTL/bidi (Urdu/Kashmiri/Sindhi). All 22 scheduled Indian languages + English.",
     "P1", "Not started", "CL-006", "All Indian languages + English"),
    ("CL-016", "Control Library", "M1 Control Library", "Data category dimension in controls",
     "ControlContract.category (primary|secondary|additional, extensible); controls/renderer surface category for prioritised display and completeness. Orthogonal to sensitivity.",
     "P1", "Not started", "CL-002", "Primary/Secondary/Additional"),
    ("CL-008", "Control Library", "M1 Control Library", "@anvaya/ui-web foundation",
     "ThemeProvider, token-bound primitives (Box/Text/Icon/Stack), shared Loading/Empty/Error states, a11y utils (focus trap, live region), Storybook 8 + a11y/interactions addons, vanilla-extract.",
     "P0", "Not started", "CL-004,CL-006", ""),
    ("CL-009", "Control Library", "M1 Control Library", "FLAGSHIP: SensitivityField + family",
     "SensitivityBorder (colour+icon+text), Masked/Redacted/Verified, ProvenancePopover, RevealStepUpModal (PIN), SensitivityLabel/PermissionBadge/AuditBadge. Tiered reveal; audit on every attempt. Stories+play+axe tests.",
     "P0", "Not started", "CL-008", "Proves the whole contract end-to-end"),
    ("CL-010", "Control Library", "M1 Control Library", "Input controls",
     "Text, SecureText, Date, SecureDate, Dropdown, MultiSelect, Typeahead, Toggle, Checkbox, RadioGroup, RichText, TagEditor, FileUpload, MediaUpload.",
     "P1", "Not started", "CL-009", "Catalog group 3"),
    ("CL-011", "Control Library", "M1 Control Library", "Data/display controls",
     "Table, Grid, List, Card, DetailView, SummaryStrip, Timeline, RelatedItemsPanel, ActivityLog, FactCard.",
     "P1", "Not started", "CL-009", "Catalog group 4"),
    ("CL-012", "Control Library", "M1 Control Library", "Nav/workflow controls",
     "SearchBar, FilterBar, Sort, Pagination, Tabs, Drawer, Modal, Stepper, Confirm/Share/Permission/Approval dialogs.",
     "P1", "Not started", "CL-009", "Catalog group 5"),
    ("CL-013", "Control Library", "M1 Control Library", "Lookup composites",
     "PersonLookup, OrganizationLookup, AddressLookup, ContactLookup, FinancialAccountLookup.",
     "P2", "Not started", "CL-010", "Catalog group 6; touch the graph"),
    ("CL-014", "Control Library", "M1 Control Library", "@anvaya/metadata-renderer",
     "Control registry (ControlType->component), resolveControl, MetadataForm/Table/DetailView. Integration tests: render from synthetic catalog + injected permission decision; permission-aware; audit on reveal; no fixtures in prod.",
     "P0", "Not started", "CL-009", "Metadata-driven UI engine"),

    # ---- OneFabric (platform) ----
    ("OF-001", "OneFabric", "M2 Platform", "Metadata registry / data catalog",
     "Self-describing meta-model: every Source/Entity/Field/Relationship/Classification/Policy as catalogued records. Powers metadata-driven UI.", "P0", "Not started", "", ""),
    ("OF-002", "OneFabric", "M2 Platform", "Connector framework + registry",
     "Uniform connector contract: connect/sync/list/fetch/watch/disconnect/revoke. Sources normalize into canonical graph model.", "P0", "Not started", "", ""),
    ("OF-003", "OneFabric", "M2 Platform", "OAuth / federated identity",
     "Google Sign-In, Apple Sign In, Magic Link; encrypted token storage; never store third-party passwords.", "P0", "Not started", "", "Passkeys/MFA later"),
    ("OF-004", "OneFabric", "M2 Platform", "Encryption / KMS",
     "Envelope encryption hierarchy: Platform>Tenant>Circle(family)>Person>Record>Field keys; rotation; revocation. Cross-circle sharing = scoped envelope grant. Region-local KMS.", "P0", "Not started", "", "Circle-scoped keys"),
    ("OF-005", "OneFabric", "M2 Platform", "Sync engine + cursors", "Incremental sync from sources; sync cursors per connector account.", "P1", "Not started", "OF-002", ""),
    ("OF-006", "OneFabric", "M2 Platform", "Event bus + audit bus",
     "Domain events (person.created, document.ingested, share.created, ...); append-only audit log.", "P0", "Not started", "", ""),
    ("OF-007", "OneFabric", "M2 Platform", "Mapping + transformation engines", "Normalize source schemas to canonical graph model.", "P1", "Not started", "OF-002", ""),
    ("OF-008", "OneFabric", "M3 Intelligence", "Entity resolution -> Digital DNA reference",
     "Golden/canonical record per real-world entity; resolve same person/family across sources.", "P1", "Not started", "OF-001", ""),
    ("OF-009", "OneFabric", "M2 Platform", "Jurisdiction / RuleSet catalog",
     "Country-specific rules as metadata for US/India/UK: ID formats, postcode/phone/address, currency/date, reference data, compliance (retention/privacy regime/consent).", "P1", "Not started", "OF-001", "US/India/UK"),
    ("OF-010", "OneFabric", "M2 Platform", "Governance layer",
     "Classification/sensitivity, DATA CATEGORY (primary/secondary/additional), lineage, provenance, consent, retention, data residency enforcement.", "P0", "Not started", "OF-001", ""),
    ("OF-011", "OneFabric", "M2 Platform", "Data residency / region cells",
     "Per-region cells (IN, UK, US) each with own graph DB, blob store, search index, KMS keys. Tenant pinned to home region; personal data/keys never leave. Global control plane holds only routing + non-personal schema. India region first.", "P0", "Not started", "OF-004", "Residency-ready + operate regions, India first"),
    ("OF-012", "OneFabric", "M2 Platform", "Data categorisation classification",
     "First-class category dimension (Primary/Secondary/Additional, extensible) on entities/fields/facts; drives prioritised display, magic moment, completeness scoring. Orthogonal to sensitivity.", "P1", "Not started", "OF-001", "Primary/Secondary/Additional"),

    # ---- Backend platform ----
    ("BE-001", "Backend Platform", "M2 Platform", "NestJS modular monolith scaffold", "DDD modules, clean architecture, no microservices initially.", "P0", "Not started", "", ""),
    ("BE-002", "Backend Platform", "M2 Platform", "Neo4j graph integration", "Graph driver, canonical graph schema (nodes/edges), migrations. Hybrid: blobs linked, not stored.", "P0", "Not started", "BE-001", ""),
    ("BE-003", "Backend Platform", "M2 Platform", "Command pipeline",
     "Authenticate>Resolve Tenant>Resolve Family>Authorize>Validate>DataQuality>SecurityPolicy>BusinessRules>Encrypt>Persist>Audit>PublishEvent>ShapedResponse. No CRUD.", "P0", "Not started", "BE-001,OF-004,OF-006", ""),
    ("BE-004", "Backend Platform", "M2 Platform", "Strongly-typed API contracts", "Command/typed-query contracts shared with web/mobile; permission-shaped responses.", "P0", "Not started", "BE-003", ""),
    ("BE-005", "Backend Platform", "M2 Platform", "Authorization engine",
     "Multi-dimensional: field/record/family/tenant/purpose/consent-based. Server is sole authority.", "P0", "Not started", "BE-003", ""),

    # ---- Anvaya domains ----
    ("DOM-020", "Anvaya Domain", "Later", "Books library",
     "Catalogue the family's books / reading collection as a Library category: title, author, ISBN, format, location/shelf, owner, lent-to, rating/notes. Future: reading lists, recommendations, ISBN-scan import.", "P3", "Not started", "DOM-006", "Requested addition"),
    ("DOM-021", "Anvaya Domain", "Later", "Document auto-fill for ALL document types (OCR or barcode)",
     "Auto-fill every document type from a photo/scan: OCR (+ MRZ TD1/TD2/TD3 where present: passport done, visa/BRP, some IDs) OR barcode/PDF417/QR where available (US driving licence, Aadhaar QR). Per-document extraction templates keyed off the catalog fields; photo/scan -> extract -> PRE-FILL the catalog fields -> user reviews before save (never auto-save); confidence shown; server-side OCR/vision endpoint.", "P2", "Not started", "DOM-005,DB-001", "Requested: auto-fill all document types (OCR or barcode). ON HOLD pending confirmation. Passport MRZ already shipped."),
    ("DOM-001", "Anvaya Domain", "M2 Identity/Family", "Identity domain", "Person, DigitalIdentity, Verification.", "P0", "Not started", "BE-003", ""),
    ("DOM-002", "Anvaya Domain", "M2 Identity/Family", "Family & Household", "Family unit, household, members. Modelled as Circle{circleType:family} for forward-compat.", "P0", "Not started", "DOM-001", "Family = a Circle"),
    ("DOM-016", "Anvaya Domain", "Later (design now)", "Circle abstraction (extend beyond family)",
     "Generalize Family -> Circle (trusted group) with circleType (family|friends|extended_family|care_circle|household|community|professional). Person multi-circle Membership edge (role+scope). Circle-scoped keys/governance/audit. MVP instantiates family only.", "P1", "Not started", "DOM-002", "Friends/communities later, no rework"),
    ("DOM-017", "Anvaya Domain", "Later (design now)", "Polymorphic share recipients",
     "ShareRecipient = External | Person | Circle from day one. Enables sharing with friends (Person/Circle) via existing consent/expiry/masking/redaction/audit. Cross-circle = scoped envelope grant, not record move.", "P1", "Not started", "DOM-010", "Key hook to extend to friends"),
    ("DOM-003", "Anvaya Domain", "M2 Identity/Family", "Relationship & Role", "Typed relationships (parent/child/guardian/spouse...), roles/privileges.", "P0", "Not started", "DOM-002", ""),
    ("DOM-004", "Anvaya Domain", "M2 Identity/Family", "Contact points & Address", "Multiple contact points/addresses; verification; effective dates.", "P1", "Not started", "DOM-001", ""),
    ("DOM-005", "Anvaya Domain", "M3 Documents/Facts", "Documents & evidence links", "Upload/classify/version/expiry; EvidenceLink ties facts to source docs.", "P0", "Not started", "DOM-002", ""),
    ("DOM-006", "Anvaya Domain", "M3 Documents/Facts", "Information Registry (facts)", "Structured facts, classified, permission-controlled, linked to evidence. The product.", "P0", "Not started", "DOM-005", ""),
    ("DOM-007", "Anvaya Domain", "M4 Financial/Assets", "Financial records", "Institution/Account/Statement (statements only; no open banking/transactions).", "P2", "Not started", "DOM-006", ""),
    ("DOM-008", "Anvaya Domain", "M4 Financial/Assets", "Assets", "Property/Vehicle/Insurance/Subscription/Pension; ownership/value/status.", "P2", "Not started", "DOM-006", ""),
    ("DOM-009", "Anvaya Domain", "M4 Financial/Assets", "Organizations", "Bank/School/Employer/Council/Utility; relationships & interactions.", "P2", "Not started", "DOM-006", ""),
    ("DOM-010", "Anvaya Domain", "M3 Sharing", "Sharing & disclosure", "Share/SharedItem/Consent; masking/redaction/expiry/revocation/approval; audit.", "P0", "Not started", "DOM-006", "Highest differentiator"),
    ("DOM-011", "Anvaya Domain", "M3 Search", "Universal search", "Search facts/documents/assets/orgs/events/media; permission-respecting.", "P1", "Not started", "DOM-006", ""),
    ("DOM-012", "Anvaya Domain", "M3 Audit", "Audit domain", "Permanent log of view/create/edit/share/export/delete/revoke/break-glass.", "P0", "Not started", "BE-003", ""),
    ("DOM-013", "Anvaya Domain", "M5 Media/Events", "Media & albums", "Photos/videos/audio; albums; linked to people/events/places.", "P3", "Not started", "DOM-006", ""),
    ("DOM-014", "Anvaya Domain", "M5 Media/Events", "Life events & timeline", "Birth/marriage/house/job/retirement; link people/docs/assets/orgs.", "P2", "Not started", "DOM-006", ""),
    ("DOM-015", "Anvaya Domain", "M5 Media/Events", "Tasks & reminders", "Workflow/AI-created tasks; scheduled reminders.", "P3", "Not started", "DOM-014", ""),

    # ---- Digital Brain (maturity ladder) ----
    ("DB-001", "Digital Brain", "M3 Intelligence", "AI document extraction & classification", "Extract facts from documents; classify; confidence; evidence links.", "P1", "Not started", "DOM-005", "Powers magic moment"),
    ("DB-002", "Digital Brain", "M3 Intelligence", "L1 Reporting (magic moment)", "'Here is everything important we found about your family' inventory.", "P0", "Not started", "DB-001", "MVP"),
    ("DB-003", "Digital Brain", "M3 Intelligence", "L2 Insights", "Completeness/gaps: 'records 80% complete; here's what's missing'.", "P1", "Not started", "DB-002", "MVP"),
    ("DB-004", "Digital Brain", "M4 Intelligence", "L3 Prediction", "Expiries/renewals: 'passport expires in 3 months'.", "P2", "Not started", "DB-003", ""),
    ("DB-005", "Digital Brain", "M4 Intelligence", "L4 Recommendation", "Next best actions: 'renew now', 'share with solicitor'.", "P2", "Not started", "DB-004", ""),
    ("DB-006", "Digital Brain", "Later", "L5 Automation", "Execute approved actions: auto-prepare share packages, auto-reminders.", "P3", "Not started", "DB-005", "Later"),
    ("DB-007", "Digital Brain", "Later", "L6 Autonomous", "Agentic family operations; act/learn/optimize continuously.", "P3", "Not started", "DB-006", "Much later; out of MVP"),

    # ---- UI/UX surfaces ----
    ("UI-001", "UI/UX", "M3 Experience", "Magic-moment onboarding flow", "Connect Drive/Gmail -> inventory assembles -> reveal. Bespoke polish.", "P0", "Not started", "DB-002,CON-001", ""),
    ("UI-002", "UI/UX", "M3 Experience", "Family graph view", "Navigable relationship map (people/households/connections).", "P1", "Not started", "DOM-003,CL-011", ""),
    ("UI-003", "UI/UX", "M3 Experience", "Fact cards (Information Registry)", "Facts as first-class cards: value+provenance+verification+share state.", "P0", "Not started", "DOM-006,CL-011", ""),
    ("UI-004", "UI/UX", "M3 Experience", "Timeline view", "Life events with linked people/docs/assets.", "P2", "Not started", "DOM-014,CL-011", ""),
    ("UI-005", "UI/UX", "M3 Experience", "Universal search bar (front door)", "Ask-anything search; later NL entry to Digital Brain.", "P1", "Not started", "DOM-011", ""),
    ("UI-006", "UI/UX", "M3 Experience", "Share package builder", "Select facts/docs/media; masked/redacted preview; expiry; revoke.", "P1", "Not started", "DOM-010,CL-012", ""),
    ("UI-007", "UI/UX", "M3 Experience", "Trust-first design system", "Calm/bank-grade aesthetic; colour reserved for security state; provenance everywhere.", "P1", "Not started", "CL-008", ""),
    ("UI-008", "UI/UX", "M2 Platform", "Control-library ratchet: migrate ALL family-app fields off raw inputs",
     "MANDATORY: every data-entry field in the family app must render through the OneFabric control library (LibraryField / MetadataField + ui-web controls), never a raw <input>/<select>/<textarea>. Enforced permanently by apps/web/scripts/check-controls.mjs (wired into `lint`) as a RATCHET: new code can't add raw controls and migrated surfaces can't regress. Burn down the shrinking ALLOWLIST: settings, signup, login, InfoTree, AddRecordModal, AccountSwitcher, SectionForm, steps/PersonalStep, steps/FamilyStep. Done: My Profile + Also-known-as. May require new library controls (e.g. password, search, date-range) — create them in ui-web first, then use. Field/control-level audit+observability wired via ControlContract.onAudit -> emitClientAudit.", "P1", "In progress", "CL-003", "Profile + AKA migrated; phone/email controls + controlled image added; guard live"),

    # ---- Connectors ----
    ("CON-001", "Connectors", "M4 Connectors P1", "Google Drive connector", "Phase 1 connector via OneFabric framework.", "P0", "Not started", "OF-002,OF-003", ""),
    ("CON-002", "Connectors", "M4 Connectors P1", "Gmail connector", "Phase 1; email attachments as document source.", "P0", "Not started", "OF-002,OF-003", ""),
    ("CON-003", "Connectors", "M4 Connectors P1", "OneDrive connector", "Phase 1.", "P1", "Not started", "OF-002,OF-003", ""),
    ("CON-004", "Connectors", "M4 Connectors P1", "Outlook connector", "Phase 1.", "P1", "Not started", "OF-002,OF-003", ""),
    ("CON-007", "Connectors", "M4 Connectors P1", "Yahoo Mail connector",
     "Connect Yahoo Mail to the inbox/contacts the same way as Gmail & Outlook. Yahoo OAuth2 (OIDC) app + scopes (mail-r/-w, profile); reuse the existing connect/oauth provider framework (add a 'yahoo' ProviderId), IMAP fallback as a stopgap. Read + write (reply/forward/compose/delete) + contacts import + Save-contact, mirroring the shipped Gmail/Outlook flows.",
     "P2", "Not started", "OF-002,OF-003", "Requested by owner; do AFTER the Gmail/Outlook read+write client is settled. Same treatment as the other mail providers."),
    ("CON-005", "Connectors", "Later", "Phase 2 connectors", "Google Photos, Apple Photos, Calendar.", "P3", "Not started", "OF-002", "Later"),
    ("CON-006", "Connectors", "Later", "Phase 3 connectors", "Government, Financial Institutions, Insurance.", "P3", "Not started", "OF-002", "Later"),

    # ---- Governance/Security (cross-cutting) ----
    ("GOV-001", "Governance/Security", "M2 Platform", "Envelope encryption implementation", "Implement the key hierarchy; KMS/HSM integration.", "P0", "Not started", "OF-004", ""),
    ("GOV-002", "Governance/Security", "M3 Sharing", "Break-glass + approval workflow", "Explicit approval, audit trail, optional owner notification.", "P1", "Not started", "DOM-012", ""),
    ("GOV-003", "Governance/Security", "M2 Platform", "Audit-everything coverage", "view/create/edit/share/export/delete/revoke/break-glass all audited.", "P0", "Not started", "OF-006,DOM-012", ""),
    ("GOV-006", "Governance/Security", "M2 Platform", "Tamper-evident audit log",
     "Append-only, hash-chained (each entry hashes previous), optionally signed. who/what/when/why/where + before/after hashes + outcome. Queryable/exportable; retention per jurisdiction; never logs plaintext secrets/values.", "P0", "Not started", "DOM-012,OF-006", "Very strong audit"),
    ("OF-013", "OneFabric", "M2 Platform", "Observability stack",
     "OpenTelemetry traces+metrics+structured logs across command pipeline & connectors; correlation IDs; health checks; SLOs + alerting; error tracking. No PII/secrets in logs/traces (redaction enforced). 'Senses & Observability' layer.", "P0", "Not started", "BE-003", "Very strong observability"),
    ("OF-014", "OneFabric", "M2 Platform", "Platform admin: add-a-new-country self-service (auto-provision region cell)",
     "Platform Admin capability to onboard a new jurisdiction end-to-end from the admin UI: admin selects the country + its capabilities (residency region, KEK, compliance regimes, address provider), and the platform AUTO-GENERATES and wires up all required components: (1) create the country Postgres DB (anvaya_<cc>) + run migrateRegion; (2) generate+persist a per-country KEK (DATA_KEK_<CC>); (3) provision the per-country Neo4j/graph scope; (4) register the country's One Fabric cell service (FABRIC_REGION=<CC>) and LINK it into the gateway 'Anvaya One Fabric' (FABRIC_URL_<CC> + proxy routing); (5) seed the Jurisdiction/RuleSet (ID formats, postcode/phone/address, currency/date, compliance regime via regimesFor) + per-country entity catalog + address API provider; (6) make the new region selectable in signup/account-switcher. Idempotent, gated, add-only; control plane (Common DB) records the new cell in the routing table. Builds on OF-011 region cells + the 3-fabric gateway architecture already shipped.", "P1", "Not started", "OF-011,OF-009,OF-004", "Requested: admin selects capability -> auto-create DB/OneFabric/link to main fabric + all required components"),
    ("GOV-004", "Governance/Security", "M2 Platform", "Country-specific compliance", "US (state laws/CCPA), India (DPDP Act 2023), UK-GDPR; data residency, retention per jurisdiction.", "P1", "Not started", "OF-009,OF-011", "US/India/UK"),

    # ---- Family app — live build (recent) ----
    ("FAPP-001", "UI/UX", "M2 Family App", "Address lookup by country (UK Ideal Postcodes, IN/US Google)",
     "Every address lookup routes by the FIELD's country, not the caller's region. UK uses Ideal Postcodes/postcodes.io first (not Google); per-country field shape; verified fields read-only (lock label reflects real source: 'verified' vs 'from map').", "P1", "Done", "", "Shipped + deployed."),
    ("FAPP-002", "UI/UX", "M2 Family App", "Add-member / signup wizard hardening",
     "Required fields BLOCK progression (DOB, contact-for-invite, complete address). Password + checkbox render through the control library (no raw inputs). Clear 'session expired' message; re-fetch circle on submit.", "P1", "Done", "", "Shipped + deployed."),
    ("FAPP-003", "UI/UX", "M2 Family App", "Information Library tree by selected profile's country",
     "Library tree loads document types for the SELECTED profile's country (IN -> Aadhaar/PAN/Voter ID; UK -> NI; US -> SSN). Collapsed by default; re-filters on profile change. memberDetail returns countryOfResidence + residency region.", "P1", "Done", "", "Shipped + deployed."),
    ("FAPP-004", "UI/UX", "M2 Family App", "Single info icon per field; DOB amber sensitivity",
     "Merged the duplicate help-text (i) into the provenance popover (one (i) per field). Per-field securityLevel: DOB = confidential (amber tier), still editable in edit mode (edit decoupled from masking).", "P2", "Done", "", "Shipped + deployed (688f3a57)."),
    ("FAPP-005", "UI/UX", "M2 Family App", "Read-only profile (cards) by default + Edit on demand",
     "Profile defaults to a calm, categorised read-only card view (label - value, sensitive flagged, empty optionals hidden); 'Edit profile' opens the form, 'Done'/Save returns to view. Profile ID badge shows the profile's own country.", "P1", "Done", "", "Shipped + deployed (7d7ac345)."),
    ("FAPP-006", "UI/UX", "M2 Family App", "Signup copy: security/encryption-led, no 'identity'",
     "Hero leads with encryption + 'only you and the people you choose can see it' + in-country/compliant storage; avoids the word 'identity'. App-purpose text added.", "P2", "Done", "", "Shipped + deployed."),
    ("SEC-010", "Governance/Security", "M2 Platform", "Information access levels L0-L3 (step-up + auto-revert)",
     "Highest-security model (user-chosen): L0 Open (default) -> L1 Personal (PIN) -> L2 Sensitive (PIN + OTP) -> L3 Restricted (PIN + OTP + password re-auth). Classify every Information Library category/type AND field by required level; lock items above the current level (show locked + level badge); raise level via step-up modal. Inactivity auto-revert to L0 (3-10 min, configurable) enforced as a SERVER-SIDE session grant expiry (not just UI). L2/L3 data endpoints require the grant. Per-user PIN + TOTP setup in Settings. MFA at login at go-live.", "P1", "Not started", "BE-002", "OUTSTANDING. User chose highest-security (factor-based) model. See docs/security-access-levels.md."),
    ("SEC-011", "Governance/Security", "M2 Platform", "Per-user PIN + authenticator (TOTP) for step-up",
     "Move the fabric-scoped security PIN to a PER-USER PIN; reuse the existing per-user TOTP enrol/verify. User-facing Security settings to set/replace PIN and enrol/disable OTP. Needed by SEC-010.", "P1", "Not started", "SEC-010", "PIN is currently fabric-scoped; OTP already per-user."),
    ("OPS-002", "Backend Platform", "M2 Platform", "Gated server-side factory reset (testing)",
     "node dist/db/reset.js purges all accounts + family data across Common + every cell + legacy DB, keeping config/catalog/audit. Runs in deploy AFTER the split, gated by ANVAYA_RESET=WIPE-ALL (reset_data input). Never fires on a normal deploy.", "P2", "Done", "", "Shipped."),
    ("OPS-003", "Backend Platform", "M2 Platform", "Admin: accounts list + hold/delete + reset password",
     "Platform admin Accounts page: list every login, hold/reactivate, full-delete (purge across cells), reset password (bcrypt). Separate admin-login; sree@sree.com is platform admin.", "P1", "Done", "", "Shipped + deployed."),
    ("OPS-004", "Backend Platform", "M2 Platform", "API resilience: lazy-load imapflow + bundle repair",
     "imapflow import was crashing API startup (iconv-lite encodings missing from the pnpm-deploy bundle), taking down auth/profile/family. Now lazy-loaded so the API always boots; deploy repairs iconv-lite/encodings in the bundle.", "P0", "Done", "", "Shipped + deployed."),

    # ---- Information access levels (security) ----
    ("SEC-010b", "Governance/Security", "M2 Platform", "Information Library access levels L0-L3 (client gating)",
     "Categories classified by level (Identity/Finance/Health/Legal=L3, Insurance=L2, Address/Property/Vehicles/Education=L1, Utilities/Subscriptions=L0). Real LEVEL selector + lock-above-level with step-up modal (L1 PIN, L2 +OTP, L3 +password); inactivity auto-revert. No Level 4 (wills/POA stay L3; Locker is a workflow). Server-side grant enforcement of L2/L3 data endpoints is the remaining phase.", "P1", "In progress", "SEC-011", "Client gating shipped; server enforcement pending."),
    ("SEC-012", "Governance/Security", "M2 Platform", "Digital Locker (legacy release) on top of L3",
     "Wills/POA/vault items at L3 plus a Locker control: break-glass / nominee release on death/incapacity, optional dual-control + time-delay, fully audited. NOT a 4th access level.", "P2", "Not started", "SEC-010", "User asked about a Level 4 — decided: keep L0-L3, Locker = workflow."),

    # ---- Org federation: country-specific identity enrichment (dedapi) ----
    ("ORG-001", "OneFabric", "M2 Platform", "Country-specific guidance via federation (first slice: Passport)",
     "GET /federation/guidance?type=&country= serving governed action cards (Passport + driving licence/NI/NHS/Aadhaar/PAN/SSN, IN/UK/US: Apply/Renew/Lost/Contact/Embassy/Emergency + guidance/support) consumed on the Information Library type page (GuidancePanel), filtered to the active profile's country, with a 'Governed by org.anvaya.one · via dedapi' provenance chip. me.anvaya calls the live dedapi endpoint when configured, else the governed @anvaya/contracts reference. NO client-hardcoded content (no bypass).", "P1", "Done", "OF-013", "Built. apps/api federation + apps/web GuidancePanel + @anvaya/contracts GUIDANCE_SEED. See docs/org-federation-identity-enrichment.md."),
    ("ORG-002", "OneFabric", "M2 Platform", "Extend governed guidance to all identity types x countries",
     "Driving licence, National Insurance (UK), NHS (UK), Aadhaar/PAN (IN), SSN (US), finance/bank-specific, organisation-specific identifiers — for all supported countries. Accurate, governed, continuously updated. Starter set seeded; broaden coverage + keep current via org.anvaya.one.", "P1", "In progress", "ORG-001", "Passport + DL/NI/NHS/Aadhaar/PAN/SSN seeded; extend per type/country."),
    ("ORG-003", "OneFabric", "M2 Platform", "dedapi connector (real) + sync",
     "Dedicated secure org-bound channel dedapi.org.anvaya.one (me.anvaya ⇄ org.anvaya): /dedapi/guidance, /dedapi/rules, /dedapi/metadata, /dedapi/validate-profile — API-key authenticated. Real (not dummy) provider in apps/org-api serving the governed catalogue + rules. Single source of truth; no bypass. Remaining: scheduled sync/cache + per-scope keys.", "P1", "In progress", "ORG-001", "Built in apps/org-api (DedapiController + key auth). me.anvaya consumes via org_federation endpoint config."),
    ("ORG-004", "Governance/Security", "M2 Platform", "org.anvaya.one — independent governance platform",
     "Standalone production app for organisations (apps/org-api + apps/org-web), own Postgres + deploy (org.anvaya.one + dedapi.org.anvaya.one). Org admins (owner/admin/editor/viewer) add/update/remove governed guidance + rules with full auditability (hash-chained) and issue dedapi keys. me.anvaya only consumes via dedapi.", "P2", "In progress", "ORG-003", "Built: bootstrap, RBAC, guidance/rules CRUD, key lifecycle, audit verify. Remaining: delegated org-tenant permissions + compliance guardrail editor."),
    ("ORG-005", "OneFabric", "M2 Platform", "Validate records against governed rules on save (create/update trigger)",
     "On saving a record, me.anvaya calls dedapi /validate-profile against the governed rules (required fields, min age, ID format) and blocks/surfaces issues inline; pure rule evaluation is unit-tested in org-api. Fail-open when no org platform configured.", "P2", "In progress", "ORG-003", "Built for AddRecordModal; extend to member-profile create/update + warn-vs-block policy."),
    ("ORG-006", "Governance/Security", "M2 Platform", "Governed compliance & rights guardrails per country",
     "Compliance notices (regional law / data-protection regime / people's rights) as a governed entity per country (and optional per type): seeded (UK GDPR, India DPDP 2023, US state privacy), CRUD in the org console, served via dedapi GET /compliance, and surfaced in the family app's guidance panel with severity (info/rights/legal).", "P2", "Done", "ORG-004", "Built end-to-end: contracts COMPLIANCE_SEED, org-api compliance_notes cells, org-web Compliance tab, me.anvaya /federation/compliance + GuidancePanel."),
    ("ORG-007", "OneFabric", "M2 Platform", "org.anvaya.one full fabric topology (Common + per-country cells)",
     "OrgRegionRouter: Common control-plane DB (admins/keys/audit) + per-country fabric cells (DB India/UK/US) holding each country's governed guidance/rules/compliance. Config seam (ORG_DATABASE_URL_<REGION>) to split cells onto separate hosts. Fabric overview in the console shows cell status + counts.", "P2", "Done", "ORG-004", "Mirrors me.anvaya topology. deploy-org.sh provisions Common + IN/UK/US."),
]

INFRA_SERVERS = [
    # (Name, Environment, Provider, Location, IPv4, OS, RAM_GB, Storage_GB, Domains, Status, Notes)
    ("ShitalEco Server01", "Shared Dev", "Vultr", "London, UK", "192.248.147.205",
     "Ubuntu 22.04 x64", 2, 55,
     "shitaleco.com; anvaya.one (pending DNS)",
     "Active",
     "Shared server (dev/staging). Nginx reverse-proxy routes by domain: "
     "shitaleco.com -> existing app; anvaya.one -> localhost:3000 (Next.js). "
     "Migrate Anvaya to dedicated India-region server before production launch."),
]

INFRA_DOMAINS = [
    # (Domain, Type, Target/IP, Registrar, Registered, Expiry, Status, Notes)
    ("anvaya.one", "A", "192.248.147.205", "TBC", "TBC", "TBC",
     "Pending — DNS not yet pointed",
     "Add A record @ + www -> 192.248.147.205. "
     "Nginx vhost reverse-proxies to localhost:3000 (Anvaya Next.js). "
     "certbot SSL: certbot --nginx -d anvaya.one -d www.anvaya.one"),
    ("dev.anvaya.one", "A", "192.248.147.205", "GoDaddy", "TBC", "TBC",
     "Planned", "Anvaya app dev/staging. Nginx -> 127.0.0.1:3001 (reserved 503 until deployed)."),
    ("app.anvaya.one", "A", "192.248.147.205", "GoDaddy", "TBC", "TBC",
     "Planned", "Anvaya app production. Nginx -> 127.0.0.1:3002. Repoints to India-region server at prod launch."),
    ("admin.anvaya.one", "A", "192.248.147.205", "GoDaddy", "TBC", "TBC",
     "Planned", "Anvaya product admin/back-office (prod). Nginx -> 127.0.0.1:3003. Distinct from fabric (OneFabric admin)."),
    ("admin.dev.anvaya.one", "A", "192.248.147.205", "GoDaddy", "TBC", "TBC",
     "Planned", "Anvaya admin (dev). Nginx -> 127.0.0.1:3004."),
    ("api.anvaya.one", "A", "192.248.147.205", "GoDaddy", "TBC", "TBC",
     "Planned", "OneFabric API (prod). Nginx -> 127.0.0.1:4000."),
    ("api.dev.anvaya.one", "A", "192.248.147.205", "GoDaddy", "TBC", "TBC",
     "Planned", "OneFabric API (dev). Nginx -> 127.0.0.1:4001."),
    ("fabric.anvaya.one", "A", "192.248.147.205", "GoDaddy", "TBC", "TBC",
     "Planned", "OneFabric admin/console. Nginx -> 127.0.0.1:4100."),
    ("shitaleco.com", "A", "192.248.147.205", "TBC", "TBC", "TBC",
     "Active", "Existing site on ShitalEco Server01. Not affected by Anvaya addition."),
]

# Catalog processing tracker: (Catalog ID, Type, Item, Origin / Source, Maps To, Status, Tests, Notes)
# Tracks how the OneFabric catalog is processed/modelled and where each piece lives.
# Update Status as items move through Not started -> Modeled -> Tested -> Done.
CATALOG = [
    # ---- Source databases processed (structure reused; NO business data imported) ----
    ("SRC-001", "Source DB", "OneOrg.db (data dictionary)",
     "Uploaded SQLite", "packages/contracts/src/types/catalog.ts", "Done", "typecheck",
     "Organisation->Application->Entity->EntityField + Relationship + Regex. Structure reused as the OneFabric catalog spine."),
    ("SRC-002", "Source DB", "org_platform20.db (full metadata platform)",
     "Uploaded SQLite", "catalog/catalog-presentation/access-control/audit", "Done", "typecheck",
     "16 sys_* tables: catalog + forms/controls/menu + RBAC + audit_log. Mapped into 4 contract layers."),
    ("SRC-003", "Source DB", "OneOrgConfigDBv1.db (cooking-device telemetry)",
     "Uploaded SQLite", "—", "Deferred", "",
     "Runtime device data, not catalog structure. Example of a source OneFabric would CATALOG (not copy) later."),
    ("SRC-004", "Source DB", "org_system.db",
     "Uploaded SQLite", "—", "N/A", "",
     "Empty (0 bytes). No action."),

    # ---- OneFabric catalog meta-model layers (built) ----
    ("MM-001", "Meta-model", "Catalog spine (Organisation/DataSource/Entity/Field)",
     "OneOrg.db", "contracts/src/types/catalog.ts", "Done", "typecheck",
     "DataSourceKind, CatalogEntity, CatalogField, CatalogRecordBase, LifecycleStatus, RegionCode."),
    ("MM-002", "Meta-model", "Field governance (criticality, DQ, search, classification)",
     "org_platform20.db", "contracts/src/types/catalog.ts", "Done", "typecheck",
     "Criticality, DataQualityCheck, FieldSearchBehavior; is_secure/is_public collapse into Classification."),
    ("MM-003", "Meta-model", "Relationships + temporal validity",
     "OneOrg/org_platform20", "contracts/src/types/catalog.ts", "Done", "typecheck",
     "CatalogRelationship + cardinality + validFrom/validTo (life events: marriage/divorce)."),
    ("MM-004", "Meta-model", "Validation pattern registry (jurisdiction-aware)",
     "org_platform20 sys_regex", "contracts/src/types/catalog.ts", "Done", "typecheck",
     "ValidationPattern; one registry holds US SSN / UK NI / India PAN."),
    ("PR-001", "Presentation", "Forms / FormFields / Controls / Menu",
     "org_platform20", "contracts/src/types/catalog-presentation.ts", "Done", "typecheck",
     "FormDefinition, FormFieldDefinition, ControlDefinition, MenuItem — metadata-renderer input model."),
    ("AC-001", "Access control", "RBAC: Role / Function / Grants / User / UserRole",
     "org_platform20", "contracts/src/types/access-control.ts", "Done", "typecheck",
     "Server-authority. UserAccount holds NO secret material (auth is server-side)."),
    ("AU-001", "Audit", "Hash-chained AuditLogEntry",
     "org_platform20 audit_log", "contracts/src/types/audit.ts", "Done", "typecheck",
     "Append-only, prev/entry hash; stores snapshot HASHES, never plaintext."),
    ("API-001", "Typed API", "FabricApi (query/command, governance built in)",
     "Design", "contracts/src/types/fabric-api.ts", "Done", "typecheck",
     "Results are permission-resolved ControlContracts; per-entity types catalog-generated."),

    # ---- Rendering chain (catalog -> screen) ----
    ("REN-001", "Renderer", "resolveControl (CatalogField -> ControlContract)",
     "—", "metadata-renderer/src/resolve/resolve-control.ts", "Tested", "unit+integration",
     "Field->Control mapping (11 tests): label/controlType/classification/readOnly + validation regex/required/maxLength + date&numeric format + jurisdiction + fkEntityId reference, all FROM field metadata; never decides permissions."),
    ("REN-002", "Renderer", "buildFormModel + MetadataForm/MetadataField",
     "—", "metadata-renderer/src/...", "Tested", "4 integration tests",
     "Ordered/grouped, permission-aware; routes sensitive fields to SensitivityField."),
    ("REN-003", "Renderer", "Flagship SensitivityField family",
     "—", "ui-web/src/sensitivity/*", "Tested", "5 tests + axe",
     "Tiered reveal (standard/sensitive/restricted); audit on every attempt."),
    ("JUR-001", "Reference data", "Jurisdiction RuleSets (IN/UK/US) — central regional variation",
     "—", "contracts/src/reference/jurisdiction-rules.ts + resolveControl(fieldKind)", "Tested", "3 unit",
     "Postal code (PIN/Postcode/ZIP), phone, national id (PAN/NI/SSN), currency, date per country; label+regex+format from one catalogued ruleset; explicit field pattern overrides; jurisdiction switcher in /admin/library."),
    ("I18N-001", "Control prop", "Localized labels + validation messages",
     "—", "contracts displayNameI18n/descriptionI18n + resolveControl", "Tested", "3 unit",
     "Multi-language: label/message resolved by locale (full tag -> language -> fallback); RTL via LocaleContext.direction; demo switcher en/hi/ta/ur."),
    ("ENC-003", "Security prop", "Field address binding (entity.field.record)",
     "—", "ControlContract.binding + domain fieldKeyPath", "Tested", "2 unit",
     "Required on encrypted/editable fields; per-field KEK keyed by entity+field id; AAD binds ciphertext to its field slot; enables field-level updates."),
    ("REN-004", "Renderer", "DataGrid (paging/sorting/search; swap data source)",
     "—", "ui-core/src/grid/* + ui-web/src/data/DataGrid.tsx", "Tested", "11 unit",
     "Smart grid: search/sort/paging + row selection (single/multi), per-row action buttons, table<->list toggle, device-adaptive (auto-list on mobile). The universal multi-record control. Headless queryGrid + useDataGrid + useGridSelection."),

    # ---- Anvaya domain entities to model (update as catalog is processed) ----
    ("ENT-001", "Domain entity", "Person (golden record / Digital DNA reference)",
     "Anvaya domain", "domain/src/family/versioned-attribute.ts", "Modeled", "5 unit",
     "Cross-circle identity; name changes = versioned attributes (current/historic), not new person."),
    ("ENT-002", "Domain entity", "Family / Circle",
     "Anvaya domain", "contracts/src/types/circle.ts + fixtures/family.fixture.ts", "Modeled", "fixture",
     "Family = Circle{circleType:family}; Membership(role,scope,since)."),
    ("ENT-003", "Domain entity", "Relationship & Role (typed, temporal)",
     "Anvaya domain", "contracts/src/types/relationship.ts + domain/src/family/temporal.ts", "Tested", "9 unit",
     "RelationshipType vocabulary; edges carry validFrom/validTo; symmetric vs directed inverses."),
    ("ENT-004", "Domain entity", "Contact point & Address",
     "Anvaya domain", "DOM-004", "Not started", "", ""),
    ("ENT-005", "Domain entity", "Document & evidence link",
     "Anvaya domain", "DOM-005", "Not started", "", "Documents are evidence."),
    ("ENT-006", "Domain entity", "Fact (Information Registry)",
     "Anvaya domain", "DOM-006", "Not started", "", "The product: structured facts."),
    ("ENT-007", "Domain entity", "Share / SharedItem / Consent",
     "Anvaya domain", "DOM-010", "Not started", "", "Masking/redaction/expiry/revoke."),
    ("ENT-008", "Domain entity", "Financial account / Asset / Organization",
     "Anvaya domain", "DOM-007/008/009", "Not started", "", ""),
    ("ENT-009", "Domain entity", "Life event & timeline",
     "Anvaya domain", "domain/src/family/temporal.ts", "Modeled", "9 unit",
     "Marriage opens a spouse_of edge (validFrom); divorce/death closes it (validTo); resolveSpouseAsOf. Birth/house/job/retirement to follow."),
    ("ENT-010", "Domain entity", "Media & album",
     "Anvaya domain", "DOM-013", "Not started", "", ""),

    # ---- Family domain helpers (@anvaya/domain) — before/after marriage ----
    ("FAM-001", "Domain logic", "Temporal relationship helpers",
     "—", "domain/src/family/temporal.ts", "Tested", "9 unit",
     "isActiveAsOf, openRelationship, closeRelationship, activeRelationships, resolveSpouseAsOf, otherEnd, isSymmetric."),
    ("FAM-002", "Domain logic", "Versioned attribute (name change on marriage)",
     "—", "domain/src/family/versioned-attribute.ts", "Tested", "5 unit",
     "applyChange retires current->historic and sets new current; provenance (marriage cert); never duplicates Person."),
    ("FAM-003", "Catalog vocab", "RelationshipType + MaritalStatus enums",
     "—", "contracts/src/types/relationship.ts", "Tested", "typecheck+unit",
     "spouse_of/partner_of/parent_of/child_of/guardian_of/ward_of/sibling_of/member_of/owns; symmetric + inverse maps."),

    # ---- Secrets / API-key management (@anvaya/domain + contracts) ----
    ("SEC-001", "Security contract", "ApiKey + SecretRef + scopes/status",
     "docs/security-secrets-management.md", "contracts/src/types/secrets.ts", "Modeled", "typecheck",
     "No plaintext field (hashedSecret only); least-privilege scopes; region-bound; SecretRef = handle, not value."),
    ("SEC-002", "Security logic", "API-key crypto + lifecycle primitives",
     "—", "domain/src/secrets/api-key.ts", "Tested", "13 unit",
     "generateApiKey (CSPRNG, shown once), sha256 salted hash, timing-safe verify, scope checks, rotate/revoke state machine."),
    ("ENC-001", "Security contract", "Envelope-encryption types (key hierarchy)",
     "docs/security-secrets-management.md", "contracts/src/types/encryption.ts", "Modeled", "typecheck",
     "KeyRef/KeyScope (platform->tenant->circle->person->record->field), EncryptedPayload, WrappedKey, EnvelopeEnvelope, EnvelopeGrant; region-pinned."),
    ("ENC-002", "Security logic", "AES-256-GCM envelope primitives",
     "—", "domain/src/secrets/envelope.ts", "Tested", "11 unit",
     "generateDataKey, encrypt/decrypt (authenticated, AAD-bound), wrap/unwrap DEK under KEK, seal/open, rewrapForGrantee (sharing grant). KMS storage = M2."),
]

MILESTONES = [
    ("M1 Control Library", "In progress", "Standard reusable, metadata-driven UI control library (current focus)."),
    ("M2 Platform", "Not started", "OneFabric platform + NestJS/Neo4j backend foundation, command pipeline, security/encryption."),
    ("M2 Identity/Family", "Not started", "First domains: Identity, Family/Household, Relationships, Contacts."),
    ("M3 Documents/Facts", "Not started", "Documents, evidence links, Information Registry (facts)."),
    ("M3 Intelligence", "Not started", "AI extraction; Digital Brain L1 Reporting + L2 Insights (magic moment)."),
    ("M3 Sharing", "Not started", "Sharing/disclosure packages, consent, break-glass."),
    ("M3 Search", "Not started", "Universal permission-aware search."),
    ("M3 Audit", "Not started", "Audit domain and coverage."),
    ("M3 Experience", "Not started", "Onboarding magic moment, family graph, fact cards, timeline, search, share builder."),
    ("M4 Financial/Assets", "Not started", "Financial records, assets, organizations."),
    ("M4 Connectors P1", "Not started", "Phase 1 connectors: Drive, Gmail, OneDrive, Outlook."),
    ("M4 Intelligence", "Not started", "Digital Brain L3 Prediction + L4 Recommendation."),
    ("M5 Media/Events", "Not started", "Media/albums, life events/timeline, tasks/reminders."),
    ("Later", "Not started", "Automation/Autonomous brain, Phase 2/3 connectors."),
]

HEADER_FILL = PatternFill("solid", fgColor="1F2A44")
HEADER_FONT = Font(bold=True, color="FFFFFF", size=11)
STATUS_FILLS = {
    "Not started": PatternFill("solid", fgColor="ECECEC"),
    "In progress": PatternFill("solid", fgColor="FFF2CC"),
    "Done": PatternFill("solid", fgColor="D9EAD3"),
    "Blocked": PatternFill("solid", fgColor="F4CCCC"),
}
CATALOG_STATUS_FILLS = {
    "Not started": PatternFill("solid", fgColor="ECECEC"),
    "In progress": PatternFill("solid", fgColor="FFF2CC"),
    "Modeled": PatternFill("solid", fgColor="DDEBF7"),
    "Tested": PatternFill("solid", fgColor="CFE2F3"),
    "Done": PatternFill("solid", fgColor="D9EAD3"),
    "Deferred": PatternFill("solid", fgColor="FCE5CD"),
    "N/A": PatternFill("solid", fgColor="F3F3F3"),
}
THIN = Side(style="thin", color="CCCCCC")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
WRAP = Alignment(vertical="top", wrap_text=True)


def style_header(ws, ncols):
    for c in range(1, ncols + 1):
        cell = ws.cell(row=1, column=c)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(vertical="center", horizontal="left")
        cell.border = BORDER
    ws.freeze_panes = "A2"
    ws.row_dimensions[1].height = 22


def build():
    wb = Workbook()

    # --- Backlog sheet ---
    ws = wb.active
    ws.title = "Backlog"
    cols = ["ID", "Area", "Milestone", "Feature/Task", "Description",
            "Priority", "Status", "Dependencies", "Notes"]
    ws.append(cols)
    for row in BACKLOG:
        ws.append(list(row))
    style_header(ws, len(cols))

    widths = [9, 18, 20, 30, 60, 9, 13, 16, 28]
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w

    for r in range(2, ws.max_row + 1):
        for c in range(1, len(cols) + 1):
            cell = ws.cell(row=r, column=c)
            cell.alignment = WRAP
            cell.border = BORDER
        status = ws.cell(row=r, column=7).value
        if status in STATUS_FILLS:
            ws.cell(row=r, column=7).fill = STATUS_FILLS[status]

    # dropdowns for Status (col G/7) and Priority (col F/6)
    n = ws.max_row
    dv_status = DataValidation(type="list", formula1='"%s"' % ",".join(STATUSES), allow_blank=False)
    dv_prio = DataValidation(type="list", formula1='"%s"' % ",".join(PRIORITIES), allow_blank=False)
    ws.add_data_validation(dv_status)
    ws.add_data_validation(dv_prio)
    dv_status.add(f"G2:G{n}")
    dv_prio.add(f"F2:F{n}")
    ws.auto_filter.ref = f"A1:{get_column_letter(len(cols))}{n}"

    # --- Milestones sheet ---
    ms = wb.create_sheet("Milestones")
    mcols = ["Milestone", "Status", "Summary"]
    ms.append(mcols)
    for row in MILESTONES:
        ms.append(list(row))
    style_header(ms, len(mcols))
    for i, w in enumerate([22, 14, 90], start=1):
        ms.column_dimensions[get_column_letter(i)].width = w
    for r in range(2, ms.max_row + 1):
        for c in range(1, len(mcols) + 1):
            ms.cell(row=r, column=c).alignment = WRAP
            ms.cell(row=r, column=c).border = BORDER
        st = ms.cell(row=r, column=2).value
        if st in STATUS_FILLS:
            ms.cell(row=r, column=2).fill = STATUS_FILLS[st]
    dv_ms = DataValidation(type="list", formula1='"%s"' % ",".join(STATUSES), allow_blank=False)
    ms.add_data_validation(dv_ms)
    dv_ms.add(f"B2:B{ms.max_row}")

    # --- Infrastructure sheet ---
    infra = wb.create_sheet("Infrastructure")

    # Servers sub-table
    server_header = ["Name", "Environment", "Provider", "Location", "IPv4",
                     "OS", "RAM (GB)", "Storage (GB)", "Domains", "Status", "Notes"]
    infra.append(server_header)
    for row in INFRA_SERVERS:
        infra.append(list(row))

    # blank separator + domain sub-header
    infra.append([])
    domain_header = ["Domain", "Type", "Target / IP", "Registrar", "Registered",
                     "Expiry", "Status", "Notes"]
    infra.append(domain_header)
    for row in INFRA_DOMAINS:
        infra.append(list(row))

    # style headers (row 1 = servers header, row after gap = domains header)
    style_header(infra, len(server_header))
    domain_header_row = len(INFRA_SERVERS) + 3  # 1 header + N servers + 1 blank + 1 domain header
    for c in range(1, len(domain_header) + 1):
        cell = infra.cell(row=domain_header_row, column=c)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(vertical="center", horizontal="left")
        cell.border = BORDER

    # borders + wrap on all data rows
    for r in range(2, infra.max_row + 1):
        for c in range(1, max(len(server_header), len(domain_header)) + 1):
            cell = infra.cell(row=r, column=c)
            if cell.value is not None:
                cell.alignment = WRAP
                cell.border = BORDER

    # Status dropdown on server rows (col J = 10) and domain rows (col G = 7)
    infra_statuses = ["Active", "Pending", "Planned", "Decommissioned"]
    dv_infra_s = DataValidation(type="list",
                                formula1='"%s"' % ",".join(infra_statuses),
                                allow_blank=False)
    dv_infra_d = DataValidation(type="list",
                                formula1='"%s"' % ",".join(infra_statuses),
                                allow_blank=False)
    infra.add_data_validation(dv_infra_s)
    infra.add_data_validation(dv_infra_d)
    if INFRA_SERVERS:
        dv_infra_s.add(f"J2:J{1 + len(INFRA_SERVERS)}")
    if INFRA_DOMAINS:
        d_start = domain_header_row + 1
        d_end = domain_header_row + len(INFRA_DOMAINS)
        dv_infra_d.add(f"G{d_start}:G{d_end}")

    # column widths
    infra_widths = [22, 13, 10, 14, 17, 20, 9, 12, 38, 12, 50]
    for i, w in enumerate(infra_widths, start=1):
        infra.column_dimensions[get_column_letter(i)].width = w

    # --- Catalog sheet (OneFabric catalog processing tracker) ---
    cat = wb.create_sheet("Catalog")
    ccols = ["Catalog ID", "Type", "Item", "Origin / Source", "Maps To",
             "Status", "Tests", "Notes"]
    cat.append(ccols)
    for row in CATALOG:
        cat.append(list(row))
    style_header(cat, len(ccols))
    cat_widths = [11, 15, 42, 22, 40, 13, 16, 60]
    for i, w in enumerate(cat_widths, start=1):
        cat.column_dimensions[get_column_letter(i)].width = w
    for r in range(2, cat.max_row + 1):
        for c in range(1, len(ccols) + 1):
            cell = cat.cell(row=r, column=c)
            cell.alignment = WRAP
            cell.border = BORDER
        st = cat.cell(row=r, column=6).value  # Status = col F/6
        if st in CATALOG_STATUS_FILLS:
            cat.cell(row=r, column=6).fill = CATALOG_STATUS_FILLS[st]
    cn = cat.max_row
    dv_cat = DataValidation(type="list",
                            formula1='"%s"' % ",".join(CATALOG_STATUSES),
                            allow_blank=False)
    cat.add_data_validation(dv_cat)
    dv_cat.add(f"F2:F{cn}")
    cat.auto_filter.ref = f"A1:{get_column_letter(len(ccols))}{cn}"

    # --- Legend sheet ---
    lg = wb.create_sheet("Legend")
    lg.append(["Field", "Values / Meaning"])
    legend_rows = [
        ("Status", "Not started | In progress | Done | Blocked"),
        ("Priority", "P0 (must, current) | P1 (high) | P2 (medium) | P3 (later)"),
        ("Area", " | ".join(AREAS)),
        ("Rule", "Programme metadata only (tasks/features). No product business data in this file."),
        ("Update", "Edit Status/Priority via dropdowns in the Backlog/Milestones sheets. Add tasks to the seed in tools/backlog/generate_backlog.py."),
        ("Infrastructure", "Servers table (top) + Domains table (below blank row). Add new servers/domains to INFRA_SERVERS / INFRA_DOMAINS in generate_backlog.py and re-run."),
        ("Catalog", "OneFabric catalog processing tracker. Status lifecycle: " + " | ".join(CATALOG_STATUSES) + ". Source DBs reused for STRUCTURE only (no business data). Update Status as entities are modelled; add rows to CATALOG in generate_backlog.py."),
    ]
    for row in legend_rows:
        lg.append(list(row))
    style_header(lg, 2)
    lg.column_dimensions["A"].width = 14
    lg.column_dimensions["B"].width = 100
    for r in range(2, lg.max_row + 1):
        for c in range(1, 3):
            lg.cell(row=r, column=c).alignment = WRAP
            lg.cell(row=r, column=c).border = BORDER

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    wb.save(OUT)
    print(f"Wrote {os.path.normpath(OUT)} with {len(BACKLOG)} backlog rows, "
          f"{len(MILESTONES)} milestones, {len(CATALOG)} catalog rows.")


if __name__ == "__main__":
    build()
