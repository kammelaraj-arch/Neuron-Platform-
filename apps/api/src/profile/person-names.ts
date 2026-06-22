// Encrypted person names. The persons table keeps name columns for legacy/plaintext rows, but
// once migrated they are sealed at rest in `names_enc` (under the PERSON's own key, like the rest
// of their profile) and the plaintext columns are scrubbed. Backward-compatible: an un-migrated
// row reads from the plaintext columns and is sealed on its next save.

import type { EnvelopeEnvelope, RegionCode } from '@anvaya/contracts';
import type { KeyService } from '../crypto/key.service';
import type { EncryptionService } from '../crypto/encryption.service';

export interface PersonNames {
  displayName: string | null;
  legalFirstName: string | null;
  surname: string | null;
  maritalName: string | null;
}

interface PersonRow extends PersonNames {
  id: string;
  region: string;
  namesEnc?: unknown;
}

const aad = (id: string, region: string) => `person-names:${id}:${region}`;

/** Decrypt a person's names, falling back to the plaintext columns for un-migrated rows. */
export async function revealPersonNames(keys: KeyService, person: PersonRow): Promise<PersonNames> {
  if (person.namesEnc) {
    try {
      const v = await keys.openJson<Partial<PersonNames>>(person.namesEnc as EnvelopeEnvelope, person.region as RegionCode, aad(person.id, person.region));
      return {
        displayName: v.displayName ?? null,
        legalFirstName: v.legalFirstName ?? null,
        surname: v.surname ?? null,
        maritalName: v.maritalName ?? null,
      };
    } catch { /* fall through to plaintext */ }
  }
  return {
    displayName: person.displayName ?? null,
    legalFirstName: person.legalFirstName ?? null,
    surname: person.surname ?? null,
    maritalName: person.maritalName ?? null,
  };
}

/** Column values for an INSERT/UPDATE that stores the names SEALED (plaintext scrubbed). */
export async function sealedPersonNameColumns(keys: KeyService, region: RegionCode, personId: string, names: PersonNames) {
  const namesEnc = await keys.sealJson(names, region, { scope: 'person', id: personId }, aad(personId, region)) as unknown;
  return { displayName: null, legalFirstName: null, surname: null, maritalName: null, namesEnc };
}

/** A best-effort display string from a set of names (for labels). */
export function nameString(n: PersonNames): string {
  return (n.displayName ?? `${n.legalFirstName ?? ''} ${n.surname ?? ''}`.trim()) || '';
}

/** A region-keyed blind-index token of a name, for the knowledge graph (which stores NO plaintext
 *  PII). Lets future identity/relationship queries match on identity without revealing the name. */
export function graphNameToken(crypto: EncryptionService, region: RegionCode, name: string | null | undefined): string {
  const n = (name ?? '').trim().toLowerCase();
  return n ? crypto.blindIndex(region, `name:${n}`) : '';
}
