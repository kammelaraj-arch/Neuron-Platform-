import { Body, Controller, Get, NotFoundException, Param, Patch, UseGuards } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { CircleAccess } from '../access/circle-access';
import type { Principal } from '../auth/auth.service';
import { GraphRepo } from '../graph/graph-repo';
import { nameDobKey } from '@anvaya/domain';
import * as s from '../db/schema';

interface ProfilePatch {
  displayName?: string; legalFirstName?: string; surname?: string; maritalName?: string;
  attributes?: Record<string, unknown>;
}

@Controller()
@UseGuards(AuthGuard)
export class ProfileController {
  constructor(private readonly router: RegionRouter, private readonly access: CircleAccess) {}

  // The signed-in user's account summary: user + their person + circle.
  @Get('me')
  async me(@CurrentUser() p: Principal) {
    const db = this.router.db(p.region);
    // Identity is in the Common DB; the person row lives in the country cell.
    const user = (await this.router.common().select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    if (!user) throw new NotFoundException();
    const person = user.personId ? (await db.select().from(s.persons).where(eq(s.persons.id, user.personId)))[0] : undefined;
    const circleId = person?.circleId ?? null;
    return {
      user: { id: user.id, email: user.email, displayName: user.displayName, region: p.region, accountRef: user.accountRef ?? null },
      person: person ?? null,
      circleId,
    };
  }

  @Get('persons/:id')
  async getPerson(@CurrentUser() p: Principal, @Param('id') id: string) {
    const person = (await this.router.db(p.region).select().from(s.persons).where(eq(s.persons.id, id)))[0];
    if (!person) throw new NotFoundException();
    await this.access.assertMember(p, person.circleId);
    return person;
  }

  @Patch('persons/:id')
  async updatePerson(@CurrentUser() p: Principal, @Param('id') id: string, @Body() body: ProfilePatch) {
    const db = this.router.db(p.region);
    const person = (await db.select().from(s.persons).where(eq(s.persons.id, id)))[0];
    if (!person) throw new NotFoundException();
    await this.access.assertManager(p, person.circleId);
    const now = Date.now();
    await db.update(s.persons).set({
      ...(body.displayName !== undefined ? { displayName: body.displayName } : {}),
      ...(body.legalFirstName !== undefined ? { legalFirstName: body.legalFirstName } : {}),
      ...(body.surname !== undefined ? { surname: body.surname } : {}),
      ...(body.maritalName !== undefined ? { maritalName: body.maritalName } : {}),
      ...(body.attributes !== undefined ? { attributes: { ...(person.attributes as object), ...body.attributes } } : {}),
      updatedBy: p.userId, updatedAt: now,
    }).where(eq(s.persons.id, id));
    const name = body.displayName ?? person.displayName ?? `${person.legalFirstName ?? ''} ${person.surname ?? ''}`.trim();
    if (name) await new GraphRepo(this.router.graph(p.region)).upsertPerson({ id, circleId: person.circleId, name });

    // Soft (non-blocking) duplicate signal: warn if ANOTHER profile in the same circle shares
    // this name + date of birth (a likely duplicate of the same person). National-ID matches are
    // hard-blocked elsewhere; this is advisory only.
    const merged = { ...(person.attributes as Record<string, unknown>), ...(body.attributes ?? {}) };
    const key = nameDobKey(name, typeof merged.dob === 'string' ? merged.dob : undefined);
    let duplicateWarning: string | undefined;
    if (key) {
      const peers = await db.select().from(s.persons).where(eq(s.persons.circleId, person.circleId));
      const match = peers.find((q) => q.id !== id && nameDobKey(
        q.displayName ?? `${q.legalFirstName ?? ''} ${q.surname ?? ''}`.trim(),
        typeof (q.attributes as Record<string, unknown>)?.dob === 'string' ? (q.attributes as Record<string, string>).dob : undefined,
      ) === key);
      if (match) duplicateWarning = 'Another profile with the same name and date of birth already exists in this family — this may be a duplicate.';
    }
    return { ok: true, ...(duplicateWarning ? { duplicateWarning } : {}) };
  }
}
