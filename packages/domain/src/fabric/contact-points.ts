// Rich, multi-valued CONTACT POINTS for the address book — the Outlook/Google-Contacts shape:
// a contact can carry MANY labelled emails, phones and postal addresses ("mobile", "work",
// "home"…), enriched over time. Stored structured in the party's `attributes.contact`; the flat
// `emails[]`/`phones[]` columns are a NORMALISED PROJECTION derived from these for blind-index
// de-dup and search. These helpers are pure (no DB) so the dedup/projection rules are unit-tested.

import { normalizeEmail, normalizePhone } from './identity';

/** A single labelled value (an email or a phone). `primary` marks the preferred one. */
export interface ContactPoint {
  /** Free label shown to the user: 'mobile' | 'home' | 'work' | 'main' | 'fax' | 'personal' | 'other' | … */
  label: string;
  value: string;
  primary?: boolean;
}

/** A labelled postal address. Jurisdiction-aware fields (postcode/PIN/ZIP all map to `postcode`). */
export interface PostalAddress {
  label: string; // 'home' | 'work' | 'other' | …
  line1?: string;
  line2?: string;
  city?: string;
  state?: string; // county / state / region
  postcode?: string;
  country?: string;
  primary?: boolean;
}

/** The full structured contact payload kept on a party's `attributes.contact`. All optional so a
 *  contact can start minimal and be enriched. `nameParts` lets us keep the structured name. */
export interface ContactDetails {
  nameParts?: { prefix?: string; first?: string; middle?: string; last?: string; suffix?: string; nickname?: string };
  emails?: ContactPoint[];
  phones?: ContactPoint[];
  addresses?: PostalAddress[];
  websites?: ContactPoint[];
  dates?: ContactPoint[]; // label = 'birthday' | 'anniversary' | … ; value = ISO date
  jobTitle?: string;
  department?: string;
  companyName?: string;
  companyId?: string; // link to the companies golden record
  notes?: string;
}

const s = (v: unknown): string => (v == null ? '' : String(v)).trim();

/** Coerce a list that may be plain strings OR {label,value} into ContactPoints with a default label. */
export function toContactPoints(input: unknown, defaultLabel: string): ContactPoint[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((x): ContactPoint | null => {
      if (typeof x === 'string') { const v = x.trim(); return v ? { label: defaultLabel, value: v } : null; }
      if (x && typeof x === 'object') {
        const value = s((x as ContactPoint).value);
        if (!value) return null;
        return { label: s((x as ContactPoint).label) || defaultLabel, value, primary: Boolean((x as ContactPoint).primary) };
      }
      return null;
    })
    .filter((p): p is ContactPoint => p !== null);
}

/** Clean a contact-point list: trim, drop empties, de-dupe by VALUE (case-insensitive), and ensure
 *  exactly one `primary` (the first marked one, else the first entry). Order is preserved. */
export function dedupePoints(points: ContactPoint[]): ContactPoint[] {
  const seen = new Set<string>();
  const out: ContactPoint[] = [];
  for (const p of points) {
    const value = s(p.value);
    if (!value) continue;
    const k = value.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ label: s(p.label) || 'other', value, ...(p.primary ? { primary: true } : {}) });
  }
  if (out.length) {
    const firstPrimary = out.findIndex((p) => p.primary);
    out.forEach((p, i) => { p.primary = i === (firstPrimary === -1 ? 0 : firstPrimary); if (!p.primary) delete p.primary; });
  }
  return out;
}

/** Union two contact-point lists (keep's first), de-duped by value, preserving labels + a single primary. */
export function mergePointLists(keep: ContactPoint[] | undefined, add: ContactPoint[] | undefined): ContactPoint[] {
  return dedupePoints([...(keep ?? []), ...(add ?? [])]);
}

/** The NORMALISED email projection used by the blind-index de-dup (lowercased, validated). */
export function projectEmails(points: ContactPoint[] | undefined): string[] {
  return [...new Set((points ?? []).map((p) => normalizeEmail(p.value)).filter(Boolean))];
}

/** The NORMALISED phone projection used by the blind-index de-dup (digits + optional leading +). */
export function projectPhones(points: ContactPoint[] | undefined): string[] {
  return [...new Set((points ?? []).map((p) => normalizePhone(p.value)).filter(Boolean))];
}
