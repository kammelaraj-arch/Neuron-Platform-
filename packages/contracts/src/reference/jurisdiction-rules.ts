// Jurisdiction RuleSets — the CENTRAL, catalogued source of regional variation.
//
// Country-specific formats/validation (postal code, phone, national ID, currency,
// date) are managed in ONE place per jurisdiction, not hard-coded in any control. A
// field declares a semantic `FieldKind` (e.g. postal_code); the renderer resolves the
// correct rule for the active jurisdiction here. Change a rule once → every control of
// that kind in that country updates. In production this registry is served by the
// OneFabric catalog (the `Jurisdiction / RuleSet` catalogue); this module is the
// in-repo source of truth until the backend serves it.
//
// This is regulatory FORMAT reference data (not business data): national postcode and
// ID formats are public regulatory facts.

import type { JurisdictionCode } from '../types/jurisdiction';

// Semantic field types whose format/validation vary by jurisdiction.
export const FieldKind = {
  generic: 'generic',
  postal_code: 'postal_code',
  phone: 'phone',
  national_id: 'national_id',
  currency: 'currency',
  date: 'date',
  email: 'email',
} as const;
export type FieldKind = (typeof FieldKind)[keyof typeof FieldKind];

/** One jurisdiction's rule for a field kind — the country-correct label + format. */
export interface JurisdictionFieldRule {
  kind: FieldKind;
  /** Country term, e.g. 'PIN code' (IN), 'Postcode' (UK), 'ZIP code' (US). */
  label: string;
  /** Validation regex for this kind in this jurisdiction. */
  regex: string;
  /** Example / placeholder value (format hint), e.g. '560001', 'SW1A 1AA'. */
  example: string;
  /** Pre-localizable failure message. */
  message: string;
}

/** A jurisdiction's full rule set: formats + the per-kind field rules. */
export interface JurisdictionRuleSet {
  code: JurisdictionCode;
  label: string; // India / United Kingdom / United States
  currencyCode: string; // ISO 4217 — INR / GBP / USD
  dateFormat: string; // DD/MM/YYYY / MM/DD/YYYY
  rules: Partial<Record<FieldKind, JurisdictionFieldRule>>;
  /**
   * Address control: allow the "not found → enter manually" fallback. The address
   * control is always search-and-select; this only governs whether a manual-entry
   * escape is offered. Centrally managed per jurisdiction — true for India (where
   * lookup coverage is partial), false for UK/US where postal lookup is authoritative.
   */
  addressManualEntry: boolean;
  /**
   * Age of legal majority (years). Below this age a person is a MINOR, so a
   * parent/guardian holds full delegated access to their records by default; at/above
   * it, access steps down to explicit, revocable consent. Configurable per jurisdiction
   * (18 in IN/UK/US today) — never hard-coded in the access engine. In production this
   * is served by the OneFabric Jurisdiction/RuleSet catalogue.
   */
  ageOfMajority: number;
}

const r = (kind: FieldKind, label: string, regex: string, example: string, message: string): JurisdictionFieldRule => ({ kind, label, regex, example, message });

export const JURISDICTION_RULESETS: Record<JurisdictionCode, JurisdictionRuleSet> = {
  IN: {
    code: 'IN',
    label: 'India',
    currencyCode: 'INR',
    dateFormat: 'DD/MM/YYYY',
    addressManualEntry: true,
    ageOfMajority: 18,
    rules: {
      postal_code: r('postal_code', 'PIN code', '^[1-9][0-9]{5}$', '560001', 'Enter a 6-digit PIN code'),
      phone: r('phone', 'Mobile number', '^\\+91[0-9]{10}$', '+91 98765 43210', 'Enter a valid +91 mobile number'),
      national_id: r('national_id', 'PAN', '^[A-Z]{5}[0-9]{4}[A-Z]$', 'ABCPM1234K', 'PAN must be AAAAA9999A'),
    },
  },
  UK: {
    code: 'UK',
    label: 'United Kingdom',
    currencyCode: 'GBP',
    dateFormat: 'DD/MM/YYYY',
    addressManualEntry: false,
    ageOfMajority: 18,
    rules: {
      postal_code: r('postal_code', 'Postcode', '^[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2}$', 'SW1A 1AA', 'Enter a valid UK postcode'),
      phone: r('phone', 'Mobile number', '^\\+44[0-9]{10}$', '+44 7700 900123', 'Enter a valid +44 mobile number'),
      national_id: r('national_id', 'National Insurance no.', '^[A-Z]{2}[0-9]{6}[A-Z]$', 'QQ123456C', 'Enter a valid NI number'),
    },
  },
  US: {
    code: 'US',
    label: 'United States',
    currencyCode: 'USD',
    dateFormat: 'MM/DD/YYYY',
    addressManualEntry: false,
    ageOfMajority: 18,
    rules: {
      postal_code: r('postal_code', 'ZIP code', '^[0-9]{5}(-[0-9]{4})?$', '94105', 'Enter a valid ZIP code'),
      phone: r('phone', 'Phone number', '^\\+1[0-9]{10}$', '+1 415 555 0100', 'Enter a valid US phone number'),
      national_id: r('national_id', 'SSN', '^[0-9]{3}-[0-9]{2}-[0-9]{4}$', '123-45-6789', 'SSN must be 999-99-9999'),
    },
  },
};

/** Resolve the rule for a field kind in a jurisdiction (the central lookup). */
export function jurisdictionRule(code: JurisdictionCode, kind: FieldKind): JurisdictionFieldRule | undefined {
  return JURISDICTION_RULESETS[code]?.rules[kind];
}

export function jurisdictionRuleSet(code: JurisdictionCode): JurisdictionRuleSet {
  return JURISDICTION_RULESETS[code];
}

/**
 * Whether the address control offers a manual-entry fallback. Product rule: addresses are
 * ALWAYS search-and-select only (no free typing) in every jurisdiction — enforced centrally
 * here, so it holds everywhere the AddressControl renders. (The per-jurisdiction ruleset flag
 * is retained for reference but the rule overrides it.)
 */
export function addressManualEntryAllowed(_code: JurisdictionCode): boolean {
  return false;
}

/** Configurable age of legal majority for a jurisdiction (default 18 if unknown). */
export function ageOfMajority(code: JurisdictionCode): number {
  return JURISDICTION_RULESETS[code]?.ageOfMajority ?? 18;
}
