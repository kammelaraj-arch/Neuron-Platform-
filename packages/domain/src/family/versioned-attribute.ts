// Versioned attributes — the name-change-on-marriage pattern.
//
// When a person's attribute changes due to a life event (e.g. surname on marriage),
// the Person golden record is NOT duplicated and the old value is NOT destroyed: the
// prior value is marked `Classification.temporal = 'historic'` and a new value is
// added as `temporal = 'current'`, each carrying its own `Provenance` (e.g. the
// marriage certificate). Reading "the current name" = the single current version;
// the full history remains for audit / as-of queries.
//
// Pure functions; no business data. Generic over the value type.

import type { Classification, Provenance } from '@anvaya/contracts';

/** One version of an attribute value, tagged current/historic via its classification. */
export interface AttributeVersion<T> {
  value: T;
  classification: Classification;
  provenance: Provenance;
}

/** Is this version the current one? */
export function isCurrent<T>(v: AttributeVersion<T>): boolean {
  return v.classification.temporal === 'current';
}

/** The single current version among a history, if any. */
export function currentVersion<T>(history: readonly AttributeVersion<T>[]): AttributeVersion<T> | undefined {
  return history.find(isCurrent);
}

/** Just the historic versions (e.g. maiden name after a name change). */
export function historicVersions<T>(history: readonly AttributeVersion<T>[]): AttributeVersion<T>[] {
  return history.filter((v) => !isCurrent(v));
}

/**
 * Apply a value change: retire every current version to `historic` and append the
 * new value as `current`. Returns a NEW history array (input untouched). The new
 * version inherits the classification of the prior current version (so security
 * level/scope/retention are preserved) unless overridden.
 *
 * This guarantees the invariant: at most one `current` version after a change.
 */
export function applyChange<T>(
  history: readonly AttributeVersion<T>[],
  next: { value: T; provenance: Provenance; classification?: Classification },
): AttributeVersion<T>[] {
  const retired = history.map((v) =>
    isCurrent(v) ? { ...v, classification: { ...v.classification, temporal: 'historic' as const } } : v,
  );
  const prior = currentVersion(history);
  const classification: Classification | undefined = next.classification ?? prior?.classification;
  if (!classification) {
    throw new Error('applyChange: a classification is required (no prior current version to inherit from)');
  }
  const created: AttributeVersion<T> = {
    value: next.value,
    classification: { ...classification, temporal: 'current' },
    provenance: next.provenance,
  };
  return [...retired, created];
}
