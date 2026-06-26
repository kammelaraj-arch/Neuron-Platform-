// Duplicate merge — pure survivorship decision for folding two Person records into one golden
// record. The merge is REVERSIBLE: the merged record is archived (soft), never deleted, so it can
// be un-merged. Principle 0: two ACCOUNTS can never be silently merged — that needs explicit
// account resolution first. Pure + tested.

import { IAL_RANK, type IdentityAssuranceLevel } from '@anvaya/contracts';
import { unionContactPoints, pickGoldenKind } from '../fabric/contacts';

export interface MergeParty {
  id: string;
  personKind: string; // 'member' | 'external'
  hasAccount: boolean;
  assuranceLevel: IdentityAssuranceLevel;
  emails?: string[] | null;
  phones?: string[] | null;
}

export interface MergePlan {
  survivorId: string;
  mergedId: string;
  personKind: string;
  emails: string[];
  phones: string[];
  reason: string;
}

/** Pick which record survives. Account > higher assurance > member kind > first. */
export function chooseSurvivor(a: MergeParty, b: MergeParty): { survivor: MergeParty; merged: MergeParty; reason: string } {
  if (a.hasAccount && b.hasAccount) {
    throw new Error('Cannot merge two accounts — resolve the duplicate login first (Principle 0)');
  }
  if (a.hasAccount !== b.hasAccount) {
    const survivor = a.hasAccount ? a : b;
    return { survivor, merged: survivor === a ? b : a, reason: 'has account' };
  }
  const ra = IAL_RANK[a.assuranceLevel] ?? 0;
  const rb = IAL_RANK[b.assuranceLevel] ?? 0;
  if (ra !== rb) {
    const survivor = ra > rb ? a : b;
    return { survivor, merged: survivor === a ? b : a, reason: 'higher assurance' };
  }
  const aMember = a.personKind === 'member';
  const bMember = b.personKind === 'member';
  if (aMember !== bMember) {
    const survivor = aMember ? a : b;
    return { survivor, merged: survivor === a ? b : a, reason: 'member identity' };
  }
  return { survivor: a, merged: b, reason: 'default (first)' };
}

/** Build the merge plan: survivor + unioned contact points + golden kind. Throws if both have
 *  accounts. The caller archives `mergedId` (reversible) and re-points its keys/edges onto survivor. */
export function mergePlan(a: MergeParty, b: MergeParty): MergePlan {
  if (a.id === b.id) throw new Error('Cannot merge a record into itself');
  const { survivor, merged, reason } = chooseSurvivor(a, b);
  const { emails, phones } = unionContactPoints(survivor, merged);
  return {
    survivorId: survivor.id,
    mergedId: merged.id,
    personKind: pickGoldenKind(survivor.personKind, merged.personKind),
    emails,
    phones,
    reason,
  };
}
