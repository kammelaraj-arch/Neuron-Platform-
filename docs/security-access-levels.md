# Anvaya — Security & Information Access Levels

Status: **app login shipped; L0–L3 access-level enforcement is designed, not yet built** (backlog
`SEC-010`, `SEC-011`). This document is the agreed design (highest-security, factor-based model).

## 1. App login

- **Now:** email + password (bcrypt-hashed; suspended accounts blocked at login).
- **Go-live:** add **MFA** (authenticator TOTP) at login. The same authenticator enrolment powers the
  L3 step-up below, so users set it up once.

## 2. Information access levels (L0–L3)

A session-wide "unlocked level". Default is **L0**; the user raises it on demand and it **auto-reverts**.

| Level | Name | Colour | Step-up to enter | Example information |
|------|------|--------|------------------|---------------------|
| **L0** | Open | 🟢 green | none (just signed in) | day-to-day: messages, email, low-risk info |
| **L1** | Personal | 🟡 amber-light | **PIN** | name parts, contact, address |
| **L2** | Sensitive | 🟠 amber | **PIN + OTP** (authenticator) | date of birth, finance, insurance |
| **L3** | Restricted | 🔴 red | **PIN + OTP + password re-auth** | national IDs (Aadhaar/PAN/SSN/passport), health, wills |

**Why factors, not PIN length:** escalation is by *added authentication factors* (something you know →
+ something you have → + a fresh credential), not by making the PIN longer. A longer PIN adds no real
strength against a rate-limited attacker; a second factor does. (This is the expert recommendation the
user approved over the original "4/6/8-digit PIN" sketch.)

### Auto-revert (inactivity)
While elevated (L1+), an inactivity timer (default **5 min**, configurable **3–10 min** in user
settings) drops the session back to **L0**, and the UI returns to the standard view. Switching the tab
to hidden also drops to L0 (walk-away protection). **Critical:** the timeout is enforced as a
**server-side step-up grant expiry**, not just a client screen change — so expired = no access to L2/L3
data, server-side.

## 3. Classifying the Information Library + fields

Every Information Library **category/type** and every **field** carries a required level (derived from
its security classification + country). The library tree and record screens then gate by the active
level:

- Items **at/below** the current level: open normally.
- Items **above** the current level: shown **locked** (🔒 + level badge) — *visible for discoverability,
  not hidden* — and clicking prompts the step-up for that level.
- Country filtering still applies (see `FAPP-003`): the tree shows the selected profile's country's types.

### Field sensitivity tiers (already shipped)
Per-field `securityLevel` drives a shield on every field: **personal → green**, **confidential → amber**
(e.g. date of birth), **secret/sensitive → red** (national IDs). In **edit** mode the real input is
always shown (you can't type into a masked field); masking/reveal applies in **view** mode and to
fields the server marks non-editable. Maps to L0–L3: public/personal→L0–L1, confidential→L2,
secret/sensitive→L3.

## 4. Server is the authority

- The unlocked level is a **short-lived session grant** minted only after the server verifies the
  required factors (PIN / OTP / password). The client cannot grant itself a level.
- L2/L3 **data endpoints require the grant**; without it they return masked/empty, regardless of UI.
- The grant expires on inactivity (§2) — re-auth required to re-enter.
- Every step-up (success/failure) and every reveal is **audited** (hash-chained audit log; never logs
  the secret values).

## 5. Step-up factors — storage

- **PIN:** bcrypt-hashed, rate-limited (lock-out after repeated failures). *Currently fabric-scoped;
  `SEC-011` moves it to per-user.*
- **OTP:** per-user **TOTP** (authenticator app). One-time enrolment; codes never traverse an
  interceptable channel (no SMS/email OTP). Already implemented for admin; reused for users.
- **Password re-auth (L3):** re-verify the account password for the most sensitive actions.

## 6. Admin / platform security (shipped)

- **Separate admin login** (`/admin-login`); platform-admin gate is server-enforced
  (`PLATFORM_ADMIN_EMAILS` ∪ `sree@sree.com`, with a first-registered-user fallback).
- **Accounts management:** list every login; **hold/reactivate** (held accounts blocked at login);
  **full delete** (purge across all cells); **reset password** (bcrypt); **factory reset** (gated,
  testing — keeps config/catalog/audit).
- **Configuration management:** API keys (Google, Ideal Postcodes, OCR, etc.) stored per fabric as
  envelope-encrypted settings — **never** in code or the repo.

## 7. Encryption & residency (shipped foundation)

- **Per-region data cells** (IN/UK/US): each person's data is stored in their **own country**, under
  that country's law (DPDP 2023 / UK-GDPR / US-CCPA). A cross-country profile keeps a separate
  in-country profile you can switch between.
- **Encryption at rest:** envelope encryption (region KEK → owner key → record DEK); sensitive
  identity columns sealed; blind indexes for de-duplication without exposing plaintext.

## 8. Build order (backlog)

1. **`SEC-011`** — per-user PIN + TOTP setup in user Settings (foundation).
2. **`SEC-010` Phase 1** — classify library + fields by level; real LEVEL selector (context); lock
   items above level; inactivity auto-revert; step-up modal (factor-based).
3. **`SEC-010` Phase 2** — server step-up grants + endpoint enforcement of L2/L3.
4. **Go-live** — MFA at login.
