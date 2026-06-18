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
  RevealOutcome,
} from '@anvaya/contracts';
import type { GridDataSource } from '@anvaya/ui-core';
import { resolveControl } from '@anvaya/metadata-renderer';

const T = 1_600_000_000_000;
const rec = (id: string) => ({ id, isActive: true, status: 'active' as const, createdAt: T, updatedAt: T });

// --- Shared validation-pattern registry (Fabric `sys_regex`) — regex lives HERE ---
export const VALIDATION_PATTERNS: ValidationPattern[] = [
  { ...rec('vp_email'), pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$', title: 'Email', description: 'Enter a valid email address', descriptionI18n: { hi: 'मान्य ईमेल पता दर्ज करें', ta: 'சரியான மின்னஞ்சலை உள்ளிடவும்', ur: 'درست ای میل درج کریں' } },
  { ...rec('vp_phone_in'), pattern: '^\\+91[0-9]{10}$', title: 'India mobile', description: 'Enter a valid +91 mobile number', jurisdictionCode: 'IN', descriptionI18n: { hi: 'मान्य +91 मोबाइल नंबर दर्ज करें', ta: 'சரியான +91 எண்ணை உள்ளிடவும்', ur: 'درست +91 نمبر درج کریں' } },
  { ...rec('vp_pan_in'), pattern: '^[A-Z]{5}[0-9]{4}[A-Z]$', title: 'India PAN', description: 'PAN must be AAAAA9999A', jurisdictionCode: 'IN', descriptionI18n: { hi: 'पैन AAAAA9999A होना चाहिए', ta: 'பான் AAAAA9999A ஆக இருக்க வேண்டும்', ur: 'پین AAAAA9999A ہونا چاہیے' } },
];

const cls = (securityLevel: ControlContract['classification']['securityLevel']) =>
  ({ securityLevel, scope: 'family' as const, category: 'primary' as const, retention: 'lifetime' as const, temporal: 'current' as const });

// --- Fabric CatalogFields for the `person` entity (the field metadata) ---
// displayNameI18n carries localized labels (multi-language; en/hi/ta/ur shown).
export const PERSON_FIELDS: CatalogField[] = [
  { ...rec('f_full_name'), entityId: 'e_person', name: 'full_name', displayName: 'Full name', displayNameI18n: { hi: 'पूरा नाम', bn: 'পুরো নাম', te: 'పూర్తి పేరు', mr: 'पूर्ण नाव', ta: 'முழுப் பெயர்', gu: 'પૂરું નામ', kn: 'ಪೂರ್ಣ ಹೆಸರು', ml: 'മുഴുവൻ പേര്', pa: 'ਪੂਰਾ ਨਾਮ', cy: 'Enw llawn' }, dataType: 'string', controlType: 'text', nullable: false, dataLength: 120, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), isRequired: true, isReadOnly: false, criticality: 'medium', search: { quickSearchable: true, advancedSearchable: true, quickView: true } },
  { ...rec('f_email'), entityId: 'e_person', name: 'email', displayName: 'Email', displayNameI18n: { hi: 'ईमेल', bn: 'ইমেইল', te: 'ఇమెయిల్', mr: 'ईमेल', ta: 'மின்னஞ்சல்', gu: 'ઇમેઇલ', kn: 'ಇಮೇಲ್', ml: 'ഇമെയിൽ', pa: 'ਈਮੇਲ', cy: 'E-bost' }, dataType: 'string', controlType: 'text', nullable: true, dataLength: 200, isPrimaryKey: false, isForeignKey: false, validationPatternId: 'vp_email', classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: true, advancedSearchable: true, quickView: false } },
  { ...rec('f_mobile'), entityId: 'e_person', name: 'mobile', displayName: 'Mobile number', displayNameI18n: { hi: 'मोबाइल नंबर', bn: 'মোবাইল নম্বর', te: 'మొబైల్ నంబర్', mr: 'मोबाइल नंबर', ta: 'கைபேசி எண்', gu: 'મોબાઇલ નંબર', kn: 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ', ml: 'മൊബൈൽ നമ്പർ', pa: 'ਮੋਬਾਈਲ ਨੰਬਰ', cy: 'Rhif ffôn symudol' }, dataType: 'string', controlType: 'text', nullable: true, isPrimaryKey: false, isForeignKey: false, validationPatternId: 'vp_phone_in', classification: cls('confidential'), jurisdiction: 'IN', isRequired: false, isReadOnly: false, criticality: 'high', search: { quickSearchable: false, advancedSearchable: true, quickView: false } },
  { ...rec('f_dob'), entityId: 'e_person', name: 'date_of_birth', displayName: 'Date of birth', displayNameI18n: { hi: 'जन्म तिथि', bn: 'জন্ম তারিখ', te: 'పుట్టిన తేదీ', mr: 'जन्म तारीख', ta: 'பிறந்த தேதி', gu: 'જન્મ તારીખ', kn: 'ಹುಟ್ಟಿದ ದಿನಾಂಕ', ml: 'ജനനത്തീയതി', pa: 'ਜਨਮ ਮਿਤੀ', cy: 'Dyddiad geni' }, dataType: 'date', controlType: 'date', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), jurisdiction: 'IN', isRequired: false, isReadOnly: false, criticality: 'medium', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  { ...rec('f_pan'), entityId: 'e_person', name: 'pan', displayName: 'PAN (India)', displayNameI18n: { hi: 'पैन (भारत)', ta: 'பான் (இந்தியா)', ur: 'پین (انڈیا)' }, dataType: 'string', controlType: 'secureText', nullable: true, isPrimaryKey: false, isForeignKey: false, validationPatternId: 'vp_pan_in', classification: cls('secret'), jurisdiction: 'IN', isRequired: false, isReadOnly: true, criticality: 'critical', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  { ...rec('f_medical'), entityId: 'e_person', name: 'medical_note', displayName: 'Medical note', displayNameI18n: { hi: 'चिकित्सा टिप्पणी', ta: 'மருத்துவக் குறிப்பு', ur: 'طبی نوٹ' }, dataType: 'text', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('secret'), isRequired: false, isReadOnly: false, criticality: 'high', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  // Regional-variation fields: NO fixed jurisdiction → they follow the active one, and
  // their label/regex/format come from the central Jurisdiction RuleSet by fieldKind.
  { ...rec('f_postal'), entityId: 'e_person', name: 'postal_code', displayName: 'Postal code', fieldKind: 'postal_code', dataType: 'string', controlType: 'text', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), isRequired: true, isReadOnly: false, criticality: 'low', search: { quickSearchable: true, advancedSearchable: true, quickView: false } },
  { ...rec('f_natid'), entityId: 'e_person', name: 'national_id', displayName: 'National ID', fieldKind: 'national_id', dataType: 'string', controlType: 'secureText', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('secret'), isRequired: false, isReadOnly: true, criticality: 'critical', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  // Rich input controls (dropdown / checkbox / radio) — options are server/lookup supplied.
  { ...rec('f_rel'), entityId: 'e_person', name: 'relationship', displayName: 'Relationship', dataType: 'string', controlType: 'dropdown', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: false, advancedSearchable: true, quickView: true } },
  { ...rec('f_title'), entityId: 'e_person', name: 'title', displayName: 'Title', dataType: 'string', controlType: 'radioGroup', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  { ...rec('f_consent'), entityId: 'e_person', name: 'data_consent', displayName: 'Data-sharing consent', dataType: 'boolean', controlType: 'checkbox', nullable: false, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'medium', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  { ...rec('f_photo'), entityId: 'e_person', name: 'photo', displayName: 'Photo', displayNameI18n: { hi: 'फ़ोटो', bn: 'ছবি', te: 'ఫోటో', mr: 'फोटो', ta: 'புகைப்படம்', gu: 'ફોટો', kn: 'ಫೋಟೋ', ml: 'ഫോട്ടോ', pa: 'ਫੋਟੋ', cy: 'Llun' }, dataType: 'binary', controlType: 'imageUpload', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  { ...rec('f_doc'), entityId: 'e_person', name: 'id_document', displayName: 'ID document', dataType: 'binary', controlType: 'fileUpload', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'high', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  { ...rec('f_address'), entityId: 'e_person', name: 'address', displayName: 'Address', displayNameI18n: { hi: 'पता', bn: 'ঠিকানা', te: 'చిరునామా', mr: 'पत्ता', ta: 'முகவரி', gu: 'સરનામું', kn: 'ವಿಳಾಸ', ml: 'വിലാസം', pa: 'ਪਤਾ', cy: 'Cyfeiriad' }, dataType: 'json', controlType: 'address', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'medium', search: { quickSearchable: false, advancedSearchable: true, quickView: false } },
  // FK reference — typeahead lookup into another entity (person). Stores the selected FK id.
  { ...rec('f_linked'), entityId: 'e_person', name: 'linked_person', displayName: 'Linked person (table style)', displayNameI18n: { hi: 'संबंधित व्यक्ति', ta: 'இணைக்கப்பட்ட நபர்', ur: 'منسلک شخص' }, dataType: 'reference', controlType: 'typeahead', nullable: true, isPrimaryKey: false, isForeignKey: true, fkEntityId: 'e_person', classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'medium', search: { quickSearchable: true, advancedSearchable: true, quickView: false } },
  { ...rec('f_emergency'), entityId: 'e_person', name: 'emergency_contact', displayName: 'Emergency contact (list style)', dataType: 'reference', controlType: 'typeahead', nullable: true, isPrimaryKey: false, isForeignKey: true, fkEntityId: 'e_person', classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'medium', search: { quickSearchable: true, advancedSearchable: true, quickView: false } },
  // Multi-line plain text + rich text (standard tier → render via the registry, not masked).
  { ...rec('f_notes'), entityId: 'e_person', name: 'notes', displayName: 'Notes', displayNameI18n: { hi: 'टिप्पणियाँ', ta: 'குறிப்புகள்', te: 'గమనికలు', kn: 'ಟಿಪ್ಪಣಿಗಳು', ml: 'കുറിപ്പുകൾ', gu: 'નોંધો', pa: 'ਨੋਟਸ', mr: 'नोंदी', bn: 'নোট' }, dataType: 'text', controlType: 'multilineText', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
  { ...rec('f_bio'), entityId: 'e_person', name: 'bio', displayName: 'About / bio', displayNameI18n: { hi: 'परिचय', ta: 'சுயவிவரம்', te: 'వివరణ', mr: 'परिचय', bn: 'পরিচিতি' }, dataType: 'text', controlType: 'richText', nullable: true, isPrimaryKey: false, isForeignKey: false, classification: cls('personal'), isRequired: false, isReadOnly: false, criticality: 'low', search: { quickSearchable: false, advancedSearchable: false, quickView: false } },
];

// Per-record server data (stand-in for FabricApi): permission + value + masking.
const PRIVACY_REGIME: Record<string, string> = { IN: 'DPDP_2023', UK: 'UK_GDPR', US: 'CCPA' };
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
  options?: { value: string; label: string }[];
  lookup?: ControlContract['lookup'];
}

const RECORD: Record<string, PerRecord> = {
  full_name: { permissions: perm(), value: 'Asha Mehta', displayValue: 'Asha Mehta', provenance: prov({ sourceDocumentId: 'doc_passport', verificationState: 'verified', assuranceLevel: 0.98 }) },
  email: { permissions: perm(), value: 'asha@example.in', displayValue: 'asha@example.in', provenance: prov() },
  mobile: { permissions: perm({ requiredRevealMethod: 'tap' }), value: null, displayValue: '+91 ••••• ••210', maskingState: 'masked', provenance: prov(), revealValue: '+91 98765 43210' },
  date_of_birth: { permissions: perm(), value: '1990-03-14', displayValue: '14/03/1990', provenance: prov() },
  pan: { permissions: perm({ requiresStepUp: true, requiredRevealMethod: 'pin', canEdit: false }), value: null, displayValue: 'Redacted', maskingState: 'masked', provenance: prov({ sourceDocumentId: 'doc_pan_card', verificationState: 'verified', assuranceLevel: 0.9 }), revealValue: 'ABCPM1234K' },
  medical_note: { permissions: perm({ canView: false, canEdit: false }), value: null, displayValue: 'Redacted', provenance: prov() },
  postal_code: { permissions: perm(), value: '560001', displayValue: '560001', provenance: prov() },
  national_id: { permissions: perm({ requiresStepUp: true, requiredRevealMethod: 'pin', canEdit: false }), value: null, displayValue: 'Redacted', maskingState: 'masked', provenance: prov({ sourceDocumentId: 'doc_id', verificationState: 'verified', assuranceLevel: 0.9 }), revealValue: 'ABCPM1234K' },
  relationship: { permissions: perm(), value: 'spouse', displayValue: 'Spouse', provenance: prov(), options: [
    // Immediate family
    { value: 'self', label: 'Self' }, { value: 'spouse', label: 'Spouse' }, { value: 'partner', label: 'Partner' },
    { value: 'mother', label: 'Mother' }, { value: 'father', label: 'Father' },
    { value: 'son', label: 'Son' }, { value: 'daughter', label: 'Daughter' },
    { value: 'brother', label: 'Brother' }, { value: 'sister', label: 'Sister' },
    // Extended family
    { value: 'grandfather', label: 'Grandfather' }, { value: 'grandmother', label: 'Grandmother' },
    { value: 'grandson', label: 'Grandson' }, { value: 'granddaughter', label: 'Granddaughter' },
    { value: 'uncle', label: 'Uncle' }, { value: 'aunt', label: 'Aunt' },
    { value: 'nephew', label: 'Nephew' }, { value: 'niece', label: 'Niece' }, { value: 'cousin', label: 'Cousin' },
    // In-laws
    { value: 'father_in_law', label: 'Father-in-law' }, { value: 'mother_in_law', label: 'Mother-in-law' },
    { value: 'son_in_law', label: 'Son-in-law' }, { value: 'daughter_in_law', label: 'Daughter-in-law' },
    { value: 'brother_in_law', label: 'Brother-in-law' }, { value: 'sister_in_law', label: 'Sister-in-law' },
    // Step / guardianship / other
    { value: 'step_parent', label: 'Step-parent' }, { value: 'step_child', label: 'Step-child' },
    { value: 'half_sibling', label: 'Half-sibling' }, { value: 'guardian', label: 'Guardian' },
    { value: 'ward', label: 'Ward' }, { value: 'other', label: 'Other' },
  ] },
  title: { permissions: perm(), value: 'ms', displayValue: 'Ms', provenance: prov(), options: [
    { value: 'mr', label: 'Mr' }, { value: 'ms', label: 'Ms' }, { value: 'mrs', label: 'Mrs' }, { value: 'dr', label: 'Dr' },
  ] },
  data_consent: { permissions: perm(), value: true, displayValue: 'Consent given', provenance: prov() },
  photo: { permissions: perm(), value: null, displayValue: '', provenance: prov() },
  id_document: { permissions: perm(), value: null, displayValue: '', provenance: prov() },
  address: { permissions: perm(), value: null, displayValue: '', provenance: prov() },
  notes: { permissions: perm(), value: 'Allergic to penicillin.\nPrefers email contact.', displayValue: 'Allergic to penicillin.\nPrefers email contact.', provenance: prov() },
  bio: { permissions: perm(), value: '<p>Born in Bengaluru. <strong>Teacher</strong> by profession; enjoys <em>classical music</em>.</p>', displayValue: '<p>Born in Bengaluru. <strong>Teacher</strong> by profession; enjoys <em>classical music</em>.</p>', provenance: prov() },
  linked_person: { permissions: perm(), value: '', displayValue: '', provenance: prov(), lookup: {
    displayStyle: 'table', allowCreate: true, columns: ['First name', 'Last name'], rows: [
      { id: 'per_raj_kammela', cells: ['Raj', 'Kammela'] },
      { id: 'per_sree_rama', cells: ['Sree', 'Rama'] },
      { id: 'per_asha_mehta', cells: ['Asha', 'Mehta'] },
      { id: 'per_ravi_mehta', cells: ['Ravi', 'Mehta'] },
      { id: 'per_meera_mehta', cells: ['Meera', 'Mehta'] },
      { id: 'per_sunil_rao', cells: ['Sunil', 'Rao'] },
    ],
  } },
  emergency_contact: { permissions: perm(), value: '', displayValue: '', provenance: prov(), lookup: {
    displayStyle: 'list', allowCreate: true, rows: [
      { id: 'per_raj_kammela', cells: ['Raj Kammela', 'Spouse · +91 98xxx'] },
      { id: 'per_sree_rama', cells: ['Sree Rama', 'Sibling · +91 97xxx'] },
      { id: 'per_sunil_rao', cells: ['Sunil Rao', 'Parent · +91 96xxx'] },
      { id: 'per_tom_carter', cells: ['Tom Carter', 'Guardian · +44 7xxx'] },
    ],
  } },
};

export interface DemoField {
  contract: ControlContract;
  binding: { source: string; entity: string; field: string };
}

const SOURCE_BY_FIELD: Record<string, string> = { email: 'Gmail connector' };

/**
 * Resolve each Fabric field into a ControlContract for a given locale — every property
 * (label, validation message, format, sensitivity) comes from the field metadata, now
 * localized. Passing a different locale re-resolves the labels/messages (multi-language).
 */
export function buildDemoFields(
  locale: string,
  direction: 'ltr' | 'rtl',
  jurisdictionCode: 'IN' | 'UK' | 'US' = 'IN',
): DemoField[] {
  const jurisdiction: Jurisdiction = {
    code: jurisdictionCode,
    privacyRegime: PRIVACY_REGIME[jurisdictionCode] ?? 'DPDP_2023',
    defaultRetention: 'lifetime',
  };
  return PERSON_FIELDS.map((field) => {
    const r = RECORD[field.name]!;
    const contract = resolveControl(
      field,
      {
        permissions: r.permissions,
        value: r.value,
        displayValue: r.displayValue,
        recordId: 'rec_asha',
        ...(r.options ? { options: r.options } : {}),
        ...(r.lookup ? { lookup: r.lookup } : {}),
        ...(r.maskingState ? { maskingState: r.maskingState } : {}),
        provenance: r.provenance,
        jurisdiction,
        localeContext: { locale, direction },
        onAudit: () => {},
        onRevealRequest: reveal(r.revealValue ?? r.displayValue),
      },
      { validationPatterns: VALIDATION_PATTERNS },
    );
    return { contract, binding: { source: SOURCE_BY_FIELD[field.name] ?? 'Anvaya (internal)', entity: 'person', field: field.name } };
  });
}

// Permission badge demos
export const demoPermissionFull = perm();
export const demoPermissionViewOnly = perm({ canEdit: false });
export const demoPermissionStepUp = perm({ canEdit: false, requiresStepUp: true, requiredRevealMethod: 'pin' });

// --- DataGrid demo sources (clearly-labelled demonstration data) ---------------
// `status` drives a coloured status pill; `records`/`value` drive a value heatmap cell.
export interface DemoPerson { name: string; relationship: string; region: string; status: string; assurance: number; records: number }
export interface DemoDocument { title: string; type: string; owner: string; status: string; year: number }

export const demoPeopleSource: GridDataSource<DemoPerson> = {
  columns: [
    { key: 'name', header: 'Name' },
    { key: 'relationship', header: 'Relationship' },
    { key: 'region', header: 'Region' },
    { key: 'status', header: 'Status' },
    { key: 'assurance', header: 'Assurance' },
    { key: 'records', header: 'Records', align: 'right' },
  ],
  rows: [
    { name: 'Asha Mehta', relationship: 'self', region: 'IN', status: 'verified', assurance: 98, records: 142 },
    { name: 'Ravi Mehta', relationship: 'spouse', region: 'IN', status: 'verified', assurance: 91, records: 98 },
    { name: 'Meera Mehta', relationship: 'child', region: 'IN', status: 'pending', assurance: 55, records: 24 },
    { name: 'Sunil Rao', relationship: 'parent', region: 'IN', status: 'verified', assurance: 88, records: 61 },
    { name: 'Leela Rao', relationship: 'parent', region: 'UK', status: 'unverified', assurance: 22, records: 12 },
    { name: 'Tom Carter', relationship: 'guardian', region: 'UK', status: 'verified', assurance: 79, records: 77 },
    { name: 'Nina Patel', relationship: 'sibling', region: 'US', status: 'pending', assurance: 48, records: 33 },
    { name: 'Dev Patel', relationship: 'sibling', region: 'US', status: 'verified', assurance: 84, records: 54 },
    { name: 'Priya Shah', relationship: 'child', region: 'IN', status: 'unverified', assurance: 15, records: 9 },
    { name: 'Arjun Shah', relationship: 'child', region: 'IN', status: 'verified', assurance: 93, records: 120 },
    { name: 'Kiran Bose', relationship: 'cousin', region: 'IN', status: 'pending', assurance: 51, records: 41 },
    { name: 'Maya Bose', relationship: 'cousin', region: 'UK', status: 'verified', assurance: 86, records: 88 },
  ],
};

export const demoDocumentsSource: GridDataSource<DemoDocument> = {
  columns: [
    { key: 'title', header: 'Document' },
    { key: 'type', header: 'Type' },
    { key: 'owner', header: 'Owner' },
    { key: 'status', header: 'Status' },
    { key: 'year', header: 'Year', align: 'right' },
  ],
  rows: [
    { title: 'Passport', type: 'identity', owner: 'Asha Mehta', status: 'verified', year: 2021 },
    { title: 'PAN card', type: 'identity', owner: 'Asha Mehta', status: 'verified', year: 2019 },
    { title: 'Marriage certificate', type: 'legal', owner: 'Asha & Ravi', status: 'verified', year: 2016 },
    { title: 'House deed', type: 'property', owner: 'Ravi Mehta', status: 'pending', year: 2018 },
    { title: 'Birth certificate', type: 'identity', owner: 'Meera Mehta', status: 'verified', year: 2020 },
    { title: 'Life insurance', type: 'financial', owner: 'Ravi Mehta', status: 'pending', year: 2022 },
    { title: 'Will', type: 'legal', owner: 'Sunil Rao', status: 'unverified', year: 2023 },
    { title: 'Bank statement', type: 'financial', owner: 'Asha Mehta', status: 'verified', year: 2024 },
    { title: 'School records', type: 'education', owner: 'Meera Mehta', status: 'pending', year: 2024 },
    { title: 'Vehicle registration', type: 'property', owner: 'Ravi Mehta', status: 'verified', year: 2017 },
    { title: 'Tax return', type: 'financial', owner: 'Asha Mehta', status: 'unverified', year: 2023 },
  ],
};
