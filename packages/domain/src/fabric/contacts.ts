// Pure helpers for the Contact Sync & Golden-Records capability — the de-dup/merge DECISIONS,
// separated from the DB orchestration so they're unit-tested. (The blind-index key lookups live in
// the service; these decide grouping and how two records fold into one golden record.)

/** Normalise a person/company name for soft-duplicate grouping: lowercase, trim, collapse spaces. */
export function contactNameKey(name: string | null | undefined): string {
  return (name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Union two records' contact points into one ordered, de-duplicated set (keep's first). */
export function unionContactPoints(
  keep: { emails?: string[] | null; phones?: string[] | null },
  merge: { emails?: string[] | null; phones?: string[] | null },
): { emails: string[]; phones: string[] } {
  const uniq = (xs: Array<string | undefined | null>) => [...new Set(xs.map((x) => (x ?? '').trim()).filter(Boolean))];
  return {
    emails: uniq([...(keep.emails ?? []), ...(merge.emails ?? [])]),
    phones: uniq([...(keep.phones ?? []), ...(merge.phones ?? [])]),
  };
}

/** The golden record keeps the MEMBER identity if either side is a family member. */
export function pickGoldenKind(keepKind: string, mergeKind: string): string {
  return keepKind === 'member' || mergeKind === 'member' ? 'member' : keepKind;
}

/** Group people by normalised name; return only groups with 2+ members (soft duplicates to review). */
export function groupDuplicates<T extends { id: string; displayName?: string | null }>(people: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const p of people) {
    const key = contactNameKey(p.displayName);
    if (!key) continue;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(p);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}
