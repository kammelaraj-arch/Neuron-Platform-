import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards, BadRequestException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { CircleAccess } from '../access/circle-access';
import type { Principal } from '../auth/auth.service';
import * as s from '../db/schema';

// Contacts — the family address book of EXTERNAL people/organisations (family MEMBERS are
// `persons`). Personal by default (ownerScope 'person', visible only to its owner) and optionally
// shared with the whole family (ownerScope 'circle'). Region-routed + circle-scoped; the server is
// the sole authority for what each member can see (own personal contacts + the circle-shared ones).
interface ContactBody {
  name?: string;
  organisation?: string;
  emails?: string[];
  phones?: string[];
  notes?: string;
  /** true = shared with the family circle; false/absent = personal to the caller. */
  shared?: boolean;
  /** Optional link to a family member (persons.id). */
  linkedPersonId?: string | null;
}

const cid = () => 'ct_' + Math.random().toString(36).slice(2, 12);
const clean = (xs: unknown): string[] => Array.isArray(xs) ? xs.map((x) => String(x).trim()).filter(Boolean) : [];
const view = (r: typeof s.contacts.$inferSelect) => ({
  id: r.id, name: r.name ?? '', organisation: r.organisation ?? '', emails: r.emails ?? [], phones: r.phones ?? [],
  notes: r.notes ?? '', shared: r.ownerScope === 'circle', ownerPersonId: r.ownerPersonId,
  linkedPersonId: r.linkedPersonId ?? null, source: r.source, sourceAccount: r.sourceAccount ?? null, updatedAt: r.updatedAt,
});

@Controller('contacts')
@UseGuards(AuthGuard)
export class ContactsController {
  constructor(private readonly router: RegionRouter, private readonly access: CircleAccess) {}

  /** Contacts the caller may see: their own personal ones + everything shared with the circle. */
  @Get()
  async list(@CurrentUser() p: Principal) {
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const rows = await this.router.db(p.region).select().from(s.contacts).where(and(eq(s.contacts.circleId, circleId), eq(s.contacts.status, 'active')));
    const visible = rows.filter((r) => r.ownerScope === 'circle' || r.ownerPersonId === me);
    visible.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
    return { count: visible.length, contacts: visible.map(view) };
  }

  @Post()
  async create(@CurrentUser() p: Principal, @Body() body: ContactBody) {
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    if (!body?.name?.trim() && !clean(body?.emails).length && !clean(body?.phones).length) {
      throw new BadRequestException('Give the contact a name, email or phone.');
    }
    const now = Date.now();
    const id = cid();
    await this.router.db(p.region).insert(s.contacts).values({
      id, circleId, region: p.region, ownerPersonId: me, ownerScope: body.shared ? 'circle' : 'person',
      ...(body.linkedPersonId ? { linkedPersonId: body.linkedPersonId } : {}),
      name: body.name?.trim() ?? null, organisation: body.organisation?.trim() ?? null,
      emails: clean(body.emails), phones: clean(body.phones), notes: body.notes?.trim() ?? null,
      source: 'manual', status: 'active', createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
    });
    return { ok: true, id };
  }

  /** Save a contact straight from an email (the "add sender to contacts" action). Dedupes on email
   *  within the circle so the same sender isn't stored twice. */
  @Post('from-email')
  async fromEmail(@CurrentUser() p: Principal, @Body() body: { name?: string; email?: string; account?: string; shared?: boolean }) {
    const email = (body?.email ?? '').trim().toLowerCase();
    if (!email) throw new BadRequestException('No sender email to save.');
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const existing = (await this.router.db(p.region).select().from(s.contacts).where(and(eq(s.contacts.circleId, circleId), eq(s.contacts.status, 'active'))))
      .find((r) => (r.emails ?? []).some((e) => e.toLowerCase() === email) && (r.ownerScope === 'circle' || r.ownerPersonId === me));
    if (existing) return { ok: true, id: existing.id, deduped: true };
    const now = Date.now();
    const id = cid();
    await this.router.db(p.region).insert(s.contacts).values({
      id, circleId, region: p.region, ownerPersonId: me, ownerScope: body.shared ? 'circle' : 'person',
      name: body.name?.trim() || email, emails: [email], phones: [],
      source: 'email', sourceAccount: body.account ?? null, status: 'active',
      createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
    });
    return { ok: true, id, deduped: false };
  }

  @Patch(':id')
  async update(@CurrentUser() p: Principal, @Param('id') id: string, @Body() body: ContactBody) {
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const row = (await this.router.db(p.region).select().from(s.contacts).where(and(eq(s.contacts.id, id), eq(s.contacts.circleId, circleId))))[0];
    if (!row) throw new NotFoundException('Contact not found');
    // Only the owner can edit a personal contact; any member can edit a circle-shared one.
    if (row.ownerScope === 'person' && row.ownerPersonId !== me) throw new NotFoundException('Contact not found');
    const patch: Partial<typeof s.contacts.$inferInsert> = { updatedBy: p.userId, updatedAt: Date.now() };
    if (body.name !== undefined) patch.name = body.name.trim() || null;
    if (body.organisation !== undefined) patch.organisation = body.organisation.trim() || null;
    if (body.emails !== undefined) patch.emails = clean(body.emails);
    if (body.phones !== undefined) patch.phones = clean(body.phones);
    if (body.notes !== undefined) patch.notes = body.notes.trim() || null;
    if (body.shared !== undefined) patch.ownerScope = body.shared ? 'circle' : 'person';
    if (body.linkedPersonId !== undefined) patch.linkedPersonId = body.linkedPersonId || null;
    await this.router.db(p.region).update(s.contacts).set(patch).where(eq(s.contacts.id, id));
    return { ok: true };
  }

  @Delete(':id')
  async remove(@CurrentUser() p: Principal, @Param('id') id: string) {
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const row = (await this.router.db(p.region).select().from(s.contacts).where(and(eq(s.contacts.id, id), eq(s.contacts.circleId, circleId))))[0];
    if (!row) throw new NotFoundException('Contact not found');
    if (row.ownerScope === 'person' && row.ownerPersonId !== me) throw new NotFoundException('Contact not found');
    await this.router.db(p.region).update(s.contacts).set({ status: 'archived', updatedBy: p.userId, updatedAt: Date.now() }).where(eq(s.contacts.id, id));
    return { ok: true };
  }
}
