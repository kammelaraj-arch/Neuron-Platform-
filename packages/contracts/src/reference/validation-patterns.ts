// Canonical validation-pattern (regex) catalogue — the SINGLE source of truth for the
// per-field validation rules across every entity in the Information Library, country-aware.
//
// Two consumers share this so the model and the form never drift:
//   • the API migration (apps/api/src/db/migrate.ts) seeds the `validation_patterns` table in
//     EVERY fabric (Common + IN/UK/US) from `patternsForScope(scope)` — so each fabric carries
//     a regex rule PER COUNTRY for every field kind;
//   • the web capture/catalog (apps/web field-validation) assigns each field its pattern via
//     `patternIdForField(key, type)` and resolves the country-correct regex from the same set.
//
// Patterns are split into: SHARED (identical in every fabric), COUNTRY (same id, different
// regex per country — phone, postcode, passport no., driving-licence no., bank account no.,
// vehicle registration) and REGION_ONLY (national IDs / banking codes that exist only in one
// country — PAN/Aadhaar/IFSC/EPIC/UPI/MICR in IN, NI/sort-code in UK, SSN/routing in US).
//
// This is regulatory FORMAT reference data (public formats), not business data.

export type PatternScope = 'COMMON' | 'IN' | 'UK' | 'US';

export interface ValidationPatternDef {
  id: string;
  name: string;
  pattern: string;
  example: string;
  message: string;
}

const d = (id: string, name: string, pattern: string, example: string, message: string): ValidationPatternDef =>
  ({ id, name, pattern, example, message });

// --- SHARED — same regex in every fabric -----------------------------------------------------
export const SHARED_PATTERNS: ValidationPatternDef[] = [
  d('vp_text', 'Text (max 256)', '^[\\s\\S]{0,256}$', '', 'Up to 256 characters'),
  d('vp_textarea', 'Long text (max 2000)', '^[\\s\\S]{0,2000}$', '', 'Up to 2000 characters'),
  d('vp_media', 'Uploaded file / image', '^[\\s\\S]*$', '', 'Upload a file or image'),
  d('vp_name', 'Name', '^[^\\n]{1,100}$', 'Jane Smith', 'Enter a name (up to 100 characters)'),
  d('vp_date', 'Date (YYYY-MM-DD)', '^\\d{4}-\\d{2}-\\d{2}$', 'YYYY-MM-DD', 'Enter a valid date'),
  d('vp_year', 'Year', '^(19|20)\\d{2}$', '2011', 'Enter a 4-digit year'),
  d('vp_time', 'Time (HH:MM)', '^([01]?\\d|2[0-3]):[0-5]\\d$', '14:30', 'Enter a time as HH:MM'),
  d('vp_email', 'Email address', '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$', 'name@example.com', 'Enter a valid email address'),
  d('vp_money', 'Amount', '^[0-9][0-9,]*(\\.[0-9]{1,2})?$', '1000.00', 'Enter a valid amount'),
  d('vp_number', 'Number', '^\\d{1,12}$', '12', 'Enter a number'),
  d('vp_mrz', 'Machine-readable zone', '^[A-Z0-9<\\s]{0,200}$', '', 'Enter the MRZ'),
  d('vp_vin', 'VIN / chassis', '^[A-HJ-NPR-Za-hj-npr-z0-9]{11,17}$', '1HGCM82633A004352', 'Enter a valid VIN (11–17 characters)'),
  d('vp_account', 'Reference / account number', '^[A-Za-z0-9-]{1,34}$', '12345678', 'Enter a valid number'),
  d('vp_code', 'Reference / certificate number', '^[A-Za-z0-9][A-Za-z0-9 /-]{0,49}$', 'ABC/123', 'Enter a valid reference'),
  d('vp_card', 'Card number', '^\\d{13,19}$', '4111111111111111', 'Enter a valid card number'),
  d('vp_card_expiry', 'Card expiry (MM/YY)', '^(0[1-9]|1[0-2])\\/?\\d{2}$', '12/29', 'Enter expiry as MM/YY'),
  d('vp_last4', 'Last 4 digits', '^\\d{4}$', '1234', 'Enter the last 4 digits'),
  d('vp_iban', 'IBAN', '^[A-Z]{2}\\d{2}[A-Z0-9]{11,30}$', 'GB29NWBK60161331926819', 'Enter a valid IBAN'),
  d('vp_swift', 'SWIFT / BIC', '^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$', 'NWBKGB2L', 'Enter a valid SWIFT/BIC'),
  d('vp_wallet', 'Wallet address', '^[A-Za-z0-9]{20,100}$', '0xAbC…', 'Enter a valid wallet address'),
  d('vp_colour', 'Colour', '^[A-Za-z ]{1,30}$', 'Blue', 'Enter a colour'),
];

// --- COUNTRY — same id, different regex per fabric -------------------------------------------
export const COUNTRY_PATTERNS: Record<string, Record<PatternScope, ValidationPatternDef>> = {
  vp_phone: {
    COMMON: d('vp_phone', 'Phone number', '^[+]?[0-9 ()-]{6,20}$', '+44 20 7946 0958', 'Enter a valid phone number'),
    IN: d('vp_phone', 'Phone number (India)', '^(\\+?91[- ]?)?[6-9]\\d{9}$', '+91 98765 43210', 'Enter a valid Indian phone number'),
    UK: d('vp_phone', 'Phone number (UK)', '^(\\+?44[- ]?)?0?[1-9]\\d{8,9}$', '+44 20 7946 0958', 'Enter a valid UK phone number'),
    US: d('vp_phone', 'Phone number (US)', '^(\\+?1[- ]?)?\\(?\\d{3}\\)?[- ]?\\d{3}[- ]?\\d{4}$', '(555) 123-4567', 'Enter a valid US phone number'),
  },
  vp_postcode: {
    COMMON: d('vp_postcode', 'Postal code', '^[A-Za-z0-9 -]{3,10}$', 'SW1A 1AA', 'Enter a valid postal code'),
    IN: d('vp_postcode', 'PIN code (India)', '^[1-9]\\d{5}$', '560001', 'Enter a 6-digit PIN code'),
    UK: d('vp_postcode', 'Postcode (UK)', '^[A-Za-z]{1,2}\\d[A-Za-z\\d]? ?\\d[A-Za-z]{2}$', 'SW1A 1AA', 'Enter a valid UK postcode'),
    US: d('vp_postcode', 'ZIP code (US)', '^\\d{5}(-\\d{4})?$', '94105', 'Enter a valid ZIP code'),
  },
  vp_passport: {
    COMMON: d('vp_passport', 'Passport number', '^[A-Za-z0-9]{6,9}$', '123456789', 'Enter a valid passport number'),
    IN: d('vp_passport', 'Passport number (India)', '^[A-PR-WYa-pr-wy][0-9]{7}$', 'A1234567', 'Indian passport: 1 letter + 7 digits'),
    UK: d('vp_passport', 'Passport number (UK)', '^[0-9]{9}$', '123456789', 'Enter a 9-digit UK passport number'),
    US: d('vp_passport', 'Passport number (US)', '^[A-Za-z0-9]{6,9}$', '123456789', 'Enter a valid US passport number'),
  },
  vp_licence: {
    COMMON: d('vp_licence', 'Driving licence number', '^[A-Za-z0-9 -]{5,20}$', 'ABCD1234', 'Enter a valid licence number'),
    IN: d('vp_licence', 'Driving licence (India)', '^[A-Z]{2}[0-9]{2}[ -]?(19|20)[0-9]{2}[0-9]{7}$', 'MH12 20110012345', 'Indian DL: state + RTO + year + number'),
    UK: d('vp_licence', 'Driving licence (UK)', '^[A-Za-z9]{5}[0-9]{6}[A-Za-z9]{2}[0-9][A-Za-z]{2}$', 'MORGA753116SM9IJ', 'UK DVLA 16-character licence number'),
    US: d('vp_licence', 'Driving licence (US)', '^[A-Za-z0-9]{1,20}$', 'D1234567', 'Enter a valid licence number'),
  },
  vp_bank_account: {
    COMMON: d('vp_bank_account', 'Account number', '^[A-Za-z0-9-]{1,34}$', '12345678', 'Enter a valid account number'),
    IN: d('vp_bank_account', 'Account number (India)', '^\\d{9,18}$', '123456789012', 'Enter a 9–18 digit account number'),
    UK: d('vp_bank_account', 'Account number (UK)', '^\\d{8}$', '12345678', 'Enter an 8-digit account number'),
    US: d('vp_bank_account', 'Account number (US)', '^\\d{4,17}$', '1234567890', 'Enter a valid account number'),
  },
  vp_vehicle_reg: {
    COMMON: d('vp_vehicle_reg', 'Registration mark', '^[A-Za-z0-9 -]{1,20}$', 'AB12 CDE', 'Enter a valid registration'),
    IN: d('vp_vehicle_reg', 'Registration (India)', '^[A-Z]{2}[ -]?[0-9]{1,2}[ -]?[A-Z]{0,3}[ -]?[0-9]{1,4}$', 'MH12 AB 1234', 'Enter a valid Indian registration'),
    UK: d('vp_vehicle_reg', 'Registration (UK)', '^[A-Za-z]{2}[0-9]{2} ?[A-Za-z]{3}$', 'AB12 CDE', 'Enter a valid UK registration'),
    US: d('vp_vehicle_reg', 'Plate number (US)', '^[A-Za-z0-9 -]{1,8}$', '7ABC123', 'Enter a valid plate number'),
  },
};

// --- REGION_ONLY — present only in that country's fabric -------------------------------------
export const REGION_ONLY_PATTERNS: Record<PatternScope, ValidationPatternDef[]> = {
  COMMON: [],
  IN: [
    d('vp_pan', 'PAN (India)', '^[A-Z]{5}[0-9]{4}[A-Z]$', 'AAAAA9999A', 'Enter a valid PAN (AAAAA9999A)'),
    d('vp_aadhaar', 'Aadhaar (India)', '^\\d{4}\\s?\\d{4}\\s?\\d{4}$', '1234 5678 9012', 'Enter a 12-digit Aadhaar'),
    d('vp_ifsc', 'IFSC code (India)', '^[A-Z]{4}0[A-Z0-9]{6}$', 'HDFC0001234', 'Enter a valid IFSC code'),
    d('vp_voter', 'Voter ID / EPIC (India)', '^[A-Z]{3}[0-9]{7}$', 'ABC1234567', 'Enter a valid EPIC number'),
    d('vp_upi', 'UPI ID (India)', '^[\\w.-]{2,256}@[a-zA-Z]{2,64}$', 'name@okhdfcbank', 'Enter a valid UPI ID'),
    d('vp_micr', 'MICR code (India)', '^\\d{9}$', '560002000', 'Enter a 9-digit MICR code'),
  ],
  UK: [
    d('vp_ni', 'NI number (UK)', '^[A-Za-z]{2}\\d{6}[A-Da-d]$', 'QQ123456C', 'Enter a valid NI number'),
    d('vp_sortcode', 'Sort code (UK)', '^\\d{2}-?\\d{2}-?\\d{2}$', '12-34-56', 'Enter a valid sort code'),
  ],
  US: [
    d('vp_ssn', 'SSN (US)', '^\\d{3}-?\\d{2}-?\\d{4}$', '123-45-6789', 'Enter a 9-digit SSN'),
    d('vp_routing', 'Routing number (US)', '^\\d{9}$', '021000021', 'Enter a 9-digit routing number'),
  ],
};

/** The full pattern set for a fabric scope: shared + country variants + region-only ids. */
export function patternsForScope(scope: PatternScope): ValidationPatternDef[] {
  const country = Object.keys(COUNTRY_PATTERNS).map((id) => COUNTRY_PATTERNS[id]![scope]);
  return [...SHARED_PATTERNS, ...country, ...REGION_ONLY_PATTERNS[scope]];
}

/** Resolve one pattern by id for a scope (falls back to COMMON, then a safe text pattern). */
export function patternForScope(id: string, scope: PatternScope): ValidationPatternDef {
  const country = COUNTRY_PATTERNS[id];
  if (country) return country[scope] ?? country.COMMON;
  const shared = SHARED_PATTERNS.find((p) => p.id === id);
  if (shared) return shared;
  const regional = REGION_ONLY_PATTERNS[scope].find((p) => p.id === id)
    ?? REGION_ONLY_PATTERNS.IN.find((p) => p.id === id)
    ?? REGION_ONLY_PATTERNS.UK.find((p) => p.id === id)
    ?? REGION_ONLY_PATTERNS.US.find((p) => p.id === id);
  return regional ?? SHARED_PATTERNS[0]!;
}

// --- Field → pattern assignment -------------------------------------------------------------
// Go through every field of every entity table and resolve its semantic pattern id from the
// field's control type and key. Recognised kinds get their specific (often country-specific)
// pattern; everything else gets a safe generic pattern, so NO field is left without a rule.

const NAME_HINTS = ['name', 'surname', 'givenname', 'firstname', 'keeper', 'holder', 'elector', 'father', 'mother', 'spouse', 'parent', 'owner', 'guardian'];

/** The validation pattern id for a field, by its control type + key (jurisdiction-neutral id;
 *  the country-correct regex is then resolved via `patternForScope`). */
export function patternIdForField(key: string, type?: string): string {
  const k = key.toLowerCase();
  // Control-type-driven first.
  if (type === 'date') return 'vp_date';
  if (type === 'email') return 'vp_email';
  if (type === 'phone') return 'vp_phone';
  if (type === 'image') return 'vp_media';
  if (type === 'address') return 'vp_media';

  // Key-driven (recognised document/finance/identity kinds).
  if (k.includes('email')) return 'vp_email';
  if (k.includes('mrz')) return 'vp_mrz';
  if (k === 'pan' || k === 'pannumber') return 'vp_pan';
  if (k.includes('aadhaar')) return 'vp_aadhaar';
  if (k.includes('passportno') || k === 'passport') return 'vp_passport';
  if (k.includes('ninumber') || k === 'ni' || k === 'nino') return 'vp_ni';
  if (k.includes('ssn') || (k.includes('social') && k.includes('security'))) return 'vp_ssn';
  if (k.includes('ifsc')) return 'vp_ifsc';
  if (k.includes('sortcode') || k === 'sort') return 'vp_sortcode';
  if (k.includes('routing')) return 'vp_routing';
  if (k.includes('micr')) return 'vp_micr';
  if (k.includes('upi')) return 'vp_upi';
  if (k.includes('iban')) return 'vp_iban';
  if (k.includes('swift') || k === 'bic') return 'vp_swift';
  if (k.includes('epic') || k.includes('voter')) return 'vp_voter';
  if (k.includes('licenceno') || k.includes('licenseno') || k === 'licence' || k === 'license' || k === 'dlnumber') return 'vp_licence';
  if (k.includes('vin') || k.includes('chassis')) return 'vp_vin';
  if (k.includes('cardnumber')) return 'vp_card';
  if (k === 'last4') return 'vp_last4';
  if (k.includes('walletaddress') || k === 'wallet') return 'vp_wallet';
  if (k.includes('accountno') || k.includes('accountnumber')) return 'vp_bank_account';
  if (k.includes('account')) return 'vp_account';
  if (k.includes('phone') || k.includes('mobile') || k.includes('tel')) return 'vp_phone';
  if (k.includes('postcode') || k.includes('postal') || k.includes('zip') || k.includes('pincode') || k === 'pin') return 'vp_postcode';
  if (k.includes('plate') || (k.includes('reg') && (k.includes('vehicle') || k.includes('no') || k.includes('mark')))) return 'vp_vehicle_reg';
  if (k.includes('vehiclereg')) return 'vp_vehicle_reg';
  if (k === 'expiry' && type !== 'date') return 'vp_card_expiry';
  if (k.includes('colour') || k.includes('color')) return 'vp_colour';
  if (k.includes('time')) return 'vp_time';
  if (k.includes('year')) return 'vp_year';
  if (k.includes('balance') || k.includes('amount') || k.includes('rate') || k.includes('sum') || k.includes('rent') || k.includes('deposit') || k.includes('cover') || k.includes('premium') || k.includes('price') || k.includes('assured') || k.includes('insured') || k.includes('limit')) return 'vp_money';
  if (NAME_HINTS.some((h) => k.includes(h))) return 'vp_name';
  // Reference / certificate / document numbers.
  if (k.includes('number') || k.includes('no') || k.includes('certificate') || k.endsWith('id') || k.includes('refer') || k.includes('serial')) return 'vp_code';
  if (type === 'textarea') return 'vp_textarea';
  return 'vp_text';
}
