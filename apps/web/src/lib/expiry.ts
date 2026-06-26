// Expiry & renewal detection — the first piece of "family intelligence". Scans the family's
// records for expiry/renewal dates (passport, driving licence, visa, MOT, insurance, cards, …)
// and surfaces what's expired or coming due, so nothing lapses unnoticed. Pure + framework-free
// so it can be unit-tested and reused (dashboard, reminders, reports).

export interface ExpiryRecordLike {
  id: string;
  title?: string;
  type?: string;
  category?: string;
  data?: Record<string, unknown> | null;
  /** The family member this document is filed against (null when it's a shared/your record). */
  personId?: string | null;
}

export type ExpiryStatus = 'expired' | 'critical' | 'soon' | 'upcoming';

export interface ExpiryItem {
  id: string;
  title: string;
  type: string;
  category: string;
  date: Date;
  iso: string; // YYYY-MM-DD
  daysLeft: number; // negative when already expired
  status: ExpiryStatus;
  fieldKey: string;
  personId?: string; // the family member this document belongs to, when filed against one
}

// Field keys (across record types) that carry an expiry / end / renewal / reminder date.
// `reminderDate` is the UNIVERSAL field captured on any record so even types without a built-in
// expiry can drive an alert.
export const EXPIRY_KEYS = ['dateOfExpiry', 'expiryDate', 'expirationDate', 'expiry', 'validTo', 'validUntil', 'endDate', 'renewal', 'dueDate', 'reminderDate'];

const MS_DAY = 86_400_000;

/** Parse the date strings our controls store: ISO YYYY-MM-DD, MM/YY or MM/YYYY (card style),
 *  or anything Date.parse understands. Returns null if not a usable date. */
export function parseExpiryDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (!v) return null;
  // ISO date (most fields)
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (m) return new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  // MM/YY or MM/YYYY (e.g. card expiry) → last day of that month
  m = /^(\d{1,2})\/(\d{2}|\d{4})$/.exec(v);
  if (m) {
    const month = +m[1]!;
    const year = m[2]!.length === 2 ? 2000 + +m[2]! : +m[2]!;
    if (month >= 1 && month <= 12) return new Date(Date.UTC(year, month, 0)); // day 0 of next month = last day
  }
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t);
}

function classify(daysLeft: number): ExpiryStatus {
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= 30) return 'critical';
  if (daysLeft <= 90) return 'soon';
  return 'upcoming';
}

/** The earliest expiry/renewal date found in a record's data (and the field it came from). */
export function recordExpiry(rec: ExpiryRecordLike): { date: Date; fieldKey: string } | null {
  const data = rec.data ?? {};
  let best: { date: Date; fieldKey: string } | null = null;
  for (const key of EXPIRY_KEYS) {
    const d = parseExpiryDate(data[key]);
    if (d && (!best || d < best.date)) best = { date: d, fieldKey: key };
  }
  return best;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Expiry digest: every record with a date, classified and sorted soonest-first. Pass
 * `withinDays` to limit to items due within that window (plus anything already expired) —
 * the dashboard uses 365; a full report can pass Infinity.
 */
export function expiryItems(records: ExpiryRecordLike[], now: number = Date.now(), withinDays = 365): ExpiryItem[] {
  const todayUtc = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  const out: ExpiryItem[] = [];
  for (const rec of records) {
    const found = recordExpiry(rec);
    if (!found) continue;
    const daysLeft = Math.round((Date.UTC(found.date.getUTCFullYear(), found.date.getUTCMonth(), found.date.getUTCDate()) - todayUtc) / MS_DAY);
    if (daysLeft > withinDays) continue;
    out.push({
      id: rec.id,
      title: rec.title || rec.type || 'Record',
      type: rec.type ?? '',
      category: rec.category ?? '',
      date: found.date,
      iso: iso(found.date),
      daysLeft,
      status: classify(daysLeft),
      fieldKey: found.fieldKey,
      ...(rec.personId ? { personId: rec.personId } : {}),
    });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Short human label for how long is left (or how long ago it expired). */
export function expiryLabel(item: ExpiryItem): string {
  const d = item.daysLeft;
  if (d < 0) {
    const a = Math.abs(d);
    return a >= 365 ? `expired ${Math.floor(a / 365)}y ago` : a >= 30 ? `expired ${Math.floor(a / 30)}mo ago` : `expired ${a}d ago`;
  }
  if (d === 0) return 'expires today';
  if (d < 30) return `in ${d} day${d === 1 ? '' : 's'}`;
  if (d < 365) return `in ${Math.round(d / 30)} month${Math.round(d / 30) === 1 ? '' : 's'}`;
  return `in ${Math.floor(d / 365)} year${Math.floor(d / 365) === 1 ? '' : 's'}`;
}
