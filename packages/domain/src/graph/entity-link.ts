// Entity linker — match incoming items to the entities they concern.
//
// Build an identifier index from people (their names + emails + phones) and organisations
// (their sending domains + emails), then link each item by its from/to addresses and
// sender/mentioned names. One item can produce several links (a bank statement → the bank
// AND the account holder). Pure, server-side, testable — the engine behind the 360° view.

import type {
  EntityIdentifier,
  EntityLink,
  EntityRef,
  IngestedItem,
  PersonName,
} from '@anvaya/contracts';

// --- Normalisation ---
export function normEmail(v: string): string {
  return v.trim().toLowerCase();
}
export function normPhone(v: string): string {
  // Keep a leading +, strip everything else non-digit.
  const t = v.trim();
  const plus = t.startsWith('+') ? '+' : '';
  return plus + t.replace(/[^0-9]/g, '');
}
export function domainOf(email: string): string | undefined {
  const at = normEmail(email).lastIndexOf('@');
  return at >= 0 ? normEmail(email).slice(at + 1) : undefined;
}
function normName(v: string): string {
  return v.trim().toLowerCase().replace(/\s+/g, ' ');
}

// Confidence by match strength.
const CONFIDENCE = { address: 0.99, domain: 0.7, name: 0.6, mention: 0.4 } as const;

/** Turn a person's PersonName set into `name` identifiers for the index. */
export function nameIdentifiers(personId: string, names: readonly PersonName[]): EntityIdentifier[] {
  return names
    .filter((n) => n.temporal === 'current')
    .map((n) => ({ entity: { kind: 'person', id: personId }, kind: 'name', value: n.value }));
}

/** Fast lookup over identifiers, normalised per kind. */
export interface IdentifierIndex {
  byEmail: Map<string, EntityRef[]>;
  byPhone: Map<string, EntityRef[]>;
  byDomain: Map<string, EntityRef[]>;
  byName: Map<string, EntityRef[]>;
}

function push(map: Map<string, EntityRef[]>, key: string, ref: EntityRef): void {
  const list = map.get(key);
  if (list) {
    if (!list.some((r) => r.kind === ref.kind && r.id === ref.id)) list.push(ref);
  } else {
    map.set(key, [ref]);
  }
}

export function buildIdentifierIndex(identifiers: readonly EntityIdentifier[]): IdentifierIndex {
  const index: IdentifierIndex = { byEmail: new Map(), byPhone: new Map(), byDomain: new Map(), byName: new Map() };
  for (const id of identifiers) {
    switch (id.kind) {
      case 'email':
        push(index.byEmail, normEmail(id.value), id.entity);
        break;
      case 'phone':
        push(index.byPhone, normPhone(id.value), id.entity);
        break;
      case 'domain':
        push(index.byDomain, normEmail(id.value), id.entity);
        break;
      case 'name':
        push(index.byName, normName(id.value), id.entity);
        break;
      default:
        break;
    }
  }
  return index;
}

function addLinks(
  out: EntityLink[],
  seen: Set<string>,
  refs: EntityRef[] | undefined,
  itemId: string,
  via: EntityLink['via'],
  confidence: number,
  matchedValue: string,
): void {
  if (!refs) return;
  for (const entity of refs) {
    const key = `${entity.kind}:${entity.id}:${via}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ itemId, entity, via, confidence, matchedValue });
  }
}

/**
 * Link one item to every entity it concerns. Address matches (exact email/phone) are
 * strongest, then sender domain (→ organisation), then sender-name match, then a name
 * mentioned in the text. De-duplicated per (entity, via).
 */
export function linkItem(item: IngestedItem, index: IdentifierIndex): EntityLink[] {
  const out: EntityLink[] = [];
  const seen = new Set<string>();

  const addr = (value: string | undefined, via: EntityLink['via']) => {
    if (!value) return;
    const isPhone = !value.includes('@');
    const norm = isPhone ? normPhone(value) : normEmail(value);
    addLinks(out, seen, (isPhone ? index.byPhone : index.byEmail).get(norm), item.id, via, CONFIDENCE.address, norm);
    if (!isPhone) {
      const dom = domainOf(value);
      if (dom) addLinks(out, seen, index.byDomain.get(dom), item.id, 'from_domain', CONFIDENCE.domain, dom);
    }
  };

  addr(item.fromAddress, 'from_address');
  for (const to of item.toAddresses ?? []) addr(to, 'to_address');

  if (item.fromName) {
    addLinks(out, seen, index.byName.get(normName(item.fromName)), item.id, 'name_match', CONFIDENCE.name, normName(item.fromName));
  }

  // Mentions: any indexed name appearing in subject/text.
  const hay = `${item.subject ?? ''} ${item.text ?? ''}`.toLowerCase();
  if (hay.trim()) {
    for (const [name, refs] of index.byName) {
      if (name.length >= 3 && hay.includes(name)) {
        addLinks(out, seen, refs, item.id, 'mention', CONFIDENCE.mention, name);
      }
    }
  }

  return out.sort((a, b) => b.confidence - a.confidence);
}

/** All items linked to a given entity (the 360° view query). */
export function itemsForEntity(links: readonly EntityLink[], entity: EntityRef): EntityLink[] {
  return links.filter((l) => l.entity.kind === entity.kind && l.entity.id === entity.id);
}
