import { Injectable, BadRequestException } from '@nestjs/common';
import { and, eq, inArray, or } from 'drizzle-orm';
import { RegionRouter } from '../db/region-router';
import { KeyService } from '../crypto/key.service';
import { EncryptionService } from '../crypto/encryption.service';
import { sealedPersonNameColumns, graphNameToken, revealPersonNames, nameString } from '../profile/person-names';
import { GraphRepo } from '../graph/graph-repo';
import { regimesFor } from '../db/regime';
import {
  normalizeEmail,
  normalizePhone,
  phoneticCode,
  edgeKey,
  reciprocalType,
  deriveKinship,
  resolveIdentity,
  MatchSignal,
  type CandidateMatch,
  type ResolutionDecision,
  generateMagicToken,
  expiryFrom,
  transitionRequest,
  effectiveState,
  isMinor,
  canInviteToSelfManage,
} from '@anvaya/domain';
import {
  Gender,
  RelationshipType,
  IdentityAssuranceLevel,
  type RelationshipEdge,
  type RegionCode,
} from '@anvaya/contracts';
import { MailSenderService } from '../connect/mail-sender.service';
import type { Principal } from '../auth/auth.service';
import * as s from '../db/schema';

const rid = (pfx: string) => pfx + Math.random().toString(36).slice(2, 12);
const clean = (xs: unknown): string[] => (Array.isArray(xs) ? xs.map((x) => String(x).trim()).filter(Boolean) : []);

/** The three add-flows have different default sharing/kinship posture. */
export type AddFlow = 'immediate' | 'extended' | 'social';

export interface AddPersonInput {
  name: string;
  gender?: Gender;
  /** Kinship edge type for immediate/extended (parent_of, spouse_of, …). Ignored for social. */
  relationshipType?: RelationshipType;
  /** The member this person relates to (defaults to the caller). */
  relatedToPersonId?: string;
  /** Free-text label for social connections (friend, colleague, neighbour, carer…). */
  socialLabel?: string;
  emails?: unknown[];
  phones?: unknown[];
  /** Sensitive — sealed in attributes; only its blind index is persisted. */
  dob?: string;
  countryOfBirth?: string;
  /** If set, link to this already-resolved Person instead of creating (consented duplicate). */
  linkToPersonId?: string;
  /** The member's RESIDENCY region (where their Person is stored). Defaults to the circle's region;
   *  set (e.g. 'IN' for an India-resident parent) to store them in their own cell. */
  region?: RegionCode;
}

@Injectable()
export class FamilyService {
  constructor(
    private readonly router: RegionRouter,
    private readonly keys: KeyService,
    private readonly crypto: EncryptionService,
    private readonly mailer: MailSenderService,
  ) {}

  private key(region: string, kind: string, value: string): string {
    return this.crypto.blindIndex(region as RegionCode, `${kind}:${value}`);
  }

  // --- Identity Resolution gate (Principle 0) --------------------------------------------------
  // Before creating a Person, find existing candidates by blind index: exact email/phone
  // (deterministic), phonetic name + composite (soft). Score with the domain resolver.
  private async resolve(circleId: string, region: RegionCode, input: AddPersonInput): Promise<{
    decision: ResolutionDecision;
    personId?: string;
    candidates: string[];
  }> {
    const db = this.router.db(region);
    const emails = clean(input.emails).map(normalizeEmail).filter(Boolean);
    const phones = clean(input.phones).map(normalizePhone).filter(Boolean);
    const phon = phoneticCode(input.name);
    const composite = input.dob && input.countryOfBirth ? `${phon}|${input.dob}|${input.countryOfBirth.toLowerCase()}` : '';

    // Map each blind key to the signal it represents.
    const probes: Array<{ key: string; signal: MatchSignal }> = [
      ...emails.map((e) => ({ key: this.key(region, 'email', e), signal: MatchSignal.email_verified })),
      ...phones.map((ph) => ({ key: this.key(region, 'phone', ph), signal: MatchSignal.phone_verified })),
    ];
    if (phon) probes.push({ key: this.key(region, 'name_phonetic', phon), signal: MatchSignal.name_phonetic });
    if (composite) probes.push({ key: this.key(region, 'composite', composite), signal: MatchSignal.composite });
    if (input.dob) probes.push({ key: this.key(region, 'dob', input.dob), signal: MatchSignal.dob });

    const keys = probes.map((p) => p.key);
    if (!keys.length) return { decision: 'create_new', candidates: [] };
    const hits = await db
      .select()
      .from(s.partyIdentifiers)
      .where(and(eq(s.partyIdentifiers.circleId, circleId), inArray(s.partyIdentifiers.idKey, keys)));
    // Group matched signals per candidate person.
    const byPerson = new Map<string, Set<MatchSignal>>();
    for (const h of hits) {
      if (h.partyKind !== 'person') continue;
      const signal = probes.find((p) => p.key === h.idKey)?.signal;
      if (!signal) continue;
      (byPerson.get(h.partyId) ?? byPerson.set(h.partyId, new Set()).get(h.partyId)!).add(signal);
    }
    const candidates: CandidateMatch[] = [...byPerson.entries()].map(([candidateId, sigs]) => ({ candidateId, signals: [...sigs] }));
    const res = resolveIdentity(candidates);
    const result: { decision: ResolutionDecision; personId?: string; candidates: string[] } = {
      decision: res.decision,
      candidates: res.candidates.map((c) => c.candidateId),
    };
    if (res.matched) result.personId = res.matched.candidateId;
    return result;
  }

  /** Create a Person golden record + its blind-index keys (incl. phonetic/composite for fuzzy
   *  matching). DOB/country are sealed into attributes; only their indexes are persisted. */
  private async createPerson(circleId: string, p: Principal, input: AddPersonInput, region: RegionCode): Promise<string> {
    // `region` is the MEMBER's residency cell (e.g. IN for an India-resident parent) — the Person,
    // its sealed attributes and blind-index keys are written there, not the caller's region.
    const db = this.router.db(region);
    const now = Date.now();
    const id = rid('pe_');
    const emails = clean(input.emails).map(normalizeEmail).filter(Boolean);
    const phones = clean(input.phones).map(normalizePhone).filter(Boolean);
    const names = await sealedPersonNameColumns(this.keys, region, id, {
      displayName: input.name,
      legalFirstName: null,
      surname: null,
      maritalName: null,
    });
    // Seal sensitive identity fields (DOB / country of birth) into attributes.
    const sealedAttrs: Record<string, unknown> = {};
    if (input.dob || input.countryOfBirth) {
      sealedAttrs.__sealed = await this.keys.sealJson(
        { dob: input.dob ?? null, countryOfBirth: input.countryOfBirth ?? null },
        region,
        { scope: 'person', id },
        `person:${id}:${region}`,
      );
    }
    await db.insert(s.persons).values({
      id,
      circleId,
      region,
      personKind: 'external',
      actorKind: 'human',
      gender: input.gender ?? Gender.unknown,
      assuranceLevel: IdentityAssuranceLevel.asserted,
      hasAccount: false,
      ...names,
      emails,
      phones,
      attributes: sealedAttrs,
      compliance: regimesFor(region),
      status: 'active',
      createdBy: p.userId,
      updatedBy: p.userId,
      createdAt: now,
      updatedAt: now,
    });
    // Blind-index keys: exact (email/phone) + fuzzy (phonetic name, dob, composite).
    const phon = phoneticCode(input.name);
    const composite = input.dob && input.countryOfBirth ? `${phon}|${input.dob}|${input.countryOfBirth.toLowerCase()}` : '';
    const idx: Array<[string, string]> = [
      ...emails.map((e): [string, string] => ['email', e]),
      ...phones.map((ph): [string, string] => ['phone', ph]),
    ];
    if (phon) idx.push(['name_phonetic', phon]);
    if (input.dob) idx.push(['dob', input.dob]);
    if (composite) idx.push(['composite', composite]);
    for (const [kind, val] of idx) {
      await db
        .insert(s.partyIdentifiers)
        .values({ idKey: this.key(region, kind, val), partyKind: 'person', partyId: id, kind, circleId, region, createdAt: now })
        .onConflictDoNothing();
    }
    await new GraphRepo(this.router.graph(region)).upsertPerson({ id, circleId, nameToken: graphNameToken(this.crypto, region, input.name) });
    return id;
  }

  /** Persist ONE atomic relationship edge (deduped by direction-independent edgeKey). */
  private async addEdge(
    circleId: string,
    p: Principal,
    fromPersonId: string,
    toPersonId: string,
    type: RelationshipType,
    opts: { spouseStatus?: string; validFrom?: number } = {},
  ): Promise<string> {
    const db = this.router.db(p.region);
    const ek = edgeKey({ fromPersonId, toPersonId, type });
    const existing = (
      await db.select().from(s.relationshipEdges).where(and(eq(s.relationshipEdges.circleId, circleId), eq(s.relationshipEdges.edgeKey, ek), eq(s.relationshipEdges.status, 'active')))
    )[0];
    if (existing) return existing.id;
    const now = Date.now();
    const id = rid('re_');
    await db.insert(s.relationshipEdges).values({
      id,
      circleId,
      region: p.region,
      fromPersonId,
      toPersonId,
      type,
      spouseStatus: opts.spouseStatus ?? null,
      validFrom: opts.validFrom ?? now,
      validTo: null,
      edgeKey: ek,
      status: 'active',
      createdBy: p.userId,
      updatedBy: p.userId,
      createdAt: now,
      updatedAt: now,
    });
    return id;
  }

  /** Add an immediate / extended / social person to the caller's circle, through the identity
   *  gate. Returns the resolved/created personId, the resolution decision, and any soft matches. */
  async addPerson(circleId: string, p: Principal, flow: AddFlow, input: AddPersonInput): Promise<{
    personId: string;
    decision: ResolutionDecision;
    possibleMatches: string[];
    reused: boolean;
  }> {
    const related = input.relatedToPersonId ?? (await this.callerPersonId(p, circleId));
    // The member's RESIDENCY region: where their Person lives. An India-resident parent added by a
    // UK owner is created in the IN cell; defaults to the circle's region when not cross-region.
    const memberRegion: RegionCode = input.region && this.router.hasRegion(input.region) ? input.region : p.region;
    let personId: string;
    let decision: ResolutionDecision = 'create_new';
    let possibleMatches: string[] = [];
    let reused = false;

    if (input.linkToPersonId) {
      personId = input.linkToPersonId; // explicit consented link
      reused = true;
    } else {
      // De-dup within the MEMBER's region cell (their identity lives there).
      const r = await this.resolve(circleId, memberRegion, input);
      decision = r.decision;
      possibleMatches = r.candidates;
      // Deterministic same-human → reuse the golden record (never duplicate).
      if ((r.decision === 'link_existing' || r.decision === 'auto_merge') && r.personId) {
        personId = r.personId;
        reused = true;
      } else {
        personId = await this.createPerson(circleId, p, input, memberRegion);
      }
    }

    // Membership in the circle (kept for role/scope + legacy relationship label).
    const db = this.router.db(p.region);
    const now = Date.now();
    const hasMembership = (await db.select().from(s.memberships).where(and(eq(s.memberships.circleId, circleId), eq(s.memberships.personId, personId)))).length > 0;
    if (!hasMembership) {
      await db.insert(s.memberships).values({
        id: rid('m_'),
        personId,
        circleId,
        role: 'member',
        scope: ['identity'],
        relationship: input.relationshipType ?? input.socialLabel ?? flow,
        homeRegion: memberRegion,
        since: now,
        status: 'active',
        createdBy: p.userId,
        updatedBy: p.userId,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Kinship edge — ONLY for blood/marital flows. Social connections never enter the kinship
    // graph (so derivation can't traverse a "friend" into family).
    if (flow !== 'social' && input.relationshipType) {
      await this.addEdge(circleId, p, related, personId, input.relationshipType);
    }
    return { personId, decision, possibleMatches, reused };
  }

  /** Disconnect a member: remove them from the circle roster and DEACTIVATE their relationship
   *  edges — WITHOUT deleting their person record or documents. The edges are kept as history
   *  (status 'removed' + validTo), and because the unique key is partial (active only), the SAME
   *  relationship can be added again later — re-adding reuses the kept golden record, so their
   *  documents reconnect. Reversible by design: a relationship is a link, not the person. */
  async disconnectMember(circleId: string, p: Principal, personId: string): Promise<{ ok: true; deactivated: number }> {
    const db = this.router.db(p.region);
    const now = Date.now();
    const edges = await db.select().from(s.relationshipEdges)
      .where(and(eq(s.relationshipEdges.circleId, circleId), eq(s.relationshipEdges.status, 'active')));
    let deactivated = 0;
    for (const e of edges) {
      if (e.fromPersonId === personId || e.toPersonId === personId) {
        await db.update(s.relationshipEdges).set({ status: 'removed', validTo: now, updatedBy: p.userId, updatedAt: now }).where(eq(s.relationshipEdges.id, e.id));
        deactivated += 1;
      }
    }
    // Remove the circle membership so they leave the family roster (person row + records stay).
    await db.delete(s.memberships).where(and(eq(s.memberships.circleId, circleId), eq(s.memberships.personId, personId)));
    return { ok: true, deactivated };
  }

  /** RecordMarriage — open a spouse_of edge (married). A second marriage is just a new edge. */
  async recordMarriage(circleId: string, p: Principal, aId: string, bId: string, at?: number): Promise<string> {
    return this.addEdge(circleId, p, aId, bId, RelationshipType.spouse_of, { spouseStatus: 'married', validFrom: at ?? Date.now() });
  }

  /** RecordDivorce — close the active spouse edge (validTo + status), never delete it. */
  async recordDivorce(circleId: string, p: Principal, aId: string, bId: string, at?: number): Promise<{ ok: boolean }> {
    const db = this.router.db(p.region);
    const ek = edgeKey({ fromPersonId: aId, toPersonId: bId, type: RelationshipType.spouse_of });
    const now = at ?? Date.now();
    const rows = await db.select().from(s.relationshipEdges).where(and(eq(s.relationshipEdges.circleId, circleId), eq(s.relationshipEdges.edgeKey, ek), eq(s.relationshipEdges.status, 'active')));
    if (!rows.length) throw new BadRequestException('No active marriage to close');
    for (const r of rows) {
      await db.update(s.relationshipEdges).set({ spouseStatus: 'divorced', validTo: now, updatedBy: p.userId, updatedAt: Date.now() }).where(eq(s.relationshipEdges.id, r.id));
    }
    return { ok: true };
  }

  /** Relatives of the caller — the family ROSTER (circle memberships), NOT the whole circle (which
   *  also holds imported contacts as external persons). Each carries the resolved name + a DERIVED
   *  kinship label (incl. Indian terms). */
  /** Fetch member Persons from their HOME-region cells (cross-region): group ids by region, query
   *  each cell, merge. `extra` adds out-of-roster ids (e.g. the caller) with their region. */
  private async personsByRegion(
    rows: Array<{ personId: string; homeRegion?: string | null }>,
    fallbackRegion: RegionCode,
    extra: Array<{ id: string; region: RegionCode }> = [],
  ): Promise<Map<string, typeof s.persons.$inferSelect>> {
    const byRegion = new Map<string, Set<string>>();
    const add = (region: string, id: string) => (byRegion.get(region) ?? byRegion.set(region, new Set<string>()).get(region)!).add(id);
    for (const r of rows) add(r.homeRegion ?? fallbackRegion, r.personId);
    for (const e of extra) add(e.region, e.id);
    const map = new Map<string, typeof s.persons.$inferSelect>();
    for (const [region, ids] of byRegion) {
      if (!this.router.hasRegion(region as RegionCode)) continue;
      const found = await this.router.db(region as RegionCode).select().from(s.persons).where(inArray(s.persons.id, [...ids]));
      for (const pr of found) map.set(pr.id, pr);
    }
    return map;
  }

  /** Open a person's sealed attributes — tries the canonical region AAD then the legacy identity AAD. */
  private async openAttrs(person: { id: string; region: string; attributes: unknown }): Promise<Record<string, unknown>> {
    const sealed = (person.attributes as { __sealed?: unknown } | null)?.__sealed;
    if (!sealed) return (person.attributes as Record<string, unknown>) ?? {};
    for (const aad of [`person:${person.id}:${person.region}`, `person:${person.id}:identity`]) {
      try { return await this.keys.openJson<Record<string, unknown>>(sealed as never, person.region as RegionCode, aad); } catch { /* try next */ }
    }
    return {};
  }

  async relatives(circleId: string, p: Principal): Promise<Array<{ personId: string; name: string; gender: string; photo?: string; generation?: number; label?: string; hindi?: string; relationship?: string; documents?: number; region?: RegionCode }>> {
    const db = this.router.db(p.region);
    const me = await this.callerPersonId(p, circleId);
    // The family roster = memberships in this circle (added family members + the owner). Imported
    // contacts are address_book/persons WITHOUT a membership, so they're correctly excluded.
    const mems = await db.select().from(s.memberships).where(and(eq(s.memberships.circleId, circleId), eq(s.memberships.status, 'active')));
    const memberIds = [...new Set(mems.map((m) => m.personId))];
    if (!memberIds.length) return [];
    // Persons for the roster + the caller, fetched from each member's HOME-region cell (cross-region).
    const pmap = await this.personsByRegion(mems, p.region, [{ id: me, region: p.region }]);
    const rows = await db.select().from(s.relationshipEdges).where(and(eq(s.relationshipEdges.circleId, circleId), eq(s.relationshipEdges.status, 'active')));
    const edges: RelationshipEdge[] = rows.map((r) => ({
      id: r.id,
      fromPersonId: r.fromPersonId,
      toPersonId: r.toPersonId,
      type: r.type as RelationshipType,
      ...(r.spouseStatus ? { status: r.spouseStatus as RelationshipEdge['status'] } : {}),
      ...(r.validFrom != null ? { validFrom: r.validFrom } : {}),
      ...(r.validTo != null ? { validTo: r.validTo } : {}),
    }));
    const genderOf = (id: string): Gender => (pmap.get(id)?.gender as Gender) ?? Gender.unknown;
    const relByPerson = new Map(mems.map((m) => [m.personId, m.relationship]));
    // Per-member document counts (current records filed AGAINST each person in this circle), so the
    // roster can show "3 documents" at a glance. A member's documents live in THEIR residency cell,
    // so count across every region cell, keyed by this circle.
    const docCount = new Map<string, number>();
    for (const region of this.router.regions()) {
      for (const r of await this.router.db(region).select({ personId: s.records.personId }).from(s.records).where(and(eq(s.records.circleId, circleId), eq(s.records.status, 'current')))) {
        if (r.personId) docCount.set(r.personId, (docCount.get(r.personId) ?? 0) + 1);
      }
    }
    return Promise.all(
      memberIds
        .filter((id) => id !== me)
        .map(async (id) => {
          const person = pmap.get(id);
          const name = person ? nameString(await revealPersonNames(this.keys, person)) : id;
          const k = deriveKinship(edges, genderOf, me, id);
          // Generation relative to YOU: each parent hop -1, each child hop +1, spouse/sibling 0.
          const generation = k ? k.path.reduce((g, mv) => g + (mv === 'child' || mv === 'stepchild' ? 1 : mv === 'parent' || mv === 'stepparent' ? -1 : 0), 0) : 0;
          const attrs = person ? await this.openAttrs(person) : {};
          const out: { personId: string; name: string; gender: string; photo?: string; generation?: number; label?: string; hindi?: string; relationship?: string; documents?: number; region?: RegionCode } = {
            personId: id,
            name: name || id,
            gender: person?.gender ?? 'unknown',
            generation,
            documents: docCount.get(id) ?? 0,
          };
          if (person?.region) out.region = person.region as RegionCode;
          if (typeof attrs.photo === 'string' && attrs.photo) out.photo = attrs.photo;
          if (k?.label) out.label = k.label;
          // Native (Indian) kinship term is shown ONLY for India profiles; UK/US see the English label.
          // Always return the native term; the UI shows it only when the viewer prefers an Indian
          // language (English by default).
          if (k?.hindi) out.hindi = k.hindi;
          const rel = relByPerson.get(id);
          if (rel) out.relationship = rel;
          return out;
        }),
    );
  }

  /** Full profile-style detail for one family member: revealed names, contact points, sealed
   *  DOB/country (opened), gender, assurance, account status, membership + derived kinship. */
  /** Find a circle member's PERSON row across cells — their record may live in their RESIDENCY cell
   *  (e.g. an India-resident parent added by a UK owner), not the circle/owner's cell. Memberships,
   *  relationship edges and connection requests stay in the circle's region; only the person row
   *  (names/attributes/contacts) is region-routed to where the member lives. */
  private async findCirclePerson(p: Principal, circleId: string, personId: string): Promise<typeof s.persons.$inferSelect | undefined> {
    const order = [p.region, ...this.router.regions().filter((r) => r !== p.region)];
    for (const region of order) {
      const row = (await this.router.db(region).select().from(s.persons).where(and(eq(s.persons.id, personId), eq(s.persons.circleId, circleId))))[0];
      if (row) return row;
    }
    return undefined;
  }

  async memberDetail(circleId: string, p: Principal, personId: string): Promise<{
    personId: string; displayName: string; legalFirstName: string | null; surname: string | null; maritalName: string | null;
    gender: string; assuranceLevel: string; hasAccount: boolean; emails: string[]; phones: string[];
    dob?: string; countryOfBirth?: string; countryOfResidence?: string; region?: RegionCode; label?: string; hindi?: string; relationship?: string; since?: number;
  }> {
    const db = this.router.db(p.region);
    const person = await this.findCirclePerson(p, circleId, personId);
    if (!person) throw new BadRequestException('Member not found in this family');
    const names = await revealPersonNames(this.keys, person);
    let dob: string | undefined;
    let countryOfBirth: string | undefined;
    let countryOfResidence: string | undefined;
    const a = await this.openAttrs(person);
    if (typeof a.dob === 'string') dob = a.dob;
    if (typeof a.countryOfBirth === 'string') countryOfBirth = a.countryOfBirth;
    if (typeof a.countryOfResidence === 'string') countryOfResidence = a.countryOfResidence;
    const k = await this.kinshipTo(circleId, p, personId);
    const mem = (await db.select().from(s.memberships).where(and(eq(s.memberships.circleId, circleId), eq(s.memberships.personId, personId))))[0];
    const out = {
      personId,
      displayName: nameString(names) || personId,
      legalFirstName: names.legalFirstName ?? null,
      surname: names.surname ?? null,
      maritalName: names.maritalName ?? null,
      gender: person.gender,
      assuranceLevel: person.assuranceLevel,
      hasAccount: person.hasAccount,
      emails: person.emails ?? [],
      phones: person.phones ?? [],
    } as Awaited<ReturnType<FamilyService['memberDetail']>>;
    if (dob) out.dob = dob;
    if (countryOfBirth) out.countryOfBirth = countryOfBirth;
    if (countryOfResidence) out.countryOfResidence = countryOfResidence;
    // The member's residency region (where their Person is stored) — drives the country-specific
    // Information Library tree when this profile is selected.
    if (person.region) out.region = person.region as RegionCode;
    if (k.label) out.label = k.label;
    if (k.hindi) out.hindi = k.hindi;
    if (mem?.relationship) out.relationship = mem.relationship;
    if (mem?.since != null) out.since = mem.since;
    return out;
  }

  // --- Consent: invite a managed member to claim & self-manage their own record -----------------
  // Creates a connection_request (claim_managed) + a one-time magic-link token (only its hash is
  // stored). The inviter shares the returned link; the invitee claims it to manage their own record.
  async invite(circleId: string, p: Principal, personId: string): Promise<{ token: string; claimPath: string; expiresAt: number; emailed?: { to: string; via?: string } | { error: string } }> {
    const db = this.router.db(p.region);
    const person = await this.findCirclePerson(p, circleId, personId);
    if (!person) throw new BadRequestException('Member not found in this family');
    // Eligibility (no existing account, not a minor) — the tested domain policy decides.
    const a = await this.openAttrs(person);
    const dobMs = typeof a.dob === 'string' ? Date.parse(a.dob) : NaN;
    const minor = !Number.isNaN(dobMs) && isMinor(dobMs, Date.now(), p.region);
    const elig = canInviteToSelfManage({ hasAccount: person.hasAccount, isMinor: minor });
    if (!elig.ok) {
      throw new BadRequestException(elig.reason === 'minor'
        ? 'This person is under 18 and is guardian-managed — they can be invited to manage their own record when they reach the age of majority.'
        : 'This person already manages their own account.');
    }
    const me = await this.callerPersonId(p, circleId);
    const { token, tokenHash } = generateMagicToken();
    const now = Date.now();
    const expiresAt = expiryFrom(now);
    // Supersede any earlier pending invite for the same person (one live invite per member).
    const prior = await db.select().from(s.connectionRequests).where(and(eq(s.connectionRequests.circleId, circleId), eq(s.connectionRequests.toPersonId, personId), eq(s.connectionRequests.state, 'pending')));
    for (const r of prior) await db.update(s.connectionRequests).set({ state: 'revoked', updatedBy: p.userId, updatedAt: now }).where(eq(s.connectionRequests.id, r.id));
    await db.insert(s.connectionRequests).values({
      id: rid('cr_'), circleId, region: p.region, kind: 'claim_managed',
      fromPersonId: me, toPersonId: personId, tokenHash, state: 'pending', expiresAt,
      status: 'active', createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
    });
    const claimUrl = `https://anvaya.one/claim?token=${token}`;
    // If the member has an email and a circle account can send, deliver the invite by email.
    const to = (person.emails ?? [])[0];
    let emailed: { to: string; via?: string } | { error: string } | undefined;
    if (to) {
      const inviterName = nameString(await revealPersonNames(this.keys, (await db.select().from(s.persons).where(eq(s.persons.id, me)))[0]!)) || 'Your family';
      const memberName = nameString(await revealPersonNames(this.keys, person)) || 'there';
      const html = `<div style="font-family:system-ui,Arial,sans-serif;font-size:15px;color:#1F2A3D">`
        + `<p>Hi ${memberName},</p>`
        + `<p>${inviterName} has added you to their family on <b>Anvaya</b> and invited you to manage your own profile and records.</p>`
        + `<p><a href="${claimUrl}" style="display:inline-block;background:#0A6CE0;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">Claim my record</a></p>`
        + `<p style="font-size:13px;color:#667085">This one-time link is valid for 7 days. If you didn’t expect this, you can ignore this email.</p>`
        + `<p style="font-size:13px;color:#667085">— Anvaya</p></div>`;
      const r = await this.mailer.sendFromCircle(p.region, circleId, p.userId, { to, subject: `${inviterName} invited you to Anvaya`, html });
      emailed = r.sent ? { to, ...(r.via ? { via: r.via } : {}) } : { error: r.error ?? 'Could not send' };
    }
    return { token, claimPath: `/claim?token=${token}`, expiresAt, ...(emailed ? { emailed } : {}) };
  }

  /** Pending/active invitations in the circle, with the invitee's resolved name + effective state. */
  async invites(circleId: string, p: Principal): Promise<Array<{ id: string; toPersonId: string | null; toName: string; state: string; expiresAt: number | null; createdAt: number }>> {
    const db = this.router.db(p.region);
    const rows = await db.select().from(s.connectionRequests).where(and(eq(s.connectionRequests.circleId, circleId), eq(s.connectionRequests.status, 'active')));
    const now = Date.now();
    const ids = [...new Set(rows.map((r) => r.toPersonId).filter((x): x is string => !!x))];
    const persons = ids.length ? await db.select().from(s.persons).where(inArray(s.persons.id, ids)) : [];
    const nameOf = new Map<string, string>();
    for (const pr of persons) nameOf.set(pr.id, nameString(await revealPersonNames(this.keys, pr)) || pr.id);
    return rows.map((r) => ({
      id: r.id, toPersonId: r.toPersonId, toName: r.toPersonId ? (nameOf.get(r.toPersonId) ?? r.toPersonId) : '—',
      state: effectiveState({ state: r.state as never, expiresAt: r.expiresAt }, now), expiresAt: r.expiresAt, createdAt: r.createdAt,
    }));
  }

  /** Revoke a pending invitation (consent state machine guards the transition). */
  async revokeInvite(circleId: string, p: Principal, id: string): Promise<{ ok: boolean }> {
    const db = this.router.db(p.region);
    const row = (await db.select().from(s.connectionRequests).where(and(eq(s.connectionRequests.id, id), eq(s.connectionRequests.circleId, circleId))))[0];
    if (!row) throw new BadRequestException('Invitation not found');
    const now = Date.now();
    const next = transitionRequest(effectiveState({ state: row.state as never, expiresAt: row.expiresAt }, now), 'revoked');
    await db.update(s.connectionRequests).set({ state: next, updatedBy: p.userId, updatedAt: now }).where(eq(s.connectionRequests.id, id));
    return { ok: true };
  }

  /** The family GRAPH for the connected tree: nodes (incl. YOU) with name/photo/gender/generation
   *  + normalised drawing edges (parent / spouse / sibling). Kinship labels derived per node. */
  async familyGraph(circleId: string, p: Principal): Promise<{
    nodes: Array<{ personId: string; name: string; photo?: string; gender: string; generation: number; label: string; isYou: boolean }>;
    edges: Array<{ from: string; to: string; type: 'parent' | 'spouse' | 'sibling'; step?: boolean }>;
  }> {
    const db = this.router.db(p.region);
    const me = await this.callerPersonId(p, circleId);
    const mems = await db.select().from(s.memberships).where(and(eq(s.memberships.circleId, circleId), eq(s.memberships.status, 'active')));
    const ids = [...new Set([...mems.map((m) => m.personId), me])];
    // Cross-region: fetch each member's Person from their home-region cell.
    const pmap = await this.personsByRegion(mems, p.region, [{ id: me, region: p.region }]);
    const edgeRows = await db.select().from(s.relationshipEdges).where(and(eq(s.relationshipEdges.circleId, circleId), eq(s.relationshipEdges.status, 'active')));
    const kEdges: RelationshipEdge[] = edgeRows.map((r) => ({
      id: r.id, fromPersonId: r.fromPersonId, toPersonId: r.toPersonId, type: r.type as RelationshipType,
      ...(r.spouseStatus ? { status: r.spouseStatus as RelationshipEdge['status'] } : {}),
      ...(r.validFrom != null ? { validFrom: r.validFrom } : {}),
      ...(r.validTo != null ? { validTo: r.validTo } : {}),
    }));
    const genderOf = (id: string): Gender => (pmap.get(id)?.gender as Gender) ?? Gender.unknown;
    const nodes = await Promise.all(ids.map(async (id) => {
      const person = pmap.get(id);
      const name = person ? nameString(await revealPersonNames(this.keys, person)) || id : id;
      const attrs = person ? await this.openAttrs(person) : {};
      const k = id === me ? undefined : deriveKinship(kEdges, genderOf, me, id);
      const generation = id === me ? 0 : (k ? k.path.reduce((g, mv) => g + (mv === 'child' || mv === 'stepchild' ? 1 : mv === 'parent' || mv === 'stepparent' ? -1 : 0), 0) : 0);
      const node: { personId: string; name: string; photo?: string; gender: string; generation: number; label: string; isYou: boolean } = {
        personId: id, name, gender: person?.gender ?? 'unknown', generation, label: id === me ? 'You' : (k?.label ?? ''), isYou: id === me,
      };
      if (typeof attrs.photo === 'string' && attrs.photo) node.photo = attrs.photo;
      return node;
    }));
    // Normalise edges to drawing form (parent: from→to is parent→child; spouse/sibling symmetric).
    const seen = new Set<string>();
    const edges: Array<{ from: string; to: string; type: 'parent' | 'spouse' | 'sibling'; step?: boolean }> = [];
    for (const r of edgeRows) {
      let from = r.fromPersonId, to = r.toPersonId; let kind: 'parent' | 'spouse' | 'sibling'; let step = false;
      switch (r.type) {
        case 'parent_of': kind = 'parent'; break;
        case 'child_of': kind = 'parent'; [from, to] = [to, from]; break;
        case 'step_parent_of': kind = 'parent'; step = true; break;
        case 'step_child_of': kind = 'parent'; step = true; [from, to] = [to, from]; break;
        case 'spouse_of': case 'partner_of':
          if (r.spouseStatus === 'divorced' || r.spouseStatus === 'widowed') continue;
          kind = 'spouse'; break;
        case 'sibling_of': kind = 'sibling'; break;
        default: continue;
      }
      if (!pmap.has(from) || !pmap.has(to)) continue;
      const key = kind === 'parent' ? `parent:${from}-${to}` : `${kind}:${[from, to].sort().join('-')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push(step ? { from, to, type: kind, step } : { from, to, type: kind });
    }
    // Derive SHARED-PARENT edges for siblings: a brother/sister shares your parents, so each sibling
    // is connected to the other's known parents. The tree then groups them under the shared parent
    // (genealogically, siblings link via their parent — not a floating node). Fixes e.g. a brother
    // not connecting to Dad / to you when only a sibling_of edge was stored.
    const parentsOf = new Map<string, Set<string>>();
    const addParent = (child: string, par: string) => { (parentsOf.get(child) ?? parentsOf.set(child, new Set()).get(child)!).add(par); };
    for (const e of edges) if (e.type === 'parent') addParent(e.to, e.from);
    const siblingPairs = edges.filter((e) => e.type === 'sibling').map((e) => [e.from, e.to] as const);
    for (const [a, b] of siblingPairs) {
      const all = new Set<string>([...(parentsOf.get(a) ?? []), ...(parentsOf.get(b) ?? [])]);
      for (const child of [a, b]) {
        for (const par of all) {
          if (!pmap.has(par) || !pmap.has(child) || par === child) continue;
          const key = `parent:${par}-${child}`;
          if (seen.has(key)) continue;
          seen.add(key); addParent(child, par);
          edges.push({ from: par, to: child, type: 'parent' });
        }
      }
    }
    return { nodes, edges };
  }

  /** Just the derived label between the caller and one person (for a profile header etc.). */
  async kinshipTo(circleId: string, p: Principal, targetId: string): Promise<{ label?: string; hindi?: string }> {
    const list = await this.relatives(circleId, p);
    const hit = list.find((x) => x.personId === targetId);
    const out: { label?: string; hindi?: string } = {};
    if (hit?.label) out.label = hit.label;
    if (hit?.hindi) out.hindi = hit.hindi;
    return out;
  }

  reciprocalOf(type: RelationshipType): RelationshipType {
    return reciprocalType(type);
  }

  private async callerPersonId(p: Principal, circleId: string): Promise<string> {
    const db = this.router.db(p.region);
    // The caller's own membership person in this circle; falls back to first member.
    const mine = (await db.select().from(s.memberships).where(and(eq(s.memberships.circleId, circleId), or(eq(s.memberships.relationship, 'self'), eq(s.memberships.role, 'owner')))))[0];
    if (mine) return mine.personId;
    const any = (await db.select().from(s.memberships).where(eq(s.memberships.circleId, circleId)))[0];
    if (!any) throw new BadRequestException('No members in circle');
    return any.personId;
  }
}
