// FIXTURES ONLY — never import this in production code.
// This file is banned from production entrypoints via ESLint no-restricted-imports.

import type { ControlContract } from '../src/control-contract';
import { fixtureClassificationPublic, fixtureClassificationPersonal, fixtureClassificationSecret, fixtureClassificationSensitive } from './classification.fixture';
import { fixtureJurisdictionIN, fixtureJurisdictionUS, fixtureJurisdictionUK, fixtureLocaleContextEnIN, fixtureLocaleContextEnUS, fixtureLocaleContextEnGB } from './jurisdiction.fixture';

const noopAudit: ControlContract['onAudit'] = () => undefined;
const noopReveal: ControlContract['onRevealRequest'] = () =>
  Promise.resolve({ status: 'denied', reason: 'fixture — no real reveal' });

/** A minimal public-visibility field fixture (India, en-IN) */
export const fixturePublicFieldIN: ControlContract = {
  fieldName: 'fixture_full_name',
  binding: { entityId: 'e_fixture', fieldId: 'fixture_full_name', recordId: 'r_fixture' },
  label: 'Full Name',
  controlType: 'text',
  value: 'Fixture Person',
  displayValue: 'Fixture Person',
  readOnly: false,
  maskingState: 'none',
  classification: fixtureClassificationPublic,
  verificationState: 'unverified',
  assuranceLevel: 0,
  provenance: {
    setBy: 'fixture_actor',
    setAt: 1700000000000,
    verificationState: 'unverified',
    assuranceLevel: 0,
  },
  permissions: {
    canView: true,
    canEdit: true,
    canShare: false,
    canExport: false,
    requiresStepUp: false,
    requiredRevealMethod: 'none',
  },
  jurisdiction: fixtureJurisdictionIN,
  localeContext: fixtureLocaleContextEnIN,
  validation: [],
  visibilityRules: [],
  dependencies: [],
  formatting: {},
  onAudit: noopAudit,
  onRevealRequest: noopReveal,
};

/** A personal (masked) field fixture (India, en-IN) */
export const fixturePersonalMaskedFieldIN: ControlContract = {
  fieldName: 'fixture_mobile_number',
  binding: { entityId: 'e_fixture', fieldId: 'fixture_mobile_number', recordId: 'r_fixture' },
  label: 'Mobile Number',
  controlType: 'secureText',
  value: null,
  displayValue: '•••• •••• 1234',
  readOnly: false,
  maskingState: 'masked',
  classification: fixtureClassificationPersonal,
  verificationState: 'verified',
  assuranceLevel: 0.8,
  provenance: {
    setBy: 'fixture_actor',
    setAt: 1700000000000,
    verificationState: 'verified',
    assuranceLevel: 0.8,
  },
  permissions: {
    canView: true,
    canEdit: false,
    canShare: false,
    canExport: false,
    requiresStepUp: true,
    requiredRevealMethod: 'tap',
  },
  jurisdiction: fixtureJurisdictionIN,
  localeContext: fixtureLocaleContextEnIN,
  validation: [
    {
      ruleId: 'mobile_in_format',
      message: 'Must be a valid Indian mobile number',
      severity: 'error',
      regex: '^[6-9]\\d{9}$',
    },
  ],
  visibilityRules: [],
  dependencies: [],
  formatting: { partialMask: true, maskChar: '•' },
  onAudit: noopAudit,
  onRevealRequest: noopReveal,
};

/** A secret (redacted) field fixture (US, en-US) */
export const fixtureSecretRedactedFieldUS: ControlContract = {
  fieldName: 'fixture_ssn',
  binding: { entityId: 'e_fixture', fieldId: 'fixture_ssn', recordId: 'r_fixture' },
  label: 'Social Security Number',
  controlType: 'secureText',
  value: null,
  displayValue: '••• •• ••••',
  readOnly: true,
  maskingState: 'redacted',
  classification: fixtureClassificationSecret,
  verificationState: 'verified',
  assuranceLevel: 1.0,
  provenance: {
    setBy: 'fixture_actor',
    setAt: 1700000000000,
    verificationState: 'verified',
    assuranceLevel: 1.0,
  },
  permissions: {
    canView: false,
    canEdit: false,
    canShare: false,
    canExport: false,
    requiresStepUp: true,
    requiredRevealMethod: 'pin',
  },
  jurisdiction: fixtureJurisdictionUS,
  localeContext: fixtureLocaleContextEnUS,
  validation: [],
  visibilityRules: [],
  dependencies: [],
  formatting: { partialMask: true, maskChar: '•' },
  onAudit: noopAudit,
  onRevealRequest: noopReveal,
};

/** A sensitive (restricted) field fixture (UK, en-GB) */
export const fixtureSensitiveFieldUK: ControlContract = {
  fieldName: 'fixture_national_insurance',
  binding: { entityId: 'e_fixture', fieldId: 'fixture_national_insurance', recordId: 'r_fixture' },
  label: 'National Insurance Number',
  controlType: 'secureText',
  value: null,
  displayValue: '•• •• •• ••• •',
  readOnly: true,
  maskingState: 'redacted',
  classification: fixtureClassificationSensitive,
  verificationState: 'unverified',
  assuranceLevel: 0,
  provenance: {
    setBy: 'fixture_actor',
    setAt: 1700000000000,
    verificationState: 'unverified',
    assuranceLevel: 0,
  },
  permissions: {
    canView: false,
    canEdit: false,
    canShare: false,
    canExport: false,
    requiresStepUp: true,
    requiredRevealMethod: 'pin',
  },
  jurisdiction: fixtureJurisdictionUK,
  localeContext: fixtureLocaleContextEnGB,
  validation: [],
  visibilityRules: [],
  dependencies: [],
  formatting: { partialMask: true, maskChar: '•' },
  onAudit: noopAudit,
  onRevealRequest: noopReveal,
};
