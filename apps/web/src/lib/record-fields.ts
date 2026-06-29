// Per-type, per-jurisdiction capture fields for the Information Library. A UK passport,
// an India passport and a US passport carry different official fields; likewise driving
// licences. The capture form reads the user's region and renders the correct, complete
// field set — modelled on the actual document. Extend by adding a type (and a per-region
// override where the document differs).

import type { RegionCode, SecurityLevel } from '@anvaya/contracts';

export interface RecordField {
  key: string;
  label: string;
  // The control-library control TYPE assigned to this field (the "attached control id").
  // The renderer uses ONLY this — no inference. phone/email/image map to dedicated
  // control-library controls; text/date/textarea/select to their controls.
  type?: 'text' | 'date' | 'textarea' | 'select' | 'phone' | 'email' | 'image' | 'address' | 'company' | 'password' | 'checkbox';
  options?: string[];
  /** Importance axis — drives grouped display (primary first, then secondary, then additional).
   *  Stored at the field level; defaults to 'primary'. */
  category?: 'primary' | 'secondary' | 'additional';
  /** Sensitivity classification — drives the tier shield (green=personal, amber=confidential,
   *  red=secret/sensitive) and masking in VIEW mode. Defaults to 'personal'. */
  securityLevel?: SecurityLevel;
  /** Whether a value is required. Defaults from category (primary ⇒ required); set explicitly
   *  to override (the fabric admin can force-require or relax any field). */
  required?: boolean;
  /** Optional default value — used to seed the field when empty. */
  defaultValue?: string;
  /** Help/info text shown on hover of the field's info icon. Stored at the field level. */
  info?: string;
  /** Localized help text per locale (translated by preferred language). Falls back to `info`. */
  infoI18n?: Record<string, string>;
  /** Per-field configuration for the assigned control (e.g. date `{ calendar: true }`). */
  controlOptions?: Record<string, unknown>;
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
  { key: 'type', label: 'Type' }, // P
  { key: 'countryCode', label: 'Code' }, // IND
  { key: 'passportNo', label: 'Passport No.' },
  { key: 'surname', label: 'Surname' },
  { key: 'givenNames', label: 'Given name(s)', wide: true },
  { key: 'nationality', label: 'Nationality' }, // INDIAN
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
  { key: 'mrz', label: 'Machine-readable zone (MRZ)', type: 'textarea', wide: true },
];

// Overseas Citizen of India (OCI) — lifelong visa/registration for people of Indian
// origin holding foreign passports. Captured for any region (an Indian-origin UK/US
// resident holds one), so it lives in the non-jurisdictional set below.
const OCI: RecordField[] = [
  { key: 'ociNumber', label: 'OCI registration / card no.' },
  { key: 'surname', label: 'Surname' },
  { key: 'givenNames', label: 'Given name(s)', wide: true },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'sex', label: 'Sex', type: 'select', options: SEX },
  { key: 'placeOfBirth', label: 'Place of birth' },
  { key: 'nationality', label: 'Present nationality' },
  { key: 'occupation', label: 'Occupation' },
  { key: 'dateOfIssue', label: 'Date of issue', type: 'date' },
  { key: 'linkedPassportNo', label: 'Linked passport no.' },
  { key: 'mrz', label: 'Machine-readable zone (MRZ)', type: 'textarea', wide: true },
];

const PASSPORT_US: RecordField[] = [
  { key: 'type', label: 'Type' }, // P
  { key: 'countryCode', label: 'Code' }, // USA
  { key: 'passportNo', label: 'Passport No.' },
  { key: 'surname', label: 'Surname' },
  { key: 'givenNames', label: 'Given names', wide: true },
  { key: 'nationality', label: 'Nationality' }, // United States of America
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'sex', label: 'Sex', type: 'select', options: SEX },
  { key: 'placeOfBirth', label: 'Place of birth' },
  { key: 'dateOfIssue', label: 'Date of issue', type: 'date' },
  { key: 'dateOfExpiry', label: 'Date of expiry', type: 'date' },
  { key: 'issuingAuthority', label: 'Authority' }, // Department of State
  { key: 'endorsements', label: 'Endorsements', wide: true },
  { key: 'mrz', label: 'Machine-readable zone (MRZ)', type: 'textarea', wide: true },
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
  { key: 'fathersName', label: "Father's / Husband's name", wide: true },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'bloodGroup', label: 'Blood group' },
  { key: 'dateOfIssue', label: 'Date of issue', type: 'date' },
  { key: 'validTill', label: 'Validity (non-transport)', type: 'date' },
  { key: 'validTillTransport', label: 'Validity (transport)', type: 'date' },
  { key: 'vehicleClasses', label: 'Class of vehicle (e.g. LMV, MCWG)', wide: true },
  { key: 'issuingAuthority', label: 'Issuing authority (RTO)' },
  { key: 'mobile', label: 'Mobile no.' },
  { key: 'address', label: 'Present address', type: 'textarea', wide: true },
];

const DL_US: RecordField[] = [
  { key: 'licenceNo', label: 'DL / ID number' },
  { key: 'name', label: 'Name', wide: true },
  { key: 'class', label: 'Class' },
  { key: 'dateOfBirth', label: 'Date of birth (DOB)', type: 'date' },
  { key: 'sex', label: 'Sex', type: 'select', options: SEX },
  { key: 'issueState', label: 'Issuing state' },
  { key: 'dateOfIssue', label: 'Issue date (ISS)', type: 'date' },
  { key: 'dateOfExpiry', label: 'Expiry date (EXP)', type: 'date' },
  { key: 'height', label: 'Height (HGT)' },
  { key: 'weight', label: 'Weight (WGT)' },
  { key: 'eyes', label: 'Eyes' },
  { key: 'restrictions', label: 'Restrictions' },
  { key: 'endorsements', label: 'Endorsements' },
  { key: 'realId', label: 'REAL ID / veteran / donor' },
  { key: 'address', label: 'Address', type: 'textarea', wide: true },
];

// --- India identity documents ----------------------------------------------
const AADHAAR: RecordField[] = [
  { key: 'aadhaarNumber', label: 'Aadhaar number' },
  { key: 'name', label: 'Name', wide: true },
  { key: 'dateOfBirth', label: 'Date / year of birth', type: 'date' },
  { key: 'sex', label: 'Gender', type: 'select', options: SEX },
  { key: 'enrolmentNo', label: 'Enrolment number' },
  { key: 'vid', label: 'VID (virtual ID)' },
  { key: 'address', label: 'Address', type: 'textarea', wide: true },
];
const PAN: RecordField[] = [
  { key: 'panNumber', label: 'Permanent Account Number (PAN)' },
  { key: 'name', label: 'Name', wide: true },
  { key: 'fathersName', label: "Father's name", wide: true },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
];
const VOTER_ID: RecordField[] = [
  { key: 'epicNumber', label: 'EPIC number' },
  { key: 'electorName', label: "Elector's name", wide: true },
  { key: 'fathersName', label: "Father's / Husband's name", wide: true },
  { key: 'sex', label: 'Sex', type: 'select', options: SEX },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'constituency', label: 'Assembly constituency' },
  { key: 'address', label: 'Address', type: 'textarea', wide: true },
];
const NI_UK: RecordField[] = [
  { key: 'niNumber', label: 'National Insurance number' },
  { key: 'nameOnRecord', label: 'Name as on record', wide: true },
];
const SSN_US: RecordField[] = [
  { key: 'ssn', label: 'Social Security Number' },
  { key: 'nameOnCard', label: 'Name as on card', wide: true },
];

// --- Visa / residence permit -----------------------------------------------
// Selectable country list for documents whose relevant country is open-ended (visa is issued
// by a host country to a foreign national — could be ANY nationality/issuer).
const COUNTRIES: string[] = [
  'United Kingdom', 'India', 'United States', 'Australia', 'Bangladesh', 'Canada', 'China', 'France',
  'Germany', 'Ireland', 'Italy', 'Japan', 'Kenya', 'Malaysia', 'Nepal', 'Netherlands', 'New Zealand',
  'Nigeria', 'Pakistan', 'Philippines', 'Poland', 'Saudi Arabia', 'Singapore', 'South Africa',
  'Spain', 'Sri Lanka', 'UAE', 'Other',
];

// --- Visa & immigration — ONE entity (NOT per supported country). A visa is issued by a host
// country to a FOREIGN NATIONAL, so the relevant country is selectable (any nationality/issuer)
// and it's only relevant for non-citizens. Covers BRP, visas, green cards, residence permits.
const VISA: RecordField[] = [
  { key: 'issuingCountry', label: 'Country of issue', type: 'select', options: COUNTRIES },
  { key: 'nationality', label: 'Nationality', type: 'select', options: COUNTRIES },
  { key: 'documentType', label: 'Visa / permit type', wide: true }, // Student, Work, Spouse, BRP, Green Card…
  { key: 'number', label: 'Document / permit number' },
  { key: 'holderName', label: 'Holder name', wide: true },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'validFrom', label: 'Valid from', type: 'date' },
  { key: 'validUntil', label: 'Valid until', type: 'date' },
  { key: 'conditions', label: 'Conditions / remarks', type: 'textarea', wide: true },
  { key: 'mrz', label: 'Machine-readable zone (MRZ)', type: 'textarea', wide: true },
];

// --- Vehicle registration (RC) ---------------------------------------------
const RC_IN: RecordField[] = [
  { key: 'registrationNo', label: 'Regn. number' },
  { key: 'dateOfRegistration', label: 'Date of regn.', type: 'date' },
  { key: 'regnValidity', label: 'Regn. validity', type: 'date' },
  { key: 'ownerName', label: 'Owner name', wide: true },
  { key: 'sonWifeDaughterOf', label: 'Son / Wife / Daughter of', wide: true },
  { key: 'ownerSerial', label: 'Owner serial' },
  { key: 'chassisNo', label: 'Chassis number' },
  { key: 'engineNo', label: 'Engine / motor number' },
  { key: 'makersName', label: "Maker's name" },
  { key: 'modelName', label: 'Model name' },
  { key: 'vehicleClass', label: 'Vehicle class' },
  { key: 'fuelUsed', label: 'Fuel' },
  { key: 'emissionNorms', label: 'Emission norms' },
  { key: 'mfgDate', label: 'Month/Year of mfg' },
  { key: 'colour', label: 'Colour' },
  { key: 'cubicCapacity', label: 'Cubic capacity' },
  { key: 'seatingCapacity', label: 'Seating capacity' },
  { key: 'unladenWeight', label: 'Unladen weight (ULW)' },
  { key: 'taxUpto', label: 'Tax up to', type: 'date' },
  { key: 'cardIssueDate', label: 'Card issue date', type: 'date' },
  { key: 'registeringAuthority', label: 'Registering authority', wide: true },
  { key: 'address', label: 'Address', type: 'textarea', wide: true },
];
// UK V5C registration certificate ("logbook").
const RC_UK: RecordField[] = [
  { key: 'registrationNo', label: 'Registration mark' },
  { key: 'documentRefNo', label: 'Document reference number' },
  { key: 'registeredKeeper', label: 'Registered keeper', wide: true },
  { key: 'address', label: 'Keeper address', type: 'textarea', wide: true },
  { key: 'make', label: 'Make' },
  { key: 'model', label: 'Model' },
  { key: 'colour', label: 'Colour' },
  { key: 'vin', label: 'VIN / chassis number' },
  { key: 'engineNo', label: 'Engine number' },
  { key: 'cylinderCapacity', label: 'Cylinder capacity (cc)' },
  { key: 'fuelType', label: 'Fuel type' },
  { key: 'co2', label: 'CO₂ emissions' },
  { key: 'dateFirstRegistered', label: 'Date first registered', type: 'date' },
  { key: 'dateOfAcquisition', label: 'Date acquired', type: 'date' },
  { key: 'formerKeepers', label: 'No. of former keepers' },
];
// US state vehicle registration card.
const RC_US: RecordField[] = [
  { key: 'plateNumber', label: 'Plate number' },
  { key: 'state', label: 'State' },
  { key: 'class', label: 'Class' },
  { key: 'vin', label: 'VIN' },
  { key: 'make', label: 'Make / body' },
  { key: 'modelYear', label: 'Model year' },
  { key: 'weightLength', label: 'Weight / length' },
  { key: 'titleNumber', label: 'Title number' },
  { key: 'titleDate', label: 'Title date', type: 'date' },
  { key: 'expirationDate', label: 'Expiration date', type: 'date' },
  { key: 'ownerName', label: 'Owner(s)', wide: true },
  { key: 'address', label: 'Address', type: 'textarea', wide: true },
];

// --- Bank accounts (country-specific routing) -------------------------------
const ACCOUNT_TYPE = ['Current / Checking', 'Savings', 'Joint', 'ISA / Tax-free', 'Business'];
const BANK_UK: RecordField[] = [
  { key: 'bank', label: 'Bank', type: 'company' },
  { key: 'accountName', label: 'Account name', wide: true },
  { key: 'accountType', label: 'Account type', type: 'select', options: ACCOUNT_TYPE },
  { key: 'sortCode', label: 'Sort code (XX-XX-XX)' },
  { key: 'accountNo', label: 'Account number (8 digits)' },
  { key: 'iban', label: 'IBAN' },
  { key: 'bic', label: 'BIC / SWIFT' },
];
const BANK_IN: RecordField[] = [
  { key: 'bank', label: 'Bank', type: 'company' },
  { key: 'accountName', label: 'Account holder name', wide: true },
  { key: 'accountType', label: 'Account type', type: 'select', options: ACCOUNT_TYPE },
  { key: 'accountNo', label: 'Account number' },
  { key: 'ifsc', label: 'IFSC code' },
  { key: 'branch', label: 'Branch' },
  { key: 'micr', label: 'MICR code' },
  { key: 'upiId', label: 'UPI ID' },
];
const BANK_US: RecordField[] = [
  { key: 'bank', label: 'Bank', type: 'company' },
  { key: 'accountName', label: 'Account name', wide: true },
  { key: 'accountType', label: 'Account type', type: 'select', options: ACCOUNT_TYPE },
  { key: 'routingNo', label: 'Routing number (ABA, 9 digits)' },
  { key: 'accountNo', label: 'Account number' },
  { key: 'swift', label: 'SWIFT (international)' },
];

// --- Cards (credit / debit / charge) ----------------------------------------
const CARD: RecordField[] = [
  { key: 'cardType', label: 'Card type', type: 'select', options: ['Credit', 'Debit', 'Charge', 'Prepaid'] },
  { key: 'network', label: 'Network', type: 'select', options: ['Visa', 'Mastercard', 'American Express', 'RuPay', 'Discover', 'Diners Club'] },
  { key: 'issuer', label: 'Issuing bank', type: 'company' },
  { key: 'nameOnCard', label: 'Name on card', wide: true },
  { key: 'cardNumber', label: 'Card number' },
  { key: 'last4', label: 'Last 4 digits' },
  { key: 'expiry', label: 'Expiry (MM/YY)' },
  { key: 'sortCode', label: 'Linked sort code / account' },
  { key: 'creditLimit', label: 'Credit limit' },
  { key: 'statementDate', label: 'Statement day' },
];

// --- Crypto & digital assets ------------------------------------------------
// IMPORTANT: capture references only. NEVER store seed phrases / private keys here.
const CRYPTO: RecordField[] = [
  { key: 'holding', label: 'Exchange / wallet name' },
  { key: 'kind', label: 'Type', type: 'select', options: ['Exchange', 'Hardware wallet', 'Software wallet', 'Custodial', 'Cold storage'] },
  { key: 'assets', label: 'Assets held (BTC, ETH…)', wide: true },
  { key: 'walletAddress', label: 'Public wallet address', wide: true },
  { key: 'network', label: 'Network (chain)' },
  { key: 'twoFactor', label: '2FA method' },
  { key: 'recoveryLocation', label: 'Where recovery info is kept (NOT the seed)', wide: true },
];

// --- Vehicle roadworthiness / emissions test --------------------------------
const MOT_UK: RecordField[] = [
  { key: 'testNumber', label: 'MOT test number' },
  { key: 'vehicleReg', label: 'Vehicle registration' },
  { key: 'testDate', label: 'Test date', type: 'date' },
  { key: 'expiry', label: 'Expiry date', type: 'date' },
  { key: 'mileage', label: 'Mileage at test' },
  { key: 'result', label: 'Result', type: 'select', options: ['Pass', 'Pass with advisories', 'Fail'] },
  { key: 'testStation', label: 'Testing station' },
];
const PUC_IN: RecordField[] = [
  { key: 'certificateNo', label: 'PUC certificate number' },
  { key: 'vehicleReg', label: 'Vehicle registration' },
  { key: 'testDate', label: 'Test date', type: 'date' },
  { key: 'validUntil', label: 'Valid until', type: 'date' },
  { key: 'reading', label: 'Emission reading' },
  { key: 'testCentre', label: 'Test centre' },
  { key: 'fitnessNo', label: 'Fitness certificate no. (commercial)' },
];
const INSPECTION_US: RecordField[] = [
  { key: 'state', label: 'State' },
  { key: 'certificateNo', label: 'Certificate / sticker number' },
  { key: 'vehicleReg', label: 'Plate' },
  { key: 'inspectionDate', label: 'Inspection date', type: 'date' },
  { key: 'expiry', label: 'Expiry', type: 'date' },
  { key: 'kind', label: 'Type', type: 'select', options: ['Safety', 'Emissions', 'Safety + Emissions'] },
  { key: 'station', label: 'Inspection station' },
  { key: 'result', label: 'Result', type: 'select', options: ['Pass', 'Fail'] },
];

// --- Birth certificates (country-specific registers) ------------------------
const BIRTH_IN: RecordField[] = [
  { key: 'name', label: 'Name', wide: true },
  { key: 'sex', label: 'Sex', type: 'select', options: SEX },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'timeOfBirth', label: 'Time of birth' },
  { key: 'placeOfBirth', label: 'Place of birth', wide: true },
  { key: 'registrationNo', label: 'Registration No.' },
  { key: 'dateOfRegistration', label: 'Date of registration', type: 'date' },
  { key: 'fathersName', label: "Father's name", wide: true },
  { key: 'mothersName', label: "Mother's name", wide: true },
  { key: 'address', label: 'Address', type: 'textarea', wide: true },
  { key: 'issuingAuthority', label: 'Issuing authority (Nagarpalika / Municipality)', wide: true },
];
const BIRTH_UK: RecordField[] = [
  { key: 'entryNo', label: 'Entry number' },
  { key: 'applicationNo', label: 'Application / certificate number' },
  { key: 'registrationDistrict', label: 'Registration district' },
  { key: 'subDistrict', label: 'Sub-district' },
  { key: 'adminArea', label: 'Administrative area', wide: true },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'placeOfBirth', label: 'Place of birth', wide: true },
  { key: 'childName', label: 'Child — name & surname', wide: true },
  { key: 'sex', label: 'Sex', type: 'select', options: SEX },
  { key: 'fatherName', label: 'Father — name & surname', wide: true },
  { key: 'fatherOccupation', label: "Father's occupation" },
  { key: 'motherName', label: 'Mother — name & surname', wide: true },
  { key: 'motherMaidenName', label: "Mother's maiden surname" },
  { key: 'usualAddress', label: 'Usual address', type: 'textarea', wide: true },
  { key: 'dateOfRegistration', label: 'Date of registration', type: 'date' },
  { key: 'registrar', label: 'Registrar' },
];
const BIRTH_US: RecordField[] = [
  { key: 'stateFileNumber', label: 'State file number' },
  { key: 'localRegistrationNumber', label: 'Local registration number' },
  { key: 'childName', label: 'Child — full name', wide: true },
  { key: 'sex', label: 'Sex', type: 'select', options: SEX },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'timeOfBirth', label: 'Time of birth' },
  { key: 'placeOfBirth', label: 'Place of birth (hospital / facility)', wide: true },
  { key: 'city', label: 'City' },
  { key: 'county', label: 'County' },
  { key: 'state', label: 'State' },
  { key: 'parent1', label: 'Parent 1 — name', wide: true },
  { key: 'parent2', label: 'Parent 2 — name', wide: true },
  { key: 'dateRegistered', label: 'Date registered', type: 'date' },
];

// --- Educational certificates (country-specific systems) --------------------
const CERT_IN: RecordField[] = [
  { key: 'qualification', label: 'Qualification (SSC / HSC / B.Tech / …)' },
  { key: 'boardUniversity', label: 'Board / University', wide: true },
  { key: 'institution', label: 'School / College', wide: true },
  { key: 'stream', label: 'Stream / specialisation' },
  { key: 'registrationNo', label: 'Registration number' },
  { key: 'rollNo', label: 'Roll / seat number' },
  { key: 'yearOfPassing', label: 'Year of passing' },
  { key: 'result', label: 'Percentage / CGPA' },
  { key: 'division', label: 'Division / class' },
];
const CERT_UK: RecordField[] = [
  { key: 'qualification', label: 'Qualification (GCSE / A-Level / BSc Hons / …)' },
  { key: 'awardingBody', label: 'Awarding body (exam board / university)', wide: true },
  { key: 'institution', label: 'School / College / University', wide: true },
  { key: 'subjects', label: 'Subject(s)', wide: true },
  { key: 'grade', label: 'Grade(s)' },
  { key: 'classification', label: 'Classification (e.g. First, 2:1)' },
  { key: 'candidateNumber', label: 'Candidate / certificate number' },
  { key: 'yearAwarded', label: 'Year awarded' },
];
const CERT_US: RecordField[] = [
  { key: 'qualification', label: 'Degree (HS Diploma / Associate / Bachelor / Master / …)' },
  { key: 'institution', label: 'Institution', wide: true },
  { key: 'major', label: 'Major / field of study', wide: true },
  { key: 'minor', label: 'Minor' },
  { key: 'gpa', label: 'GPA' },
  { key: 'honors', label: 'Honors (cum laude…)' },
  { key: 'graduationDate', label: 'Graduation date', type: 'date' },
  { key: 'certificateNo', label: 'Certificate / diploma number' },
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

// --- Address (jurisdiction-aware; common base = line1/line2/city, country deltas differ) ---
const ADDRESS_UK: RecordField[] = [
  { key: 'line1', label: 'Address line 1' },
  { key: 'line2', label: 'Address line 2' },
  { key: 'city', label: 'Town / City' },
  { key: 'county', label: 'County' },
  { key: 'postcode', label: 'Postcode' },
];
const ADDRESS_IN: RecordField[] = [
  { key: 'line1', label: 'Address line 1' },
  { key: 'line2', label: 'Address line 2' },
  { key: 'locality', label: 'Locality / area' },
  { key: 'city', label: 'Town / City' },
  { key: 'district', label: 'District' },
  { key: 'state', label: 'State' },
  { key: 'pinCode', label: 'PIN code' },
];
const ADDRESS_US: RecordField[] = [
  { key: 'line1', label: 'Address line 1' },
  { key: 'line2', label: 'Address line 2' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'zip', label: 'ZIP code' },
];

const BY_TYPE_REGION: Record<string, Partial<Record<RegionCode, RecordField[]>>> = {
  passport: { UK: PASSPORT_UK, IN: PASSPORT_IN, US: PASSPORT_US },
  driving_licence: { UK: DL_UK, IN: DL_IN, US: DL_US },
  national_id: NATIONAL_ID,
  registration: { IN: RC_IN, UK: RC_UK, US: RC_US },
  bank_accounts: { UK: BANK_UK, IN: BANK_IN, US: BANK_US },
  certificates: { IN: CERT_IN, UK: CERT_UK, US: CERT_US },
  mot_service: { UK: MOT_UK, IN: PUC_IN, US: INSPECTION_US },
  birth_certificate: { IN: BIRTH_IN, UK: BIRTH_UK, US: BIRTH_US },
  address: { UK: ADDRESS_UK, IN: ADDRESS_IN, US: ADDRESS_US },
};

// Sensible non-jurisdictional defaults for the other library types.
const BY_TYPE: Record<string, RecordField[]> = {
  visa_immigration: VISA,
  oci: OCI,
  aadhaar: AADHAAR,
  pan: PAN,
  voter_id: VOTER_ID,
  ni_number: NI_UK,
  ssn: SSN_US,
  credit_cards: CARD,
  crypto: CRYPTO,
  mortgage: [{ key: 'lender', label: 'Lender', type: 'company' }, { key: 'accountNo', label: 'Account number' }, { key: 'balance', label: 'Balance', type: 'text' }, { key: 'rate', label: 'Interest rate %' }, { key: 'term', label: 'Term' }, { key: 'renewal', label: 'Renewal / review date', type: 'date' }, { key: 'address', label: 'Property address', type: 'textarea', wide: true }],
  tenancy: [{ key: 'landlord', label: 'Landlord / agent', type: 'company' }, { key: 'start', label: 'Start date', type: 'date' }, { key: 'end', label: 'End date', type: 'date' }, { key: 'rent', label: 'Rent' }, { key: 'deposit', label: 'Deposit' }, { key: 'address', label: 'Property address', type: 'textarea', wide: true }],
  electricity: [{ key: 'provider', label: 'Provider', type: 'company' }, { key: 'accountNo', label: 'Account number' }, { key: 'mpan', label: 'MPAN / meter' }, { key: 'tariff', label: 'Tariff' }],
  gas: [{ key: 'provider', label: 'Provider', type: 'company' }, { key: 'accountNo', label: 'Account number' }, { key: 'mprn', label: 'MPRN / meter' }, { key: 'tariff', label: 'Tariff' }],
  water: [{ key: 'provider', label: 'Provider', type: 'company' }, { key: 'accountNo', label: 'Account number' }],
  broadband: [{ key: 'provider', label: 'Provider', type: 'company' }, { key: 'accountNo', label: 'Account number' }, { key: 'speed', label: 'Package / speed' }, { key: 'renewal', label: 'Renewal date', type: 'date' }],
  bank_accounts: [{ key: 'bank', label: 'Bank', type: 'company' }, { key: 'accountName', label: 'Account name' }, { key: 'sortCode', label: 'Sort code / IFSC' }, { key: 'accountNo', label: 'Account number (last 4)' }],
  home_insurance: [{ key: 'insurer', label: 'Insurer', type: 'company' }, { key: 'policyNo', label: 'Policy number' }, { key: 'cover', label: 'Cover / sum insured' }, { key: 'renewal', label: 'Renewal date', type: 'date' }, { key: 'address', label: 'Insured address', type: 'textarea', wide: true }],
  life_insurance: [{ key: 'insurer', label: 'Insurer', type: 'company' }, { key: 'policyNo', label: 'Policy number' }, { key: 'sumAssured', label: 'Sum assured' }, { key: 'beneficiary', label: 'Beneficiary' }, { key: 'renewal', label: 'Premium / renewal date', type: 'date' }],
  health_insurance: [{ key: 'insurer', label: 'Insurer', type: 'company' }, { key: 'policyNo', label: 'Policy number' }, { key: 'cover', label: 'Cover' }, { key: 'renewal', label: 'Renewal date', type: 'date' }],
  motor_insurance: [{ key: 'insurer', label: 'Insurer', type: 'company' }, { key: 'policyNo', label: 'Policy number' }, { key: 'vehicle', label: 'Vehicle reg' }, { key: 'renewal', label: 'Renewal date', type: 'date' }],
  will: [{ key: 'location', label: 'Where it is kept' }, { key: 'executor', label: 'Executor' }, { key: 'solicitor', label: 'Solicitor' }, { key: 'dated', label: 'Date executed', type: 'date' }],
  registration: [{ key: 'reg', label: 'Registration number' }, { key: 'make', label: 'Make & model' }, { key: 'vin', label: 'VIN / chassis' }, { key: 'firstRegistered', label: 'First registered', type: 'date' }],
};

const DEFAULT_FIELDS: RecordField[] = [
  { key: 'reference', label: 'Reference / number' },
  { key: 'provider', label: 'Provider / issuer', type: 'company' },
  { key: 'expiry', label: 'Date / expiry', type: 'date' },
];

/** The capture fields for a library type in the user's jurisdiction. */
export function recordFields(type: string, region: RegionCode): RecordField[] {
  const byRegion = BY_TYPE_REGION[type];
  if (byRegion) return byRegion[region] ?? byRegion.UK ?? byRegion.IN ?? DEFAULT_FIELDS;
  return BY_TYPE[type] ?? DEFAULT_FIELDS;
}

/** Types whose OFFICIAL document differs by country → catalogued as a SEPARATE entity per
 *  country (e.g. Passport (UK) vs Passport (IN)). Other types share one entity. */
export const JURISDICTIONAL_TYPES: ReadonlySet<string> = new Set(Object.keys(BY_TYPE_REGION));
export const isJurisdictionalType = (type: string): boolean => JURISDICTIONAL_TYPES.has(type);

/** Which jurisdictions a jurisdictional type is catalogued for (the countries it varies across). */
export function jurisdictionsForType(type: string): RegionCode[] {
  const byRegion = BY_TYPE_REGION[type];
  return byRegion ? (Object.keys(byRegion) as RegionCode[]) : [];
}
