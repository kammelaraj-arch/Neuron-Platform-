# Anvaya — Indian Citizen Digital-Space Requirements

What an Indian citizen needs to manage their digital life, and how each maps onto Anvaya /
OneFabric (a connector provider, an identity/verification capability, a control, or a platform
service). These are first-class requirements for the India region cell (`homeRegion: IN`).

| # | Need | In India this means | Anvaya / OneFabric mapping | Status |
|---|------|---------------------|----------------------------|--------|
| 1 | **Identity** | Aadhaar (UIDAI biometric ID) + PAN (tax ID) | Identity verification + `national_id`/PAN fields (jurisdiction-aware `fieldKind`); assurance via the Independent Assurance Provider (PERORG). New `ConnectorKind`: `aadhaar` (verify), reuse PAN field. | PAN field + jurisdiction rules ✅; Aadhaar verify connector ⬜ |
| 2 | **Documents** | DigiLocker (MeitY govt document wallet) | `ConnectorKind: digilocker` (drive-like document source) → ingest issued docs as evidence; provenance = DigiLocker issuer. | ⬜ (provider to add) |
| 3 | **Payments** | UPI (NPCI) + wallets (PhonePe/Paytm/GPay) | `ConnectorKind: upi` / `wallet` (payments source) → transactions as facts. Secrets via SecretRef. | ⬜ |
| 4 | **Finance tracking** | Bank accounts + **Account Aggregator** (RBI/Sahamati consented data sharing) | `ConnectorKind: account_aggregator` (+ `bank_api`) → consented statements/balances; AA consent maps to our Share/consent + expiry model. | ⬜ |
| 5 | **Government access** | UMANG (unified govt services) + state portals | `ConnectorKind: umang` (govt services source) → entitlements, certificates, schemes. | ⬜ |
| 6 | **Secure communication** | OTP (SMS/email) for auth & step-up | Platform capability: OTP as a `RevealMethod`/step-up alongside PIN (already have PIN step-up); OTP verification service. | PIN step-up ✅; OTP ⬜ |
| 7 | **Address lookup** | PIN-code → locality/state autofill | Address control + India PIN jurisdiction rule (`postal_code`); add a PIN-code lookup data source. | Address control + PIN label/regex ✅; live PIN lookup ⬜ |

## How this lands on the platform
- **Connectors (FabricAdmin → Providers):** add `digilocker`, `upi`/`wallet`, `account_aggregator`,
  `umang`, `aadhaar` to `ConnectorKind` (`packages/contracts/src/types/connector.ts`) with their
  auth method (most are OAuth2 / consent-flow; AA uses the Sahamati consent handshake). Each becomes
  a `ConnectorProvider` the operator registers once; families connect their own via the self-service
  "My Connections" flow. Credentials always by `SecretRef` in the IN region vault.
- **Identity & assurance:** Aadhaar/PAN verification feeds `verificationState` + `assuranceLevel`
  on field provenance (the PERORG trust party in the Jagath vision).
- **Consent & residency:** AA consent + DigiLocker access use the existing Share/consent/expiry +
  audit machinery; all IN data + keys stay in the IN region cell.
- **Capabilities:** OTP step-up extends the reveal/step-up model (PIN today); PIN-code lookup
  extends the address control.

## Notes
- All of the above are **region-scoped to India**; UK/US get their equivalents (e.g. UK: GOV.UK
  One Login, Open Banking; US: Login.gov, Plaid) via the same provider model — no core rework.
- Backend integrations (real OAuth/consent handshakes, AA flows) land in **M2**; the contracts,
  provider catalogue, and self-service connect UI model them now.
