// Kinship derivation engine — compute the DISPLAY label between two people by traversing the
// atomic relationship edges. Labels are never stored ("wife", "father-in-law", "mama" are all
// derived), so they stay correct as edges open/close (marriage, divorce, second marriage).
//
// Supports deep, multi-hop, SIDE- and GENDER-aware Indian kinship (paternal vs maternal,
// dada/nana, chacha/mama, bhatija/bhanja…) by recording the gender of each node along the
// shortest path and mapping the move sequence to a named term, with a compositional English
// fallback ("father's brother's wife") so a label is ALWAYS produced. Pure + tested.

import { Gender, RelationshipType, type RelationshipEdge } from '@anvaya/contracts';
import { expandEdge } from './relationship-edges';

/** One traversal hop: how the arrived node relates to the previous one, + its gender. */
type Move = 'parent' | 'child' | 'spouse' | 'sibling' | 'stepparent' | 'stepchild';
interface Step {
  move: Move;
  gender: Gender;
  personId: string;
}

export interface KinshipResult {
  /** Best English label, e.g. "uncle (paternal)", "father-in-law", "cousin". */
  label: string;
  /** Romanised Indian (Hindi) term where one is well-defined (best-effort). */
  hindi?: string;
  /** Always-correct compositional descriptor, e.g. "father's brother's wife". */
  generic: string;
  /** The move sequence from viewer → target (graph distance = length). */
  path: Move[];
  degree: number;
}

const MOVE_BY_TYPE: Partial<Record<RelationshipType, Move>> = {
  [RelationshipType.parent_of]: 'child', // I am parent_of → the other is my child
  [RelationshipType.child_of]: 'parent',
  [RelationshipType.spouse_of]: 'spouse',
  [RelationshipType.partner_of]: 'spouse',
  [RelationshipType.sibling_of]: 'sibling',
  [RelationshipType.step_parent_of]: 'stepchild',
  [RelationshipType.step_child_of]: 'stepparent',
};

const FORMER_STATUSES = new Set(['divorced', 'widowed']);

function edgeActive(e: RelationshipEdge, asOf: number, includeFormer: boolean): boolean {
  if (includeFormer) return true; // historical view: ignore that the tie has ended
  if (e.validTo != null && asOf >= e.validTo) return false;
  if (e.status && FORMER_STATUSES.has(e.status)) return false;
  return true;
}

function g(male: string, female: string, neutral: string, gender: Gender): string {
  return gender === Gender.male ? male : gender === Gender.female ? female : neutral;
}

/** Gendered noun for a single hop, for the compositional fallback. */
function noun(move: Move, gender: Gender): string {
  switch (move) {
    case 'parent':
      return g('father', 'mother', 'parent', gender);
    case 'child':
      return g('son', 'daughter', 'child', gender);
    case 'spouse':
      return g('husband', 'wife', 'spouse', gender);
    case 'sibling':
      return g('brother', 'sister', 'sibling', gender);
    case 'stepparent':
      return g('step-father', 'step-mother', 'step-parent', gender);
    case 'stepchild':
      return g('step-son', 'step-daughter', 'step-child', gender);
  }
}

/** Named term for a known move-signature, using the genders along the path. */
function namedLabel(steps: Step[]): { label: string; hindi?: string } | null {
  const moves = steps.map((s) => s.move);
  const key = moves.join('-');
  const tg = steps[steps.length - 1]!.gender; // target gender
  switch (key) {
    case 'parent':
      return { label: g('father', 'mother', 'parent', tg), hindi: g('Papa', 'Maa', 'Maa-Baap', tg) };
    case 'child':
      return { label: g('son', 'daughter', 'child', tg), hindi: g('Beta', 'Beti', 'Bachcha', tg) };
    case 'spouse':
      return { label: g('husband', 'wife', 'spouse', tg), hindi: g('Pati', 'Patni', 'Jeevansaathi', tg) };
    case 'sibling':
      return { label: g('brother', 'sister', 'sibling', tg), hindi: g('Bhai', 'Behen', 'Bhai-Behen', tg) };
    case 'stepparent':
      return { label: g('step-father', 'step-mother', 'step-parent', tg) };
    case 'stepchild':
      return { label: g('step-son', 'step-daughter', 'step-child', tg) };
    case 'parent-parent': {
      const side = steps[0]!.gender;
      const base = g('grandfather', 'grandmother', 'grandparent', tg);
      if (side === Gender.male) return { label: `${base} (paternal)`, hindi: g('Dada', 'Dadi', 'Dada-Dadi', tg) };
      if (side === Gender.female) return { label: `${base} (maternal)`, hindi: g('Nana', 'Nani', 'Nana-Nani', tg) };
      return { label: base };
    }
    case 'child-child': {
      const side = steps[0]!.gender;
      const base = g('grandson', 'granddaughter', 'grandchild', tg);
      if (side === Gender.male) return { label: base, hindi: g('Pota', 'Poti', 'Pota-Poti', tg) };
      if (side === Gender.female) return { label: base, hindi: g('Nati', 'Natin', 'Nati-Natin', tg) };
      return { label: base };
    }
    case 'parent-sibling': {
      const side = steps[0]!.gender;
      const sib = steps[1]!.gender;
      const base = g('uncle', 'aunt', 'uncle/aunt', sib);
      if (side === Gender.male)
        return { label: `${base} (paternal)`, hindi: g('Chacha', 'Bua', 'Chacha/Bua', sib) };
      if (side === Gender.female)
        return { label: `${base} (maternal)`, hindi: g('Mama', 'Mausi', 'Mama/Mausi', sib) };
      return { label: base };
    }
    case 'sibling-child': {
      const sib = steps[0]!.gender;
      const base = g('nephew', 'niece', 'nephew/niece', tg);
      if (sib === Gender.male) return { label: base, hindi: g('Bhatija', 'Bhatiji', 'Bhatija/Bhatiji', tg) };
      if (sib === Gender.female) return { label: base, hindi: g('Bhanja', 'Bhanji', 'Bhanja/Bhanji', tg) };
      return { label: base };
    }
    case 'spouse-parent':
      return { label: g('father-in-law', 'mother-in-law', 'parent-in-law', tg), hindi: g('Sasur', 'Saas', 'Sasural', tg) };
    case 'child-spouse':
      return { label: g('son-in-law', 'daughter-in-law', 'child-in-law', tg), hindi: g('Damaad', 'Bahu', 'Damaad/Bahu', tg) };
    case 'sibling-spouse': {
      const sib = steps[0]!.gender;
      const base = g('brother-in-law', 'sister-in-law', 'sibling-in-law', tg);
      if (sib === Gender.female) return { label: base, hindi: 'Jija' }; // sister's husband
      if (sib === Gender.male) return { label: base, hindi: 'Bhabhi' }; // brother's wife
      return { label: base };
    }
    case 'spouse-sibling':
      return { label: g('brother-in-law', 'sister-in-law', 'sibling-in-law', tg), hindi: g('Saala/Devar', 'Saali/Nanad', 'Sibling-in-law', tg) };
    case 'parent-sibling-child':
      return { label: 'cousin', hindi: g('Chachera/Mamera Bhai', 'Chacheri/Mameri Behen', 'Cousin', tg) };
    case 'parent-parent-parent': {
      const side = steps[0]!.gender;
      const base = g('great-grandfather', 'great-grandmother', 'great-grandparent', tg);
      if (side === Gender.male) return { label: `${base} (paternal)`, hindi: g('Par-Dada', 'Par-Dadi', 'Par-Dada-Dadi', tg) };
      if (side === Gender.female) return { label: `${base} (maternal)`, hindi: g('Par-Nana', 'Par-Nani', 'Par-Nana-Nani', tg) };
      return { label: base };
    }
    case 'child-child-child':
      return { label: g('great-grandson', 'great-granddaughter', 'great-grandchild', tg), hindi: g('Par-Pota', 'Par-Poti', 'Par-Pota-Poti', tg) };
    case 'parent-parent-sibling': {
      // A grandparent's sibling — grand-uncle / grand-aunt.
      return { label: g('grand-uncle', 'grand-aunt', 'grand-uncle/aunt', steps[2]!.gender) };
    }
    case 'sibling-child-child':
      return { label: g('grand-nephew', 'grand-niece', 'grand-nephew/niece', tg) };
    case 'parent-sibling-child-child':
      // A first cousin's child (first cousin once removed).
      return { label: g('cousin’s son', 'cousin’s daughter', 'cousin’s child', tg) };
    case 'spouse-sibling-spouse':
      // Husband of wife's sister / wife of husband's brother — Indian English "co-brother/co-sister".
      return { label: g('co-brother', 'co-sister', 'co-sibling', tg), hindi: g('Sandhu', 'Sadhan', 'Co-sibling', tg) };
    default:
      return null;
  }
}

export interface KinshipOptions {
  /** Point in time for edge activeness (epoch ms). Default: latest (only-closed edges drop). */
  asOf?: number;
  /** Include divorced/widowed spouse edges (e.g. for historical/ex-in-law display). */
  includeFormer?: boolean;
  /** Cap on traversal distance (default 4). Longer chains return the compositional label only. */
  maxDepth?: number;
}

/**
 * Derive the kinship of `targetId` as seen by `viewerId`, from the relationship edges.
 * @param edges     atomic person↔person edges (one direction stored; reciprocal derived)
 * @param genderOf  resolves a person's gender for gendered labels ('unknown' if absent)
 */
export function deriveKinship(
  edges: readonly RelationshipEdge[],
  genderOf: (personId: string) => Gender | undefined,
  viewerId: string,
  targetId: string,
  opts: KinshipOptions = {},
): KinshipResult | undefined {
  if (viewerId === targetId) return undefined;
  const asOf = opts.asOf ?? Number.MAX_SAFE_INTEGER;
  const maxDepth = opts.maxDepth ?? 4;
  const includeFormer = opts.includeFormer ?? false;

  // Adjacency from expanded (bidirectional) active edges.
  const adj = new Map<string, Array<{ to: string; move: Move }>>();
  for (const e of edges) {
    if (!edgeActive(e, asOf, includeFormer)) continue;
    for (const d of expandEdge(e)) {
      const move = MOVE_BY_TYPE[d.type];
      if (!move) continue;
      (adj.get(d.fromPersonId) ?? adj.set(d.fromPersonId, []).get(d.fromPersonId)!).push({
        to: d.toPersonId,
        move,
      });
    }
  }

  // BFS for the shortest path viewer → target.
  const queue: Array<{ id: string; steps: Step[] }> = [{ id: viewerId, steps: [] }];
  const visited = new Set<string>([viewerId]);
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur.steps.length >= maxDepth) continue;
    for (const next of adj.get(cur.id) ?? []) {
      if (visited.has(next.to)) continue;
      const step: Step = { move: next.move, gender: genderOf(next.to) ?? Gender.unknown, personId: next.to };
      const steps = [...cur.steps, step];
      if (next.to === targetId) {
        const generic = steps.map((s) => noun(s.move, s.gender)).join("'s ");
        const named = namedLabel(steps);
        const result: KinshipResult = {
          label: named?.label ?? generic,
          generic,
          path: steps.map((s) => s.move),
          degree: steps.length,
        };
        if (named?.hindi) result.hindi = named.hindi;
        return result;
      }
      visited.add(next.to);
      queue.push({ id: next.to, steps });
    }
  }
  return undefined;
}

/** Convenience: just the English label, or undefined if unrelated within maxDepth. */
export function kinshipLabel(
  edges: readonly RelationshipEdge[],
  genderOf: (personId: string) => Gender | undefined,
  viewerId: string,
  targetId: string,
  opts?: KinshipOptions,
): string | undefined {
  return deriveKinship(edges, genderOf, viewerId, targetId, opts)?.label;
}
