// DEMONSTRATION DATA — control gallery only. NOT real records and NOT business data.
// Full ControlContract instances (clearly-labelled showcase data, like a Storybook
// story) used solely to render the armed, metadata-driven controls on the admin
// Control Library page. Never imported by any product/data path.
//
// Each demo field pairs a ControlContract (the armed control's full metadata:
// sensitivity, validation/regex, formatting, provenance, permissions) with its
// catalog binding (which data source / entity.field it maps to) for the inspector.

import type {
  ControlContract,
  ControlType,
  PermissionDecision,
  RevealMethod,
  RevealOutcome,
} from '@anvaya/contracts';
import type { GridDataSource } from '@anvaya/ui-core';

const T = 1_600_000_000_000;

const noopAudit = () => {};

/** Behaviour stub: simulates the server reveal round-trip (returns the demo value). */
function makeReveal(value: string): (req: unknown) => Promise<RevealOutcome> {
  return () =>
    new Promise((resolve) =>
      setTimeout(() => resolve({ status: 'revealed', decryptedValue: value, expiresAt: Date.now() + 60_000 }), 600),
    );
}

const perm = (over: Partial<PermissionDecision> = {}): PermissionDecision => ({
  canView: true,
  canEdit: true,
  canShare: false,
  canExport: false,
  requiresStepUp: false,
  requiredRevealMethod: 'none' as RevealMethod,
  ...over,
});

export interface DemoField {
  contract: ControlContract;
  /** Catalog binding shown in the inspector — where this control maps to. */
  binding: { source: string; entity: string; field: string };
  /** The underlying value, for the reveal stub (demo only). */
}

interface MakeArgs {
  fieldName: string;
  label: string;
  controlType: ControlType;
  displayValue: string;
  securityLevel: ControlContract['classification']['securityLevel'];
  masking: ControlContract['maskingState'];
  permissions?: Partial<PermissionDecision>;
  validation?: ControlContract['validation'];
  formatting?: ControlContract['formatting'];
  verification?: ControlContract['verificationState'];
  assurance?: number;
  sourceDocumentId?: string;
  jurisdiction?: { code: 'IN' | 'UK' | 'US'; privacyRegime: string };
  revealValue?: string;
  binding: { source: string; entity: string; field: string };
}

function make(a: MakeArgs): DemoField {
  const contract: ControlContract = {
    fieldName: a.fieldName,
    label: a.label,
    controlType: a.controlType,
    value: a.masking === 'none' ? a.displayValue : null,
    displayValue: a.displayValue,
    readOnly: false,
    maskingState: a.masking,
    classification: {
      securityLevel: a.securityLevel,
      scope: 'family',
      category: 'primary',
      retention: 'lifetime',
      temporal: 'current',
    },
    verificationState: a.verification ?? 'unverified',
    assuranceLevel: a.assurance ?? 0,
    provenance: {
      ...(a.sourceDocumentId ? { sourceDocumentId: a.sourceDocumentId } : {}),
      setBy: 'system_import',
      setAt: T,
      verificationState: a.verification ?? 'unverified',
      assuranceLevel: a.assurance ?? 0,
    },
    permissions: perm(a.permissions),
    jurisdiction: {
      code: a.jurisdiction?.code ?? 'IN',
      privacyRegime: a.jurisdiction?.privacyRegime ?? 'DPDP_2023',
      defaultRetention: 'lifetime',
    },
    localeContext: { locale: 'en-IN', direction: 'ltr' },
    validation: a.validation ?? [],
    visibilityRules: [],
    dependencies: [],
    formatting: a.formatting ?? {},
    onAudit: noopAudit,
    onRevealRequest: makeReveal(a.revealValue ?? a.displayValue),
  };
  return { contract, binding: a.binding };
}

// --- The showcase fields (one per behaviour) ---
export const DEMO_FIELDS: DemoField[] = [
  make({
    fieldName: 'full_name',
    label: 'Full name',
    controlType: 'text',
    displayValue: 'Asha Mehta',
    securityLevel: 'personal',
    masking: 'none',
    verification: 'verified',
    assurance: 0.98,
    sourceDocumentId: 'doc_passport',
    validation: [{ ruleId: 'req', message: 'Name is required', severity: 'error', required: true, maxLength: 120 }],
    binding: { source: 'Anvaya (internal)', entity: 'person', field: 'full_name' },
  }),
  make({
    fieldName: 'email',
    label: 'Email',
    controlType: 'text',
    displayValue: 'asha@example.in',
    securityLevel: 'personal',
    masking: 'none',
    validation: [
      {
        ruleId: 'email',
        message: 'Enter a valid email address',
        severity: 'error',
        regex: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$',
      },
    ],
    binding: { source: 'Gmail connector', entity: 'person', field: 'email' },
  }),
  make({
    fieldName: 'mobile',
    label: 'Mobile number',
    controlType: 'text',
    displayValue: '+91 ••••• ••210',
    revealValue: '+91 98765 43210',
    securityLevel: 'confidential',
    masking: 'masked',
    permissions: { requiredRevealMethod: 'tap' },
    formatting: { partialMask: true, maskChar: '•' },
    validation: [
      { ruleId: 'phone_in', message: 'Enter a valid Indian mobile', severity: 'error', regex: '^\\+91[0-9]{10}$', jurisdictionCode: 'IN' },
    ],
    binding: { source: 'Anvaya (internal)', entity: 'person', field: 'mobile' },
  }),
  make({
    fieldName: 'dob',
    label: 'Date of birth',
    controlType: 'date',
    displayValue: '••/••/1990',
    revealValue: '14/03/1990',
    securityLevel: 'confidential',
    masking: 'masked',
    permissions: { requiredRevealMethod: 'tap' },
    formatting: { dateFormat: 'DD/MM/YYYY' },
    binding: { source: 'Anvaya (internal)', entity: 'person', field: 'date_of_birth' },
  }),
  make({
    fieldName: 'pan',
    label: 'PAN (India)',
    controlType: 'secureText',
    displayValue: 'Redacted',
    revealValue: 'ABCPM1234K',
    securityLevel: 'secret',
    masking: 'masked',
    permissions: { requiresStepUp: true, requiredRevealMethod: 'pin', canEdit: false },
    verification: 'verified',
    assurance: 0.9,
    sourceDocumentId: 'doc_pan_card',
    jurisdiction: { code: 'IN', privacyRegime: 'DPDP_2023' },
    validation: [
      { ruleId: 'pan_in', message: 'PAN must be AAAAA9999A', severity: 'error', regex: '^[A-Z]{5}[0-9]{4}[A-Z]$', jurisdictionCode: 'IN' },
    ],
    binding: { source: 'Anvaya (internal)', entity: 'person', field: 'pan' },
  }),
  make({
    fieldName: 'medical_note',
    label: 'Medical note (no permission)',
    controlType: 'text',
    displayValue: 'Redacted',
    securityLevel: 'secret',
    masking: 'redacted',
    permissions: { canView: false, canEdit: false },
    binding: { source: 'Anvaya (internal)', entity: 'person', field: 'medical_note' },
  }),
];

// Permission badge demos
export const demoPermissionFull = perm();
export const demoPermissionViewOnly = perm({ canEdit: false });
export const demoPermissionStepUp = perm({ canEdit: false, requiresStepUp: true, requiredRevealMethod: 'pin' });

// --- DataGrid demo sources (clearly-labelled demonstration data) ---------------
// Two sources with different shapes — switching between them on the page proves the
// grid's "just change the data source" behaviour (same paging/sort/search).

export interface DemoPerson {
  name: string;
  relationship: string;
  region: string;
  verified: string;
}
export interface DemoDocument {
  title: string;
  type: string;
  owner: string;
  year: number;
}

export const demoPeopleSource: GridDataSource<DemoPerson> = {
  columns: [
    { key: 'name', header: 'Name' },
    { key: 'relationship', header: 'Relationship' },
    { key: 'region', header: 'Region' },
    { key: 'verified', header: 'Verified', align: 'center' },
  ],
  rows: [
    { name: 'Asha Mehta', relationship: 'self', region: 'IN', verified: 'yes' },
    { name: 'Ravi Mehta', relationship: 'spouse', region: 'IN', verified: 'yes' },
    { name: 'Meera Mehta', relationship: 'child', region: 'IN', verified: 'no' },
    { name: 'Sunil Rao', relationship: 'parent', region: 'IN', verified: 'yes' },
    { name: 'Leela Rao', relationship: 'parent', region: 'UK', verified: 'no' },
    { name: 'Tom Carter', relationship: 'guardian', region: 'UK', verified: 'yes' },
    { name: 'Nina Patel', relationship: 'sibling', region: 'US', verified: 'no' },
    { name: 'Dev Patel', relationship: 'sibling', region: 'US', verified: 'yes' },
    { name: 'Priya Shah', relationship: 'child', region: 'IN', verified: 'no' },
    { name: 'Arjun Shah', relationship: 'child', region: 'IN', verified: 'yes' },
    { name: 'Kiran Bose', relationship: 'cousin', region: 'IN', verified: 'no' },
    { name: 'Maya Bose', relationship: 'cousin', region: 'UK', verified: 'yes' },
  ],
};

export const demoDocumentsSource: GridDataSource<DemoDocument> = {
  columns: [
    { key: 'title', header: 'Document' },
    { key: 'type', header: 'Type' },
    { key: 'owner', header: 'Owner' },
    { key: 'year', header: 'Year', align: 'right' },
  ],
  rows: [
    { title: 'Passport', type: 'identity', owner: 'Asha Mehta', year: 2021 },
    { title: 'PAN card', type: 'identity', owner: 'Asha Mehta', year: 2019 },
    { title: 'Marriage certificate', type: 'legal', owner: 'Asha & Ravi', year: 2016 },
    { title: 'House deed', type: 'property', owner: 'Ravi Mehta', year: 2018 },
    { title: 'Birth certificate', type: 'identity', owner: 'Meera Mehta', year: 2020 },
    { title: 'Life insurance', type: 'financial', owner: 'Ravi Mehta', year: 2022 },
    { title: 'Will', type: 'legal', owner: 'Sunil Rao', year: 2023 },
    { title: 'Bank statement', type: 'financial', owner: 'Asha Mehta', year: 2024 },
    { title: 'School records', type: 'education', owner: 'Meera Mehta', year: 2024 },
    { title: 'Vehicle registration', type: 'property', owner: 'Ravi Mehta', year: 2017 },
    { title: 'Tax return', type: 'financial', owner: 'Asha Mehta', year: 2023 },
  ],
};
