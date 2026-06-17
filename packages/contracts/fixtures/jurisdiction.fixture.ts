// FIXTURES ONLY — never import this in production code.
// This file is banned from production entrypoints via ESLint no-restricted-imports.

import type { Jurisdiction, LocaleContext } from '../src/types/jurisdiction';

export const fixtureJurisdictionIN: Jurisdiction = {
  code: 'IN',
  privacyRegime: 'DPDP_2023',
  defaultRetention: 'long',
};

export const fixtureJurisdictionUS: Jurisdiction = {
  code: 'US',
  privacyRegime: 'CCPA',
  defaultRetention: 'medium',
};

export const fixtureJurisdictionUK: Jurisdiction = {
  code: 'UK',
  privacyRegime: 'UK_GDPR',
  defaultRetention: 'long',
};

export const fixtureLocaleContextEnIN: LocaleContext = {
  locale: 'en-IN',
  direction: 'ltr',
  script: 'Latn',
};

export const fixtureLocaleContextHiIN: LocaleContext = {
  locale: 'hi-IN',
  direction: 'ltr',
  script: 'Deva',
};

export const fixtureLocaleContextUrIN: LocaleContext = {
  locale: 'ur-IN',
  direction: 'rtl',
  script: 'Arab',
};

export const fixtureLocaleContextEnUS: LocaleContext = {
  locale: 'en-US',
  direction: 'ltr',
  script: 'Latn',
};

export const fixtureLocaleContextEnGB: LocaleContext = {
  locale: 'en-GB',
  direction: 'ltr',
  script: 'Latn',
};
