// Mandatory per-field validation: EVERY catalogued field carries a regex. Specific patterns
// are used for recognised kinds (passport no., PAN, Aadhaar, NI, SSN, dates, money, …) and a
// safe generic pattern covers everything else, so no field is ever left without validation.
// Shared by the entity catalog (info-catalog) and the capture form (record-contracts) so the
// model and the form validate identically — one source of truth.

import type { RecordField } from './record-fields';

export interface FieldRegex { id: string; pattern: string; title: string }

const NAMED = {
  date: { pattern: '^\\d{4}-\\d{2}-\\d{2}$', title: 'Date (YYYY-MM-DD)' },
  email: { pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$', title: 'Email address' },
  passport: { pattern: '^[A-Za-z0-9]{6,9}$', title: 'Passport number' },
  pan: { pattern: '^[A-Z]{5}[0-9]{4}[A-Z]$', title: 'PAN (AAAAA9999A)' },
  aadhaar: { pattern: '^\\d{4}\\s?\\d{4}\\s?\\d{4}$', title: 'Aadhaar (12 digits)' },
  ni: { pattern: '^[A-Za-z]{2}\\d{6}[A-Da-d]$', title: 'NI number' },
  ssn: { pattern: '^\\d{3}-?\\d{2}-?\\d{4}$', title: 'SSN (9 digits)' },
  ifsc: { pattern: '^[A-Z]{4}0[A-Z0-9]{6}$', title: 'IFSC code' },
  sortcode: { pattern: '^\\d{2}-?\\d{2}-?\\d{2}$', title: 'Sort code' },
  account: { pattern: '^[A-Za-z0-9-]{1,34}$', title: 'Account number' },
  mrz: { pattern: '^[A-Z0-9<\\s]{0,200}$', title: 'Machine-readable zone' },
  reg: { pattern: '^[A-Za-z0-9 -]{1,20}$', title: 'Registration mark' },
  vin: { pattern: '^[A-HJ-NPR-Za-hj-npr-z0-9]{11,17}$', title: 'VIN / chassis' },
  money: { pattern: '^[0-9][0-9.,]*$', title: 'Amount' },
  phone: { pattern: '^[+]?[0-9 ()-]{6,20}$', title: 'Phone number' },
  postcode: { pattern: '^[A-Za-z0-9 -]{3,10}$', title: 'Postal / ZIP / PIN code' },
  text: { pattern: '^[\\s\\S]{0,256}$', title: 'Text (max 256)' },
  textarea: { pattern: '^[\\s\\S]{0,2000}$', title: 'Long text (max 2000)' },
} as const;

type NamedKind = keyof typeof NAMED;

function keyKind(key: string): NamedKind | null {
  const k = key.toLowerCase();
  if (k.includes('email')) return 'email';
  if (k.includes('mrz')) return 'mrz';
  if (k === 'pan') return 'pan';
  if (k.includes('aadhaar')) return 'aadhaar';
  if (k.includes('passportno') || k === 'passport') return 'passport';
  if (k.includes('ninumber') || k === 'ni' || k === 'nino') return 'ni';
  if (k.includes('ssn') || (k.includes('social') && k.includes('security'))) return 'ssn';
  if (k.includes('ifsc')) return 'ifsc';
  if (k.includes('sortcode') || k === 'sort') return 'sortcode';
  if (k.includes('vin') || k.includes('chassis')) return 'vin';
  if (k.includes('account')) return 'account';
  if (k.includes('phone') || k.includes('mobile') || k.includes('tel')) return 'phone';
  if (k.includes('postcode') || k.includes('postal') || k.includes('zip') || k.includes('pincode') || k === 'pin') return 'postcode';
  if (k.includes('vehicle') || k.includes('reg')) return 'reg';
  if (k.includes('balance') || k.includes('amount') || k.includes('rate') || k.includes('sum') || k.includes('rent') || k.includes('deposit') || k.includes('cover') || k.includes('premium') || k.includes('price') || k.includes('assured') || k.includes('insured')) return 'money';
  return null;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The mandatory regex for a field. Date → ISO date; select → an enum of its options;
 *  recognised kinds → their pattern; everything else → a safe generic text pattern. */
export function fieldRegex(rf: RecordField): FieldRegex {
  if (rf.type === 'date') return { id: 'vp_date', ...NAMED.date };
  if (rf.type === 'email') return { id: 'vp_email', ...NAMED.email };
  if (rf.type === 'phone') return { id: 'vp_phone', ...NAMED.phone };
  if (rf.type === 'image') return { id: 'vp_text', ...NAMED.text };
  if (rf.type === 'address') return { id: 'vp_textarea', ...NAMED.textarea };
  if (rf.type === 'select' && rf.options?.length) {
    return { id: `vp_enum_${rf.key}`, pattern: `^(${rf.options.map(esc).join('|')})$`, title: 'One of the listed options' };
  }
  if (rf.type === 'textarea') {
    const kind = keyKind(rf.key);
    return kind ? { id: `vp_${kind}`, ...NAMED[kind] } : { id: 'vp_textarea', ...NAMED.textarea };
  }
  const kind = keyKind(rf.key) ?? 'text';
  return { id: `vp_${kind}`, ...NAMED[kind] };
}
