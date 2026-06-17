import type { Retention } from './classification';

export const JurisdictionCode = {
  IN: 'IN',
  US: 'US',
  UK: 'UK',
} as const;
export type JurisdictionCode = (typeof JurisdictionCode)[keyof typeof JurisdictionCode];

export interface Jurisdiction {
  code: JurisdictionCode;
  privacyRegime: string; // e.g. 'DPDP_2023', 'CCPA', 'UK_GDPR'
  defaultRetention: Retention;
}

// BCP 47 locale tag (e.g. 'en-IN', 'hi-IN', 'ta-IN', 'ur-IN')
export type Locale = string;

export interface LocaleContext {
  locale: Locale;
  direction: 'ltr' | 'rtl';
  script?: string; // e.g. 'Deva', 'Beng', 'Arab'
}
