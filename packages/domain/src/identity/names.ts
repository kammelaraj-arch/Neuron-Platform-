// Name resolution — pick the right name for a viewer, from the many a person holds.
//
// One golden person, many names (legal/professional/nickname/...), each tagged with the
// audience that uses it. Resolution = "what should THIS viewer call them?" — the same
// context-driven shape as the access engine. Pure, server-side, testable.

import type { NameKind, NameViewerContext, PersonName } from '@anvaya/contracts';

/** Only names in use now (drops historic, e.g. a maiden name after marriage). */
export function currentNames(names: readonly PersonName[]): PersonName[] {
  return names.filter((n) => n.temporal === 'current');
}

/** All other names a person is known by, for an "Also known as" display. */
export function alsoKnownAs(names: readonly PersonName[], excludeId?: string): PersonName[] {
  return currentNames(names).filter((n) => n.id !== excludeId);
}

/** The default name — the primary, else a preferred, else the first current name. */
export function primaryName(names: readonly PersonName[]): PersonName | undefined {
  const current = currentNames(names);
  return (
    current.find((n) => n.isPrimary) ??
    current.find((n) => n.kind === 'preferred') ??
    current[0]
  );
}

// Audience → which name kinds suit it, best first. Resolution prefers the audience's own
// scope, then these kinds, before falling back to the primary name.
const AUDIENCE_KIND_PREFERENCE: Record<string, NameKind[]> = {
  official: ['legal', 'professional'],
  work: ['professional', 'preferred', 'legal'],
  friends: ['nickname', 'preferred'],
  family: ['nickname', 'preferred'],
  circle: ['nickname', 'preferred'],
  everyone: ['preferred', 'professional'],
};

/**
 * The name to show `viewer`. Resolution order:
 *   1. a current name scoped to the viewer's exact circle, then
 *   2. a current name scoped to the viewer's audience, then
 *   3. by the audience's preferred kinds, then
 *   4. the primary name.
 * Within ties, a name whose locale matches the viewer's wins (right script).
 */
export function resolveNameFor(
  names: readonly PersonName[],
  viewer: NameViewerContext,
): PersonName | undefined {
  const current = currentNames(names);
  if (current.length === 0) return undefined;

  const localeFirst = (list: PersonName[]): PersonName | undefined => {
    if (viewer.locale) {
      const match = list.find((n) => n.locale === viewer.locale);
      if (match) return match;
    }
    return list[0];
  };

  // 1. Exact circle scope.
  if (viewer.circleId) {
    const inCircle = current.filter((n) => n.circleId === viewer.circleId);
    const hit = localeFirst(inCircle);
    if (hit) return hit;
  }

  // 2. Same audience scope.
  const sameAudience = current.filter((n) => n.audienceScope === viewer.audience);
  const audienceHit = localeFirst(sameAudience);
  if (audienceHit) return audienceHit;

  // 3. Preferred kinds for this audience.
  for (const kind of AUDIENCE_KIND_PREFERENCE[viewer.audience] ?? []) {
    const byKind = current.filter((n) => n.kind === kind);
    const kindHit = localeFirst(byKind);
    if (kindHit) return kindHit;
  }

  // 4. Fall back to the primary name.
  return primaryName(current);
}
