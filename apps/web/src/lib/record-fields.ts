// Per-type, per-jurisdiction capture fields for the Information Library. A UK passport,
// an India passport and a US passport carry different official fields; likewise driving
// licences. The capture form reads the user's region and renders the correct, complete
// field set — modelled on the actual document. Extend by adding a type (and a per-region
// override where the document differs).

import type { RegionCode } from '@anvaya/contracts';

export interface RecordField {
  key: string;
  label: string;
  type?: 'text' | 'date' | 'textarea' | 'select';
  options?: string[];
  /** Spans both columns in the form grid (long values). */
  wide?: boolean;
}

const SEX = ['M', 'F', 'X'];

// --- Passport ---------------------------------------------------------------
const PASSPORT_UK: RecordField[] = [
  { key: 'type', label: 'Type' }, // P
  { key: 'countryCode', label: 'Country code' }, // GBR
  { key: 'passportNo', label: 'Passport No.' },
  { key: 'surname', label: 'Surname' },
  { key: 'givenNames', label: 'Given names', wide: true },
  { key: 'nationality', label: 'Nationality' }, // British Citizen
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'sex', label: 'Sex', type: 'select', options: SEX },
  { key: 'placeOfBirth', label: 'Place of birth' },
  { key: 'dateOfIssue', label: 'Date of issue', type: 'date' },
  { key: 'dateOfExpiry', label: 'Date of expiry', type: 'date' },
  { key: 'issuingAuthority', label: 'Authority' }, // IPS
  { key: 'mrz', label: 'Machine-readable zone (MRZ)', type: 'textarea', wide: true },
];

const PASSPORT_IN: RecordField[] = [
  { key: 'passportNo', label: 'Passport No.' },
  { key: 'surname', label: 'Surname' },
  { key: 'givenNames', label: 'Given name(s)', wide: true },
  { key: 'nationality', label: 'Nationality' },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'sex', label: 'Sex', type: 'select', options: SEX },
  { key: 'placeOfBirth', label: 'Place of birth' },
  { key: 'placeOfIssue', label: 'Place of issue' },
  { key: 'dateOfIssue', label: 'Date of issue', type: 'date' },
  { key: 'dateOfExpiry', label: 'Date of expiry', type: 'date' },
  { key: 'fileNumber', label: 'File number' },
  { key: 'fathersName', label: "Father's / legal guardian's name", wide: true },
  { key: 'mothersName', label: "Mother's name", wide: true },
  { key: 'spouseName', label: "Spouse's name", wide: true },
  { key: 'address', label: 'Address', type: 'textarea', wide: true },
];

const PASSPORT_US: RecordField[] = [
  { key: 'passportNo', label: 'Passport No.' },
  { key: 'surname', label: 'Surname' },
  { key: 'givenNames', label: 'Given names', wide: true },
  { key: 'nationality', label: 'Nationality' },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'sex', label: 'Sex', type: 'select', options: SEX },
  { key: 'placeOfBirth', label: 'Place of birth' },
  { key: 'dateOfIssue', label: 'Date of issue', type: 'date' },
  { key: 'dateOfExpiry', label: 'Date of expiry', type: 'date' },
  { key: 'issuingAuthority', label: 'Authority' },
];

// --- Driving licence --------------------------------------------------------
const DL_UK: RecordField[] = [
  { key: 'surname', label: '1. Surname' },
  { key: 'firstNames', label: '2. First names', wide: true },
  { key: 'title', label: 'Title' },
  { key: 'dateOfBirth', label: '3. Date of birth', type: 'date' },
  { key: 'placeOfBirth', label: '3. Place of birth' },
  { key: 'dateOfIssue', label: '4a. Date of issue', type: 'date' },
  { key: 'dateOfExpiry', label: '4b. Date of expiry', type: 'date' },
  { key: 'issuingAuthority', label: '4c. Issued by' }, // DVLA
  { key: 'licenceNo', label: '5. Licence number' },
  { key: 'address', label: '8. Address', type: 'textarea', wide: true },
  { key: 'entitlements', label: '9. Categories (e.g. AM/A/B1/B/BE)', wide: true },
  { key: 'categoryDates', label: 'Category valid-from / valid-to / codes', type: 'textarea', wide: true },
];

const DL_IN: RecordField[] = [
  { key: 'licenceNo', label: 'Licence number' },
  { key: 'name', label: 'Name', wide: true },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'dateOfIssue', label: 'Date of issue', type: 'date' },
  { key: 'validTill', label: 'Valid till', type: 'date' },
  { key: 'issuingAuthority', label: 'Issuing authority (RTO)' },
  { key: 'vehicleClasses', label: 'Vehicle class(es)', wide: true },
  { key: 'bloodGroup', label: 'Blood group' },
  { key: 'address', label: 'Address', type: 'textarea', wide: true },
];

const DL_US: RecordField[] = [
  { key: 'licenceNo', label: 'Licence/ID number' },
  { key: 'name', label: 'Name', wide: true },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'issueState', label: 'Issuing state' },
  { key: 'dateOfIssue', label: 'Issue date', type: 'date' },
  { key: 'dateOfExpiry', label: 'Expiry date', type: 'date' },
  { key: 'class', label: 'Class' },
  { key: 'endorsements', label: 'Endorsements / restrictions', wide: true },
  { key: 'address', label: 'Address', type: 'textarea', wide: true },
];

// --- National ID ------------------------------------------------------------
const NATIONAL_ID: Record<RegionCode, RecordField[]> = {
  IN: [
    { key: 'aadhaar', label: 'Aadhaar number' },
    { key: 'pan', label: 'PAN' },
    { key: 'nameOnId', label: 'Name as on ID', wide: true },
    { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  ],
  UK: [
    { key: 'niNumber', label: 'National Insurance number' },
    { key: 'nameOnId', label: 'Name as on record', wide: true },
  ],
  US: [
    { key: 'ssn', label: 'Social Security Number' },
    { key: 'nameOnId', label: 'Name as on card', wide: true },
  ],
};

const BY_TYPE_REGION: Record<string, Partial<Record<RegionCode, RecordField[]>>> = {
  passport: { UK: PASSPORT_UK, IN: PASSPORT_IN, US: PASSPORT_US },
  driving_licence: { UK: DL_UK, IN: DL_IN, US: DL_US },
  national_id: NATIONAL_ID,
};

// Sensible non-jurisdictional defaults for the other library types.
const BY_TYPE: Record<string, RecordField[]> = {
  mortgage: [{ key: 'lender', label: 'Lender' }, { key: 'accountNo', label: 'Account number' }, { key: 'balance', label: 'Balance', type: 'text' }, { key: 'rate', label: 'Interest rate %' }, { key: 'term', label: 'Term' }, { key: 'renewal', label: 'Renewal / review date', type: 'date' }, { key: 'address', label: 'Property address', type: 'textarea', wide: true }],
  tenancy: [{ key: 'landlord', label: 'Landlord / agent' }, { key: 'start', label: 'Start date', type: 'date' }, { key: 'end', label: 'End date', type: 'date' }, { key: 'rent', label: 'Rent' }, { key: 'deposit', label: 'Deposit' }, { key: 'address', label: 'Property address', type: 'textarea', wide: true }],
  electricity: [{ key: 'provider', label: 'Provider' }, { key: 'accountNo', label: 'Account number' }, { key: 'mpan', label: 'MPAN / meter' }, { key: 'tariff', label: 'Tariff' }],
  gas: [{ key: 'provider', label: 'Provider' }, { key: 'accountNo', label: 'Account number' }, { key: 'mprn', label: 'MPRN / meter' }, { key: 'tariff', label: 'Tariff' }],
  water: [{ key: 'provider', label: 'Provider' }, { key: 'accountNo', label: 'Account number' }],
  broadband: [{ key: 'provider', label: 'Provider' }, { key: 'accountNo', label: 'Account number' }, { key: 'speed', label: 'Package / speed' }, { key: 'renewal', label: 'Renewal date', type: 'date' }],
  bank_accounts: [{ key: 'bank', label: 'Bank' }, { key: 'accountName', label: 'Account name' }, { key: 'sortCode', label: 'Sort code / IFSC' }, { key: 'accountNo', label: 'Account number (last 4)' }],
  home_insurance: [{ key: 'insurer', label: 'Insurer' }, { key: 'policyNo', label: 'Policy number' }, { key: 'cover', label: 'Cover / sum insured' }, { key: 'renewal', label: 'Renewal date', type: 'date' }, { key: 'address', label: 'Insured address', type: 'textarea', wide: true }],
  life_insurance: [{ key: 'insurer', label: 'Insurer' }, { key: 'policyNo', label: 'Policy number' }, { key: 'sumAssured', label: 'Sum assured' }, { key: 'beneficiary', label: 'Beneficiary' }, { key: 'renewal', label: 'Premium / renewal date', type: 'date' }],
  health_insurance: [{ key: 'insurer', label: 'Insurer' }, { key: 'policyNo', label: 'Policy number' }, { key: 'cover', label: 'Cover' }, { key: 'renewal', label: 'Renewal date', type: 'date' }],
  motor_insurance: [{ key: 'insurer', label: 'Insurer' }, { key: 'policyNo', label: 'Policy number' }, { key: 'vehicle', label: 'Vehicle reg' }, { key: 'renewal', label: 'Renewal date', type: 'date' }],
  will: [{ key: 'location', label: 'Where it is kept' }, { key: 'executor', label: 'Executor' }, { key: 'solicitor', label: 'Solicitor' }, { key: 'dated', label: 'Date executed', type: 'date' }],
  registration: [{ key: 'reg', label: 'Registration number' }, { key: 'make', label: 'Make & model' }, { key: 'vin', label: 'VIN / chassis' }, { key: 'firstRegistered', label: 'First registered', type: 'date' }],
};

const DEFAULT_FIELDS: RecordField[] = [
  { key: 'reference', label: 'Reference / number' },
  { key: 'provider', label: 'Provider / issuer' },
  { key: 'expiry', label: 'Date / expiry', type: 'date' },
];

/** The capture fields for a library type in the user's jurisdiction. */
export function recordFields(type: string, region: RegionCode): RecordField[] {
  const byRegion = BY_TYPE_REGION[type];
  if (byRegion) return byRegion[region] ?? byRegion.UK ?? byRegion.IN ?? DEFAULT_FIELDS;
  return BY_TYPE[type] ?? DEFAULT_FIELDS;
}
