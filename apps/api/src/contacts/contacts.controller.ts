import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards, BadRequestException, NotFoundException } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { CircleAccess } from '../access/circle-access';
import { ContactsService } from './contacts.service';
import { normalizeEmail, toContactPoints, type ContactDetails } from '@anvaya/domain';
import type { Principal } from '../auth/auth.service';
import * as s from '../db/schema';

// Contacts = the family address book on the GOLDEN-RECORD model. A contact is an `address_book`
// EDGE pointing at a Person (humans: member|external) OR a Company (the local company directory).
// Identity lives on persons/companies ONCE and is de-duplicated via the party_identifiers blind
// index. Personal by default; shareable to the circle. The dedup/edge writes go through ContactsService.
const clean = (xs: unknown): string[] => (Array.isArray(xs) ? xs.map((x) => String(x).trim()).filter(Boolean) : []);

// Rich contact payload (Outlook/Google-Contacts shape). Emails/phones/websites may arrive as plain
// strings OR labelled {label,value,primary}; addresses/dates are structured. All optional so a
// contact can start minimal and be enriched.
interface ContactBody {
  name?: string;
  nameParts?: ContactDetails['nameParts'];
  emails?: unknown[];
  phones?: unknown[];
  websites?: unknown[];
  addresses?: ContactDetails['addresses'];
  dates?: ContactDetails['dates'];
  jobTitle?: string;
  department?: string;
  companyName?: string;
  companyId?: string;
  domains?: string[];
  notes?: string;
  shared?: boolean;
}

@Controller('contacts')
@UseGuards(AuthGuard)
export class ContactsController {
  constructor(
    private readonly router: RegionRouter,
    private readonly access: CircleAccess,
    private readonly svc: ContactsService,
  ) {}

  /** Contacts the caller may see: their own personal ones + everything shared with the circle. */
  @Get()
  async list(@CurrentUser() p: Principal) {
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const db = this.router.db(p.region);
    const rows = (await db.select().from(s.addressBook).where(and(eq(s.addressBook.circleId, circleId), eq(s.addressBook.status, 'active'))))
      .filter((r) => r.scope === 'circle' || r.ownerPersonId === me);
    const personIds = [...new Set(rows.filter((r) => r.partyKind === 'person').map((r) => r.partyId))];
    const companyIds = [...new Set(rows.filter((r) => r.partyKind === 'company').map((r) => r.partyId))];
    const persons = personIds.length ? await db.select().from(s.persons).where(inArray(s.persons.id, personIds)) : [];
    const companies = companyIds.length ? await db.select().from(s.companies).where(inArray(s.companies.id, companyIds)) : [];
    const pmap = new Map(persons.map((x) => [x.id, x]));
    const cmap = new Map(companies.map((x) => [x.id, x]));
    const contacts = rows.map((r) => {
      if (r.partyKind === 'person') {
        const pr = pmap.get(r.partyId);
        return { id: r.id, kind: 'person', partyId: r.partyId, name: pr?.displayName ?? '', organisation: '', emails: pr?.emails ?? [], phones: pr?.phones ?? [], domains: [], notes: r.notes ?? '', shared: r.scope === 'circle', source: r.source, updatedAt: r.updatedAt, isMember: pr?.personKind === 'member', verified: false };
      }
      const co = cmap.get(r.partyId);
      return { id: r.id, kind: 'company', partyId: r.partyId, name: co?.name ?? '', organisation: co?.name ?? '', emails: [], phones: [], domains: co?.domains ?? [], notes: r.notes ?? '', shared: r.scope === 'circle', source: r.source, updatedAt: r.updatedAt, isMember: false, verified: co?.verified ?? false };
    }).filter((c) => c.name || c.emails.length);
    contacts.sort((a, b) => a.name.localeCompare(b.name));
    return { count: contacts.length, contacts };
  }

  /** Create / save a PERSON contact (de-duplicated to one Person) with the full field set. */
  @Post()
  async create(@CurrentUser() p: Principal, @Body() body: ContactBody) {
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const emails = toContactPoints(body?.emails, 'personal');
    const phones = toContactPoints(body?.phones, 'mobile');
    const name = (body?.name ?? '').trim();
    if (!name && !emails.length && !phones.length) throw new BadRequestException('Give the contact a name, email or phone.');
    const personId = await this.svc.resolvePerson(circleId, p, { name, emails: emails.map((x) => x.value), phones: phones.map((x) => x.value) });
    await this.svc.savePersonDetails(p, personId, this.detailsFrom(body, emails, phones));
    const r = await this.svc.addEdge(circleId, p, me, 'person', personId, { shared: body.shared, notes: body.notes });
    return { ok: true, id: r.id, deduped: r.deduped };
  }

  /** Create / save a COMPANY contact (de-duplicated + verified via federation) with rich fields. */
  @Post('company')
  async createCompany(@CurrentUser() p: Principal, @Body() body: ContactBody) {
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    if (!body?.name?.trim() && !clean(body?.domains).length) throw new BadRequestException('Give the company a name or a domain.');
    const companyId = await this.svc.resolveCompany(circleId, p, { name: body.name, domains: clean(body.domains), notes: body.notes });
    await this.svc.saveCompanyDetails(p, companyId, this.detailsFrom(body, toContactPoints(body?.emails, 'info'), toContactPoints(body?.phones, 'main')));
    const r = await this.svc.addEdge(circleId, p, me, 'company', companyId, { shared: body.shared, notes: body.notes });
    return { ok: true, id: r.id, deduped: r.deduped };
  }

  /** Save a contact straight from an email — de-dupes to the existing Person if the sender is known. */
  @Post('from-email')
  async fromEmail(@CurrentUser() p: Principal, @Body() body: { name?: string; email?: string; account?: string; shared?: boolean }) {
    const email = normalizeEmail(body?.email);
    if (!email) throw new BadRequestException('No sender email to save.');
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const personId = await this.svc.resolvePerson(circleId, p, { name: body.name, emails: [email] });
    const r = await this.svc.addEdge(circleId, p, me, 'person', personId, { shared: body.shared, source: 'email', sourceAccount: body.account ?? null });
    return { ok: true, id: r.id, deduped: r.deduped };
  }

  /** Possible duplicate people (same name, filed separately) for the user to review and merge. */
  @Get('duplicates')
  async duplicates(@CurrentUser() p: Principal) {
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const groups = await this.svc.findDuplicates(circleId, p, me);
    return { count: groups.length, groups };
  }

  /** Merge two people into one golden record (keepId wins; mergeId is folded in and archived). */
  @Post('merge')
  async merge(@CurrentUser() p: Principal, @Body() body: { keepId?: string; mergeId?: string }) {
    if (!body?.keepId || !body?.mergeId) throw new BadRequestException('keepId and mergeId are required');
    const circleId = await this.access.callerCircle(p);
    try { await this.svc.mergePersons(circleId, p, body.keepId, body.mergeId); return { ok: true }; }
    catch (e) { throw new BadRequestException(e instanceof Error ? e.message : 'Could not merge.'); }
  }

  /** Full structured details for the edit form (the list endpoint only returns a summary). */
  @Get(':id')
  async detail(@CurrentUser() p: Principal, @Param('id') id: string) {
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const db = this.router.db(p.region);
    const row = (await db.select().from(s.addressBook).where(and(eq(s.addressBook.id, id), eq(s.addressBook.circleId, circleId))))[0];
    if (!row || (row.scope === 'personal' && row.ownerPersonId !== me)) throw new NotFoundException('Contact not found');
    if (row.partyKind === 'person') {
      const pr = (await db.select().from(s.persons).where(eq(s.persons.id, row.partyId)))[0];
      return { id: row.id, kind: 'person', name: pr?.displayName ?? '', shared: row.scope === 'circle', isMember: pr?.personKind === 'member', details: this.svc.contactDetailsOf(pr ?? {}, 'person') };
    }
    const co = (await db.select().from(s.companies).where(eq(s.companies.id, row.partyId)))[0];
    return { id: row.id, kind: 'company', name: co?.name ?? '', shared: row.scope === 'circle', verified: co?.verified ?? false, domains: co?.domains ?? [], details: this.svc.contactDetailsOf(co ?? {}, 'company') };
  }

  @Patch(':id')
  async update(@CurrentUser() p: Principal, @Param('id') id: string, @Body() body: ContactBody) {
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const db = this.router.db(p.region);
    const row = (await db.select().from(s.addressBook).where(and(eq(s.addressBook.id, id), eq(s.addressBook.circleId, circleId))))[0];
    if (!row || (row.scope === 'personal' && row.ownerPersonId !== me)) throw new NotFoundException('Contact not found');
    // Enrich the underlying golden record when rich fields are supplied (no duplicate is created).
    const hasDetails = body.emails || body.phones || body.addresses || body.websites || body.dates || body.nameParts || body.jobTitle !== undefined || body.companyName !== undefined || body.notes !== undefined;
    if (hasDetails) {
      const emailLabel = row.partyKind === 'company' ? 'info' : 'personal';
      const phoneLabel = row.partyKind === 'company' ? 'main' : 'mobile';
      const details = this.detailsFrom(body, toContactPoints(body.emails, emailLabel), toContactPoints(body.phones, phoneLabel));
      if (row.partyKind === 'person') await this.svc.savePersonDetails(p, row.partyId, details);
      else await this.svc.saveCompanyDetails(p, row.partyId, details);
    }
    const patch: Partial<typeof s.addressBook.$inferInsert> = { updatedBy: p.userId, updatedAt: Date.now() };
    if (body.notes !== undefined) patch.notes = body.notes.trim() || null;
    if (body.shared !== undefined) patch.scope = body.shared ? 'circle' : 'personal';
    await db.update(s.addressBook).set(patch).where(eq(s.addressBook.id, id));
    return { ok: true };
  }

  /** Assemble a ContactDetails from the rich body + already-parsed email/phone points. */
  private detailsFrom(body: ContactBody, emails: ContactDetails['emails'], phones: ContactDetails['phones']): ContactDetails {
    return {
      ...(body.nameParts ? { nameParts: body.nameParts } : {}),
      emails, phones,
      ...(Array.isArray(body.websites) ? { websites: toContactPoints(body.websites, 'website') } : {}),
      ...(body.addresses ? { addresses: body.addresses } : {}),
      ...(body.dates ? { dates: body.dates } : {}),
      ...(body.jobTitle !== undefined ? { jobTitle: body.jobTitle } : {}),
      ...(body.department !== undefined ? { department: body.department } : {}),
      ...(body.companyName !== undefined ? { companyName: body.companyName } : {}),
      ...(body.companyId ? { companyId: body.companyId } : {}),
      ...(body.notes !== undefined ? { notes: body.notes } : {}),
    };
  }

  @Delete(':id')
  async remove(@CurrentUser() p: Principal, @Param('id') id: string) {
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const db = this.router.db(p.region);
    const row = (await db.select().from(s.addressBook).where(and(eq(s.addressBook.id, id), eq(s.addressBook.circleId, circleId))))[0];
    if (!row || (row.scope === 'personal' && row.ownerPersonId !== me)) throw new NotFoundException('Contact not found');
    await db.update(s.addressBook).set({ status: 'archived', updatedBy: p.userId, updatedAt: Date.now() }).where(eq(s.addressBook.id, id));
    return { ok: true };
  }
}
