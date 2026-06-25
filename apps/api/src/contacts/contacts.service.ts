import { Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { RegionRouter } from '../db/region-router';
import { EncryptionService } from '../crypto/encryption.service';
import { OrgFederationService } from '../federation/org-federation.service';
import { normalizeEmail, normalizePhone, normalizeDomain, contactNameKey, unionContactPoints, pickGoldenKind, groupDuplicates,
  toContactPoints, dedupePoints, projectEmails, projectPhones, type ContactDetails } from '@anvaya/domain';
import type { Principal } from '../auth/auth.service';
import type { RegionCode } from '@anvaya/contracts';
import * as s from '../db/schema';

// Shared address-book write logic: resolve a Person/Company to its SINGLE golden record (de-dup via
// the party_identifiers blind index), and attach the owner's address-book edge. Used by the Contacts
// page AND the contact importer so both go through the same no-duplicate path.
const rid = (pfx: string) => pfx + Math.random().toString(36).slice(2, 12);
const clean = (xs: unknown): string[] => (Array.isArray(xs) ? xs.map((x) => String(x).trim()).filter(Boolean) : []);

@Injectable()
export class ContactsService {
  constructor(
    private readonly router: RegionRouter,
    private readonly crypto: EncryptionService,
    private readonly fed: OrgFederationService,
  ) {}

  private key(region: string, kind: string, value: string): string {
    return this.crypto.blindIndex(region as RegionCode, `${kind}:${value}`);
  }

  /** Resolve a Person by email/phone (de-dup) or create a lightweight external Person + index keys. */
  async resolvePerson(circleId: string, p: Principal, input: { name?: string; emails?: string[]; phones?: string[] }): Promise<string> {
    const region = p.region;
    const db = this.router.db(region);
    const emails = clean(input.emails).map(normalizeEmail).filter(Boolean);
    const phones = clean(input.phones).map(normalizePhone).filter(Boolean);
    const keys: Array<[string, string]> = [...emails.map((e): [string, string] => ['email', e]), ...phones.map((ph): [string, string] => ['phone', ph])];
    let foundId: string | null = null;
    for (const [kind, val] of keys) {
      const hit = (await db.select().from(s.partyIdentifiers).where(and(eq(s.partyIdentifiers.idKey, this.key(region, kind, val)), eq(s.partyIdentifiers.circleId, circleId))))[0];
      if (hit?.partyKind === 'person') { foundId = hit.partyId; break; }
    }
    if (foundId) {
      // Grow the golden record on (re)sync: fold any NEW emails/phones into the existing Person and
      // index the new keys — so a synced contact's details accumulate onto one identity, not a dupe.
      const person = (await db.select().from(s.persons).where(eq(s.persons.id, foundId)))[0];
      if (person) {
        const curE = person.emails ?? [], curP = person.phones ?? [];
        const addE = emails.filter((e) => !curE.includes(e)), addP = phones.filter((ph) => !curP.includes(ph));
        if (addE.length || addP.length) {
          await db.update(s.persons).set({ emails: [...curE, ...addE], phones: [...curP, ...addP], updatedBy: p.userId, updatedAt: Date.now() }).where(eq(s.persons.id, foundId));
          for (const e of addE) await db.insert(s.partyIdentifiers).values({ idKey: this.key(region, 'email', e), partyKind: 'person', partyId: foundId, kind: 'email', circleId, region, createdAt: Date.now() }).onConflictDoNothing();
          for (const ph of addP) await db.insert(s.partyIdentifiers).values({ idKey: this.key(region, 'phone', ph), partyKind: 'person', partyId: foundId, kind: 'phone', circleId, region, createdAt: Date.now() }).onConflictDoNothing();
        }
      }
      return foundId;
    }
    const now = Date.now();
    const id = rid('pe_');
    await db.insert(s.persons).values({
      id, circleId, region, personKind: 'external', actorKind: 'human',
      displayName: (input.name ?? '').trim() || emails[0] || phones[0] || 'Contact',
      emails, phones, attributes: {}, status: 'active', createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
    });
    for (const [kind, val] of keys) {
      await db.insert(s.partyIdentifiers).values({ idKey: this.key(region, kind, val), partyKind: 'person', partyId: id, kind, circleId, region, createdAt: now }).onConflictDoNothing();
    }
    return id;
  }

  /** Resolve a Company by domain (de-dup) or create one — enriched/verified via federation by the caller's region. */
  async resolveCompany(circleId: string, p: Principal, input: { name?: string; domains?: string[]; notes?: string }): Promise<string> {
    const region = p.region;
    const db = this.router.db(region);
    const domains = clean(input.domains).map(normalizeDomain).filter(Boolean);
    for (const d of domains) {
      const hit = (await db.select().from(s.partyIdentifiers).where(and(eq(s.partyIdentifiers.idKey, this.key(region, 'domain', d)), eq(s.partyIdentifiers.circleId, circleId))))[0];
      if (hit?.partyKind === 'company') return hit.partyId;
    }
    let orgRef: string | null = null, verified = false, name = (input.name ?? '').trim();
    for (const d of domains) {
      const fed = await this.fed.lookupByDomain(region, d);
      if (fed) { orgRef = fed.ref; verified = true; if (!name) name = fed.name; break; }
    }
    if (!verified && name) {
      const [match] = await this.fed.searchByName(region, name, 1);
      if (match) { orgRef = match.ref; verified = true; name = match.name; }
    }
    if (!name) name = domains[0] || 'Company';
    const now = Date.now();
    const id = rid('co_');
    await db.insert(s.companies).values({
      id, circleId, region, name, domains, notes: input.notes?.trim() || null, orgRef, verified,
      source: 'manual', status: 'active', createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
    });
    for (const d of domains) {
      await db.insert(s.partyIdentifiers).values({ idKey: this.key(region, 'domain', d), partyKind: 'company', partyId: id, kind: 'domain', circleId, region, createdAt: now }).onConflictDoNothing();
    }
    return id;
  }

  // --- Duplicate detection & merge (golden-record capability) ----------------------------------
  // Exact email/phone matches are already collapsed by resolvePerson. This finds SOFT duplicates:
  // the same person filed separately (e.g. two imports with different addresses) by matching on a
  // normalised name. Returns groups of 2+ candidate persons for the user to review and merge.
  async findDuplicates(circleId: string, p: Principal, me: string): Promise<Array<{ name: string; people: Array<{ id: string; name: string; emails: string[]; phones: string[]; isMember: boolean }> }>> {
    const db = this.router.db(p.region);
    const edges = (await db.select().from(s.addressBook).where(and(eq(s.addressBook.circleId, circleId), eq(s.addressBook.status, 'active'))))
      .filter((r) => r.partyKind === 'person' && (r.scope === 'circle' || r.ownerPersonId === me));
    const ids = [...new Set(edges.map((e) => e.partyId))];
    if (ids.length < 2) return [];
    const persons = await db.select().from(s.persons).where(inArray(s.persons.id, ids));
    // Soft-duplicate grouping (same normalised name) via the tested domain helper.
    return groupDuplicates(persons).map((g) => ({
      name: g[0]!.displayName ?? contactNameKey(g[0]!.displayName),
      people: g.map((pr) => ({ id: pr.id, name: pr.displayName ?? '', emails: pr.emails ?? [], phones: pr.phones ?? [], isMember: pr.personKind === 'member' })),
    }));
  }

  /** Merge `mergeId` INTO `keepId`: union contact points, re-point identity keys + address-book
   *  edges onto the kept golden record, then archive the merged person. Prefers keeping a member. */
  async mergePersons(circleId: string, p: Principal, keepId: string, mergeId: string): Promise<void> {
    if (keepId === mergeId) return;
    const db = this.router.db(p.region);
    const both = await db.select().from(s.persons).where(inArray(s.persons.id, [keepId, mergeId]));
    const keep = both.find((x) => x.id === keepId), merge = both.find((x) => x.id === mergeId);
    if (!keep || !merge || keep.circleId !== circleId || merge.circleId !== circleId) throw new Error('Both contacts must exist in your circle');
    const now = Date.now();
    const { emails, phones } = unionContactPoints(keep, merge);
    const personKind = pickGoldenKind(keep.personKind, merge.personKind);
    await db.update(s.persons).set({ emails, phones, personKind, updatedBy: p.userId, updatedAt: now }).where(eq(s.persons.id, keepId));
    // Identity keys: idKey (PK) is unique, so re-pointing partyId can't collide — both sides hold distinct keys.
    await db.update(s.partyIdentifiers).set({ partyId: keepId }).where(eq(s.partyIdentifiers.partyId, mergeId));
    // Address-book edges: re-point to keepId, but avoid two active edges for the same owner.
    const mergeEdges = await db.select().from(s.addressBook).where(and(eq(s.addressBook.partyId, mergeId), eq(s.addressBook.status, 'active')));
    for (const e of mergeEdges) {
      const dupe = (await db.select().from(s.addressBook).where(and(eq(s.addressBook.ownerPersonId, e.ownerPersonId), eq(s.addressBook.partyId, keepId), eq(s.addressBook.status, 'active'))))[0];
      if (dupe) await db.update(s.addressBook).set({ status: 'archived', updatedBy: p.userId, updatedAt: now }).where(eq(s.addressBook.id, e.id));
      else await db.update(s.addressBook).set({ partyId: keepId, updatedBy: p.userId, updatedAt: now }).where(eq(s.addressBook.id, e.id));
    }
    await db.update(s.persons).set({ status: 'archived', updatedBy: p.userId, updatedAt: now }).where(eq(s.persons.id, mergeId));
  }

  /** Add the address-book edge (idempotent per owner+party). Returns whether it already existed. */
  async addEdge(circleId: string, p: Principal, owner: string, partyKind: 'person' | 'company', partyId: string, opts: { shared?: boolean; source?: string; sourceAccount?: string | null; notes?: string }): Promise<{ id: string; deduped: boolean }> {
    const db = this.router.db(p.region);
    const existing = (await db.select().from(s.addressBook).where(and(eq(s.addressBook.circleId, circleId), eq(s.addressBook.ownerPersonId, owner), eq(s.addressBook.partyId, partyId), eq(s.addressBook.status, 'active'))))[0];
    if (existing) return { id: existing.id, deduped: true };
    const now = Date.now();
    const id = rid('ab_');
    await db.insert(s.addressBook).values({
      id, circleId, region: p.region, ownerPersonId: owner, partyKind, partyId, scope: opts.shared ? 'circle' : 'personal',
      notes: opts.notes?.trim() || null, source: opts.source ?? 'manual', sourceAccount: opts.sourceAccount ?? null,
      status: 'active', createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
    });
    return { id, deduped: false };
  }

  // --- Rich contact details (the full Outlook/Google-Contacts field set) -----------------------
  // Stored structured on the party's `attributes.contact`; the flat emails[]/phones[] columns are
  // the NORMALISED PROJECTION kept in lockstep for the blind-index de-dup + search. Enriching a
  // contact never creates a duplicate — it grows the one golden record.

  private composeName(parts: ContactDetails['nameParts']): string {
    if (!parts) return '';
    return [parts.prefix, parts.first, parts.middle, parts.last, parts.suffix].map((x) => (x ?? '').trim()).filter(Boolean).join(' ').trim();
  }

  /** Persist the rich details onto a PERSON, project new emails/phones to columns + index. */
  async savePersonDetails(p: Principal, personId: string, details: ContactDetails): Promise<void> {
    const region = p.region;
    const db = this.router.db(region);
    const person = (await db.select().from(s.persons).where(eq(s.persons.id, personId)))[0];
    if (!person) return;
    const emails = dedupePoints(toContactPoints(details.emails, 'personal'));
    const phones = dedupePoints(toContactPoints(details.phones, 'mobile'));
    const websites = dedupePoints(toContactPoints(details.websites, 'website'));
    const dates = toContactPoints(details.dates, 'date');
    const contact: ContactDetails = {
      ...(details.nameParts ? { nameParts: details.nameParts } : {}),
      emails, phones,
      ...(details.addresses?.length ? { addresses: details.addresses } : {}),
      ...(websites.length ? { websites } : {}),
      ...(dates.length ? { dates } : {}),
      ...(details.jobTitle?.trim() ? { jobTitle: details.jobTitle.trim() } : {}),
      ...(details.department?.trim() ? { department: details.department.trim() } : {}),
      ...(details.companyName?.trim() ? { companyName: details.companyName.trim() } : {}),
      ...(details.companyId ? { companyId: details.companyId } : {}),
      ...(details.notes?.trim() ? { notes: details.notes.trim() } : {}),
    };
    const attributes = { ...((person.attributes as Record<string, unknown>) ?? {}), contact };
    const projE = [...new Set([...(person.emails ?? []), ...projectEmails(emails)])];
    const projP = [...new Set([...(person.phones ?? []), ...projectPhones(phones)])];
    const composed = this.composeName(details.nameParts);
    const displayName = person.personKind === 'external' && composed ? composed : person.displayName;
    await db.update(s.persons).set({ attributes, emails: projE, phones: projP, displayName, updatedBy: p.userId, updatedAt: Date.now() }).where(eq(s.persons.id, personId));
    for (const e of projectEmails(emails)) await db.insert(s.partyIdentifiers).values({ idKey: this.key(region, 'email', e), partyKind: 'person', partyId: personId, kind: 'email', circleId: person.circleId, region, createdAt: Date.now() }).onConflictDoNothing();
    for (const ph of projectPhones(phones)) await db.insert(s.partyIdentifiers).values({ idKey: this.key(region, 'phone', ph), partyKind: 'person', partyId: personId, kind: 'phone', circleId: person.circleId, region, createdAt: Date.now() }).onConflictDoNothing();
  }

  /** Persist the rich details onto a COMPANY (phones/emails/addresses/sector live in attributes). */
  async saveCompanyDetails(p: Principal, companyId: string, details: ContactDetails): Promise<void> {
    const db = this.router.db(p.region);
    const co = (await db.select().from(s.companies).where(eq(s.companies.id, companyId)))[0];
    if (!co) return;
    const contact: ContactDetails = {
      emails: dedupePoints(toContactPoints(details.emails, 'info')),
      phones: dedupePoints(toContactPoints(details.phones, 'main')),
      ...(details.addresses?.length ? { addresses: details.addresses } : {}),
      ...(details.websites?.length ? { websites: dedupePoints(toContactPoints(details.websites, 'website')) } : {}),
      ...(details.notes?.trim() ? { notes: details.notes.trim() } : {}),
    };
    const attributes = { ...((co.attributes as Record<string, unknown>) ?? {}), contact };
    await db.update(s.companies).set({ attributes, updatedBy: p.userId, updatedAt: Date.now() }).where(eq(s.companies.id, companyId));
  }

  /** Read the structured details for the editor; synthesise from flat columns if not yet enriched. */
  contactDetailsOf(row: { attributes?: unknown; emails?: string[] | null; phones?: string[] | null; domains?: string[] | null }, kind: 'person' | 'company'): ContactDetails {
    const attr = (row.attributes as Record<string, unknown>) ?? {};
    if (attr.contact) return attr.contact as ContactDetails;
    if (kind === 'person') return { emails: (row.emails ?? []).map((v) => ({ label: 'personal', value: v })), phones: (row.phones ?? []).map((v) => ({ label: 'mobile', value: v })) };
    return { websites: (row.domains ?? []).map((v) => ({ label: 'website', value: v })) };
  }
}
