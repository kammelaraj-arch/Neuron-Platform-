// One source of truth for Anvaya's legal/consent surface, jurisdiction-aware. Reused wherever
// consent is captured (signup, account provisioning, sharing) so the wording + the country's
// privacy regime stay consistent and compliant — not duplicated per screen.

import type { RegionCode } from '@anvaya/contracts';

/** The privacy regime that governs a person's data by home region. */
export const PRIVACY_REGIME: Record<RegionCode, { short: string; full: string }> = {
  IN: { short: 'DPDP 2023', full: 'India’s Digital Personal Data Protection Act, 2023 (DPDP)' },
  UK: { short: 'UK GDPR', full: 'the UK GDPR and the Data Protection Act 2018' },
  US: { short: 'US privacy laws', full: 'applicable US state privacy laws (including the CCPA)' },
};
export const regimeFor = (region: RegionCode) => PRIVACY_REGIME[region] ?? PRIVACY_REGIME.UK;
export const countryName: Record<RegionCode, string> = { IN: 'India', UK: 'the United Kingdom', US: 'the United States' };

export const LEGAL_LINKS = { terms: '/tc', privacy: '/privacypolicy' } as const;

/** The required consents an ACCOUNT HOLDER gives at signup (each must be ticked). */
export interface LegalConsentState { terms: boolean; data: boolean; age: boolean }
export const EMPTY_CONSENT: LegalConsentState = { terms: false, data: false, age: false };
export const legalConsentComplete = (s: LegalConsentState): boolean => s.terms && s.data && s.age;
