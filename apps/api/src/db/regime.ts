// Data-protection regime(s) per jurisdiction — the values stored in the `compliance` column
// (one or more). Single source so records and persons stamp the same regime for a country.
const REGIME: Record<string, string> = { IN: 'DPDP', UK: 'UK-GDPR', US: 'CCPA' };

/** The privacy regime(s) a row in the given jurisdiction falls under. */
export function regimesFor(region: string): string[] {
  return [REGIME[region] ?? 'GDPR'];
}
