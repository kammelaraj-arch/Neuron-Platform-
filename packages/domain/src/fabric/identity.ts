// Identity & de-duplication helpers (pure).
//
//  • Account reference — a stable, human-readable INTERNAL reference for an account
//    (`ANV-XXXXXXXXXX`), distinct from the opaque primary-key id.
//  • Country-specific profile id — a per-person, per-country reference (`IN-XXXXXXXX`,
//    `UK-…`, `US-…`); unique WITHIN that country cell.
//  • Duplicate-person prevention — a blind index over a person's strong identifiers
//    (national IDs / passport / licence). We never store the plaintext id for matching;
//    the caller HMACs the normalized value (region-scoped) and we enforce uniqueness on the
//    resulting key per country, so two profiles in one country can't claim the same national
//    ID. A softer name+DOB key powers a non-blocking "possible duplicate" warning.

import type { RegionCode } from '@anvaya/contracts';

const HEX = (bytesHex: string) => bytesHex.toUpperCase();

/** A random uppercase-hex token of `bytes` length (10 hex chars by default). */
function token(bytes: number): string {
  // Browser/Node both expose globalThis.crypto.getRandomValues; fall back to Math.random.
  const arr = new Uint8Array(bytes);
  const g = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => void } }).crypto;
  if (g?.getRandomValues) g.getRandomValues(arr);
  else for (let i = 0; i < bytes; i += 1) arr[i] = Math.floor(Math.random() * 256);
  return HEX(Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join(''));
}

/** Internal account reference, e.g. `ANV-1A2B3C4D5E`. Stable, shown to the user/support. */
export function accountReference(): string {
  return `ANV-${token(5)}`;
}

/** Country-specific profile id, e.g. `UK-1A2B3C4D`. Unique within the country cell. */
export function profileReference(region: RegionCode): string {
  return `${region}-${token(4)}`;
}

/** Normalize an identifier for matching: uppercase, strip everything but A–Z/0–9. */
export function normalizeIdentifier(value: string): string {
  return (value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** A strong identifier extracted from a record, ready to be blind-indexed. */
export interface IdentityClaim {
  /** Stable identifier class (e.g. 'aadhaar', 'pan', 'ni', 'ssn', 'passport'). */
  kind: string;
  /** Human label for messages (e.g. 'Aadhaar', 'National Insurance number'). */
  label: string;
  /** Normalized value (no plaintext is persisted — only its blind index). */
  value: string;
}

// Which record types carry which strong identifiers, and where in the captured data they sit.
// One record type can expose several (India's national_id holds Aadhaar AND PAN).
const IDENTITY_FIELDS: Record<string, Array<{ key: string; kind: string; label: string }>> = {
  passport: [{ key: 'passportNo', kind: 'passport', label: 'passport number' }],
  driving_licence: [{ key: 'licenceNo', kind: 'driving_licence', label: 'driving licence number' }],
  aadhaar: [{ key: 'aadhaarNumber', kind: 'aadhaar', label: 'Aadhaar' }],
  pan: [{ key: 'panNumber', kind: 'pan', label: 'PAN' }],
  voter_id: [{ key: 'epicNumber', kind: 'voter_id', label: 'Voter ID' }],
  ni_number: [{ key: 'niNumber', kind: 'ni', label: 'National Insurance number' }],
  ssn: [{ key: 'ssn', kind: 'ssn', label: 'SSN' }],
  oci: [{ key: 'ociNumber', kind: 'oci', label: 'OCI number' }],
  national_id: [
    { key: 'aadhaar', kind: 'aadhaar', label: 'Aadhaar' },
    { key: 'pan', kind: 'pan', label: 'PAN' },
    { key: 'niNumber', kind: 'ni', label: 'National Insurance number' },
    { key: 'ssn', kind: 'ssn', label: 'SSN' },
  ],
};

/** Extract the strong identifiers a record carries (by its type + captured data). */
export function extractIdentities(type: string, data: Record<string, unknown> | undefined): IdentityClaim[] {
  const defs = IDENTITY_FIELDS[type];
  if (!defs || !data) return [];
  const out: IdentityClaim[] = [];
  for (const d of defs) {
    const raw = data[d.key];
    const value = typeof raw === 'string' ? normalizeIdentifier(raw) : '';
    if (value.length >= 4) out.push({ kind: d.kind, label: d.label, value });
  }
  return out;
}

/** A soft (non-blocking) duplicate key from a person's name + date of birth, or null when
 *  there isn't enough to compare. Used only to WARN of a possible duplicate. */
export function nameDobKey(name: string | undefined, dob: string | undefined): string | null {
  const n = (name ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
  const d = (dob ?? '').trim();
  if (!n || !d) return null;
  return `${n}|${d}`;
}

/** Normalise an email for de-dup matching: trim + lowercase. Returns '' when not a plausible email. */
export function normalizeEmail(value: string | undefined): string {
  const v = (value ?? '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : '';
}

/** Normalise a phone for de-dup matching: keep a leading +, strip all other non-digits. Returns ''
 *  when too short to be a real number. */
export function normalizePhone(value: string | undefined): string {
  const raw = (value ?? '').trim();
  const plus = raw.startsWith('+') ? '+' : '';
  const digits = raw.replace(/[^0-9]/g, '');
  return digits.length >= 7 ? `${plus}${digits}` : '';
}

/** Normalise a web/email domain for company de-dup: lowercase host, strip scheme/path/www. */
export function normalizeDomain(value: string | undefined): string {
  let v = (value ?? '').trim().toLowerCase();
  if (!v) return '';
  v = v.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  if (v.includes('@')) v = v.split('@')[1] ?? '';
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(v) ? v : '';
}
