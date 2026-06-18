// DEMONSTRATION METADATA — control gallery only. NOT real records / business data.
//
// This file defines OneFabric FIELD METADATA (CatalogField + ValidationPattern) and
// runs it through the real `resolveControl` pipeline. The point: the controls' PROPERTIES
// — control type, sensitivity, validation regex, max length, date format — are all set
// FROM the catalog field metadata (exactly as Fabric would), not hand-authored. Per-record
// VALUES are supplied here as a stand-in for the FabricApi (no backend yet).

import type {
  CatalogField,
  ValidationPattern,
  ControlContract,
  PermissionDecision,
  Provenance,
  Jurisdiction,
  LocaleContext,
  RevealOutcome,
} from '@anvaya/contracts';
import type { GridDataSource } from '@anvaya/ui-core';
import { resolveControl } from '@anvaya/metadata-renderer';

const T = 1_600_000_000_000;
const rec = (id: string) => ({ id, isActive: true, status: 'active' as const, createdAt: T, updatedAt: T });

// --- Shared validation-pattern registry (Fabric `sys_regex`) — regex lives HERE ---
export const VALIDATION_PATTERNS: ValidationPattern[] = [
  { ...rec('vp_email'), pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$', title: 'Email', description: 'Enter a valid email address' },
  { ...rec('vp_phone_in'), pattern: '^\\+91[0-9]{10}$', title: 'India mobile', description: 'Enter a valid +91 mobile number', jurisdictionCode: 'IN' },
  { ...rec('vp_pan_in'), pattern: '^[A-Z]{5}[0-9]{4}[A-Z]$', title: 'India PAN', description: 'PAN must be AAAAA9999A', jurisdictionCode: 'IN' },
];

const cls = (securityLevel: ControlContract['classification']['securityLevel']) =>
  ({ securityLevel, scope: 'family' as const, category: 'primary' as const, retention: 'lifetime' as const, temporal: 'current' as const });

// --- Fabric CatalogFields for the `person` entity (the field metadata) ---
export const PERSON_FIELDS: CatalogField[] = [
  { ...rec('f_full_name'), entityId: 'e_person', name: 'full_name', displayName: 'Full name', dataType: 'string', controlType: 'text', nullable: false, dataLength: 120, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), isRequired: true, isReadOnly: false, criticality: 'medium', search: { quickSearchable: true, advancedSearchable: true, quickView: true } },
  { ...rec('f_email'), entityId: 'e_person', name: 'email', displayName: 'Email', dataType: 'string', controlType: 'text', nullable: true, dataLength: 200, isPrimaryKey: false, isForeignKey: false, validationPatternId: 'vp_email', classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: true, advancedSearchable: true, quickView: false } },
  { ...rec('f_mobile'), entityId: 'e_person', name: 'mobile', displayName: 'Mobile number', dataType: 'string', controlType: 'text', nullable: true, isPrimaryKey: false, isForeignKey: false, validationPatternId: 'vp_phone_in', classification: cls('confidential'), jurisdiction: 'IN', isRequired: false, isReadOnly: false, criticality: 'high', search: { quickSearchable: false, advancedSearchable: true, quickView: false } },
  { ...rec('f_dob'), entityId: 'e_person', name: 'date_of_birth', displayName: 'Date of birth', dataType: 'date', controlType: 'date', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('confidential'), jurisdiction: 'IN', isRequired: false, isReadOnly: false, criticality: 'medium', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  { ...rec('f_pan'), entityId: 'e_person', name: 'pan', displayName: 'PAN (India)', dataType: 'string', controlType: 'secureText', nullable: true, isPrimaryKey: false, isForeignKey: false, validationPatternId: 'vp_pan_in', classification: cls('secret'), jurisdiction: 'IN', isRequired: false, isReadOnly: true, criticality: 'critical', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  { ...rec('f_medical'), entityId: 'e_person', name: 'medical_note', displayName: 'Medical note', dataType: 'text', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('secret'), isRequired: false, isReadOnly: false, criticality: 'high', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
];

// Per-record server data (stand-in for FabricApi): permission + value + masking.
const jurisdiction: Jurisdiction = { code: 'IN', privacyRegime: 'DPDP_2023', defaultRetention: 'lifetime' };
const locale: LocaleContext = { locale: 'en-IN', direction: 'ltr' };
const perm = (over: Partial<PermissionDecision> = {}): PermissionDecision => ({ canView: true, canEdit: true, canShare: false, canExport: false, requiresStepUp: false, requiredRevealMethod: 'none', ...over });
const prov = (over: Partial<Provenance> = {}): Provenance => ({ setBy: 'system_import', setAt: T, verificationState: 'unverified', assuranceLevel: 0, ...over });
const reveal = (value: string) => (): Promise<RevealOutcome> => new Promise((r) => setTimeout(() => r({ status: 'revealed', decryptedValue: value, expiresAt: Date.now() + 60_000 }), 600));

interface PerRecord {
  permissions: PermissionDecision;
  value: unknown;
  displayValue: string;
  maskingState?: ControlContract['maskingState'];
  provenance: Provenance;
  revealValue?: string;
}

const RECORD: Record<string, PerRecord> = {
  full_name: { permissions: perm(), value: 'Asha Mehta', displayValue: 'Asha Mehta', provenance: prov({ sourceDocumentId: 'doc_passport', verificationState: 'verified', assuranceLevel: 0.98 }) },
  email: { permissions: perm(), value: 'asha@example.in', displayValue: 'asha@example.in', provenance: prov() },
  mobile: { permissions: perm({ requiredRevealMethod: 'tap' }), value: null, displayValue: '+91 ••••• ••210', maskingState: 'masked', provenance: prov(), revealValue: '+91 98765 43210' },
  date_of_birth: { permissions: perm({ requiredRevealMethod: 'tap' }), value: null, displayValue: '••/••/1990', maskingState: 'masked', provenance: prov(), revealValue: '14/03/1990' },
  pan: { permissions: perm({ requiresStepUp: true, requiredRevealMethod: 'pin', canEdit: false }), value: null, displayValue: 'Redacted', maskingState: 'masked', provenance: prov({ sourceDocumentId: 'doc_pan_card', verificationState: 'verified', assuranceLevel: 0.9 }), revealValue: 'ABCPM1234K' },
  medical_note: { permissions: perm({ canView: false, canEdit: false }), value: null, displayValue: 'Redacted', provenance: prov() },
};

export interface DemoField {
  contract: ControlContract;
  binding: { source: string; entity: string; field: string };
}

const SOURCE_BY_FIELD: Record<string, string> = { email: 'Gmail connector' };

/** Resolve each Fabric field into a ControlContract — properties come from metadata. */
export const DEMO_FIELDS: DemoField[] = PERSON_FIELDS.map((field) => {
  const r = RECORD[field.name]!;
  const contract = resolveControl(
    field,
    {
      permissions: r.permissions,
      value: r.value,
      displayValue: r.displayValue,
      ...(r.maskingState ? { maskingState: r.maskingState } : {}),
      provenance: r.provenance,
      jurisdiction,
      localeContext: locale,
      onAudit: () => {},
      onRevealRequest: reveal(r.revealValue ?? r.displayValue),
    },
    { validationPatterns: VALIDATION_PATTERNS },
  );
  return { contract, binding: { source: SOURCE_BY_FIELD[field.name] ?? 'Anvaya (internal)', entity: 'person', field: field.name } };
});

// Permission badge demos
export const demoPermissionFull = perm();
export const demoPermissionViewOnly = perm({ canEdit: false });
export const demoPermissionStepUp = perm({ canEdit: false, requiresStepUp: true, requiredRevealMethod: 'pin' });

// --- DataGrid demo sources (clearly-labelled demonstration data) ---------------
export interface DemoPerson { name: string; relationship: string; region: string; verified: string }
export interface DemoDocument { title: string; type: string; owner: string; year: number }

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
