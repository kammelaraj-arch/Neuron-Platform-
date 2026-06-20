// TD3 machine-readable-zone (MRZ) parser — the 2×44-char zone at the bottom of every
// passport. Deterministic, no AI: this turns the MRZ (read from a scan/photo, or pasted)
// into structured passport fields the capture form can pre-fill. Pure + unit-tested; the
// server can reuse it once OCR is wired (OCR → MRZ text → this parser → fields to confirm).

export interface Td3 {
  documentType: string; // e.g. 'P'
  issuingCountry: string; // ISO 3-letter
  surname: string;
  givenNames: string;
  passportNumber: string;
  nationality: string;
  dateOfBirth: string; // YYYY-MM-DD
  sex: string; // 'M' | 'F' | 'X'
  dateOfExpiry: string; // YYYY-MM-DD
  /** True when all ICAO check digits validate — a high-confidence read. */
  valid: boolean;
}

const clean = (s: string) => s.replace(/[^A-Z0-9<]/gi, '').toUpperCase();
const strip = (s: string) => s.replace(/<+$/g, '').replace(/</g, ' ').trim();

/** ICAO 9303 check digit over a field (weights 7,3,1; <=0, A-Z=10..35, digits=value). */
function checkDigit(field: string): number {
  const weights = [7, 3, 1];
  let sum = 0;
  for (let i = 0; i < field.length; i++) {
    const c = field[i]!;
    let v = 0;
    if (c >= '0' && c <= '9') v = c.charCodeAt(0) - 48;
    else if (c >= 'A' && c <= 'Z') v = c.charCodeAt(0) - 55; // A=10
    else v = 0; // '<'
    sum += v * weights[i % 3]!;
  }
  return sum % 10;
}

/** Convert a YYMMDD MRZ date to YYYY-MM-DD. `kind` picks the century window. */
function mrzDate(yymmdd: string, kind: 'past' | 'future'): string {
  if (!/^\d{6}$/.test(yymmdd)) return '';
  const yy = Number(yymmdd.slice(0, 2));
  const mm = yymmdd.slice(2, 4);
  const dd = yymmdd.slice(4, 6);
  const nowYY = new Date().getFullYear() % 100;
  const century = kind === 'future' ? 2000 : (yy <= nowYY ? 2000 : 1900);
  return `${century + yy}-${mm}-${dd}`;
}

/**
 * Parse a TD3 MRZ (two 44-char lines, in any whitespace). Returns null if it doesn't look
 * like a TD3 zone. Lenient on check digits — it still returns the fields and reports `valid`.
 */
export function parseTd3(input: string): Td3 | null {
  const lines = input.split(/\r?\n/).map(clean).filter((l) => l.length >= 28);
  // Accept either two clean lines, or one 88-char blob.
  let l1: string | undefined;
  let l2: string | undefined;
  if (lines.length >= 2) { [l1, l2] = [lines[0], lines[1]]; }
  else if (lines.length === 1 && lines[0]!.length >= 80) { l1 = lines[0]!.slice(0, 44); l2 = lines[0]!.slice(44, 88); }
  if (!l1 || !l2) return null;
  l1 = l1.padEnd(44, '<').slice(0, 44);
  l2 = l2.padEnd(44, '<').slice(0, 44);
  if (l1[0] !== 'P') return null; // passports are document type 'P'

  const issuingCountry = strip(l1.slice(2, 5));
  const names = l1.slice(5);
  const [surnamePart, givenPart = ''] = names.split('<<');
  const surname = strip(surnamePart ?? '');
  const givenNames = strip(givenPart);

  const passportRaw = l2.slice(0, 9);
  const passportNumber = strip(passportRaw);
  const passportCheck = l2[9]!;
  const nationality = strip(l2.slice(10, 13));
  const dobRaw = l2.slice(13, 19);
  const dobCheck = l2[19]!;
  const sex = l2[20] === '<' ? '' : l2[20]!;
  const expRaw = l2.slice(21, 27);
  const expCheck = l2[27]!;

  const valid =
    String(checkDigit(passportRaw)) === passportCheck &&
    String(checkDigit(dobRaw)) === dobCheck &&
    String(checkDigit(expRaw)) === expCheck;

  return {
    documentType: 'P',
    issuingCountry,
    surname,
    givenNames,
    passportNumber,
    nationality,
    dateOfBirth: mrzDate(dobRaw, 'past'),
    sex,
    dateOfExpiry: mrzDate(expRaw, 'future'),
    valid,
  };
}
