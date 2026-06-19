# Anvaya — Public App (after login) · Wireframe for sign-off

The experience a family member sees **after registering / signing in**. Goal: simple, modern,
seamless — register captures the minimum, then everything is **enriched at your own pace** from a
left menu. Built screens are marked ✅; planned ones ⬜ (here for sign-off, not yet built).

Region-pinned, metadata-driven, trust-first: sensitive fields are masked with PIN/OTP step-up; every
field shows where it came from (provenance) and a verified badge.

---

## 1. Information architecture (left menu)

```
ANVAYA  ·  your family, organised

YOUR ACCOUNT
  • Overview            ✅  /app
  • My profile          ✅  /app/profile
  • Identity & documents✅  /app/identity
  • Address             ✅  /app/address
  • Family members      ✅  /app/family

FINANCES & ASSETS
  • Bank accounts       ⬜  /app/bank      (Account Aggregator)
  • Assets              ⬜  /app/assets    (property/vehicle/investment)
  • Insurance & policies⬜  /app/insurance

SOURCES & EVIDENCE
  • Connected accounts  ✅  /app/connections  (OneDrive, Gmail, DigiLocker…)
  • Documents           ⬜  /app/documents    (files → facts, evidence)

SHARING & TRUST
  • Shared with…        ⬜  /app/sharing   (grant/revoke, expiry)
  • Activity & audit    ⬜  /app/activity  (tamper-evident log)

SETTINGS
  • Security            ⬜  /app/security  (PIN, OTP, devices)
  • Region & data       ⬜  /app/region    (residency, export, delete)
```

---

## 2. Shell

**Desktop (≥860px):** fixed left sidebar + scrollable content.
```
┌───────────────┬─────────────────────────────────────────────┐
│ A  Anvaya     │  (page content, max ~1000px)                 │
│  your family… │                                              │
│               │                                              │
│ YOUR ACCOUNT  │                                              │
│ ▸ Overview    │                                              │
│   My profile  │                                              │
│   Identity…   │                                              │
│   Address     │                                              │
│   Family      │                                              │
│ FINANCES…     │                                              │
│   Bank  soon  │                                              │
│ …             │                                              │
└───────────────┴─────────────────────────────────────────────┘
```
**Mobile (<860px):** top bar with ☰ (opens drawer) + brand; bottom tab bar for the top 4 sections.
```
┌─────────────────────────────┐
│ ☰   A Anvaya                │
├─────────────────────────────┤
│ (content)                   │
│                             │
├─────────────────────────────┤
│  ⌂      👤      🪪     👪    │  ← bottom nav
│ Home  Profile Identity Family│
└─────────────────────────────┘
```

---

## 3. Overview (dashboard) ✅

```
┌─────────────────────────────────────────────────────────────┐
│  ███ gradient hero ███                                       │
│  Welcome, Asha 👋                                            │
│  Let's build your family record. Everything stays in IN.     │
└─────────────────────────────────────────────────────────────┘
[ Home region: IN ]  [ Family: 3 ]  [ Connected: 2 ]   ← stat cards
[ ▓▓▓▓▓░░░ 60% complete ]                               ← completion bar

Complete your information
┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
│ 👤 Profile│ │ 🪪 Identity│ │ 📍 Address│ │ 👪 Family │  ← tappable tiles
│ name,photo│ │ passport… │ │ home addr │ │ add people│
└──────────┘ └──────────┘ └──────────┘ └──────────┘
┌──────────┐ ┌──────────┐
│ 🔗 Connect│ │ 🏦 Bank   │  (soon)
└──────────┘ └──────────┘

“Here's what we found about your family”   ← Digital-Brain teaser (later)
```

---

## 4. My profile ✅

```
My profile        Language [English (India) ▼]
About you  (card)
  🛡 Display name *           🛡 Legal first name *
  [ Asha            ]         [ Asha            ]
  🛡 Surname *                🛡 Marital name
  [ Mehta           ]         [ Mehta           ]
  🛡 Title  ◉ Ms              🛡 Date of birth [DD][MM][YYYY]
  🛡 Photo  [Choose] [Take photo]
Contact  (card)
  🛡 Email [asha@…]   🟠 Mobile [+91 ••• ••210] [Reveal]
```
> Note for sign-off: split the single "Full name" into **Display / Legal first / Surname / Marital**.
> Each field: tier icon (green/amber/red) + (i) provenance + ✎ edit-one-field + verified badge.

---

## 5. Identity & documents ✅→enrich

```
Identifiers (card)
  🔴 National ID (Aadhaar) [ •••• •••• 1234 ] [PIN]   ← restricted, step-up
  🔴 PAN                   [ Redacted ] [PIN]
Documents (card)
  Passport:  No. [____]  Country [IN ▼]  Expiry [DD/MM/YYYY]  [Upload scan]
  Driving licence …
  ID document  [drag & drop / choose]   (executables & archives blocked)
```

## 6. Address ✅ (jurisdiction-aware lookup)

```
Home address (card)
  UK:  [ Postcode ____ ] [Find address] → pick from list   (Ideal Postcodes)
  IN/US: [ Search address… ]  live suggestions             (Google)
  → selected card:  12 MG Road, Indiranagar, Bengaluru 560038  🔒 addr_… ✓Verified
  [Change] [Show on map]
Previous addresses … (history, temporal)
```

## 7. Family members ✅

```
[ Asha Mehta · self · owner (you) ]
[ Ravi Mehta · spouse · admin            🗑 ]
[ Meera · daughter · member              🗑 ]
Add member:  [Name] [Relationship ▼] [Role ▼] [+ Add]
```

## 8. Connected accounts ✅ (real OAuth consent — for sign-off)

```
[ Connect an account ]
  → pick provider (OneDrive / Google Drive / Gmail / DigiLocker / Bank AA)
  → OAuth CONSENT modal:  "Sign in to OneDrive" → "Anvaya wants access to
     Files.Read.All" → [Allow] [Deny]
  → on Allow: connection created, token stored as vault handle, sync starts.
Connected:
  OneDrive   · near-real-time · ✓ Connected · secret://IN/…/onedrive_token
  Gmail      · batch          · Needs auth
```

## 9. Documents (evidence) ⬜  / 10. Sharing ⬜ / 11. Security ⬜
- **Documents:** files pulled from connected sources, each linked to the facts it proves (provenance).
- **Sharing:** who can see which records, with expiry + revoke (consent), fully audited.
- **Security:** PIN + OTP step-up, trusted devices, region & data (export / delete).

---

## Cross-cutting (apply on every screen)
- **Sensitivity tiers** (green standard / amber sensitive / red restricted) — icon-only + Glossary.
- **Provenance (i)** on every field; **verified** badge + assurance %.
- **Edit model:** read-only by default; ✎ to edit one field, or "Edit" for a section.
- **Region** pinned; **multi-language** (preferred language from registration; switchable).
- **Responsive** throughout; **iOS-grade** controls.

## Recommended design direction — most modern, simple, all-device

My recommendation (the pattern modern consumer apps use — Revolut / Apple Health / Linear):

1. **Mobile-first, single column, card-based.** One idea per card; generous spacing; large touch
   targets (44px+). The same cards reflow to 2–3 columns on desktop. No dense tables on the
   consumer side (tables stay in the admin).
2. **Adaptive navigation, one model:** **bottom tab bar on phone**, **left rail on desktop**, same
   destinations. (Already built.) Max ~5 primary tabs; the rest live under "More".
3. **Progressive disclosure + completion nudge.** Dashboard shows a **completion ring/bar** and a few
   "next best action" tiles — never a wall of fields. Tap a tile → that one section.
4. **Inline, auto-saving edit.** Tap a field to edit in place; save on blur (a subtle "Saved ✓"),
   no big form Save buttons. Read-only by default to prevent accidental change.
5. **One accent, soft depth, system font.** Single blue→indigo gradient accent, white cards, soft
   shadows, 16–20px radii, SF/Inter. Light theme first; dark mode later via tokens.
6. **Guided empty states.** "Add your first family member", "Connect your drive to bring in
   documents" — each with a single primary button.
7. **Trust visible, not noisy.** Tier icon + (i) + verified badge are small and consistent; details
   on tap (Glossary). Sensitive values masked with PIN/OTP step-up.
8. **Fast + resilient.** Skeleton loaders, optimistic updates, works offline-ish (PWA later),
   installable to home screen.

Net: a **calm, guided, card-first** app that looks native on phone and desktop, where the family
fills things in a little at a time rather than facing big forms.

## Open questions for sign-off
1. Menu grouping/labels above OK? Anything to add/remove/reorder?
2. Profile name split: Display / Legal first / Surname / Marital — agreed?
3. Identity docs to capture first: Aadhaar, PAN, Passport, Driving licence — correct set for India?
4. Should the dashboard show a **completion %** and a “what we found” summary?
5. Connect: real OAuth consent screen flow as drawn — agreed?
