import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { CircleRole } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { CircleAccess } from '../access/circle-access';
import type { Principal } from '../auth/auth.service';
import { KeyService } from '../crypto/key.service';
import { EncryptionService } from '../crypto/encryption.service';
import { revealPersonNames, sealedPersonNameColumns, nameString, graphNameToken } from '../profile/person-names';
import { GraphRepo } from '../graph/graph-repo';
import { profileReference } from '@anvaya/domain';
import { regimesFor } from '../db/regime';
import * as s from '../db/schema';

interface AddMemberBody { name: string; relationship: string; role: CircleRole }
const rid = () => Math.random().toString(36).slice(2, 10);

@Controller('circles/:circleId/members')
@UseGuards(AuthGuard)
export class FamilyController {
  constructor(private readonly router: RegionRouter, private readonly access: CircleAccess, private readonly keys: KeyService, private readonly crypto: EncryptionService) {}

  @Get()
  async list(@CurrentUser() p: Principal, @Param('circleId') circleId: string) {
    await this.access.assertMember(p, circleId);
    const db = this.router.db(p.region);
    const members = await db.select().from(s.memberships).where(eq(s.memberships.circleId, circleId));
    const persons = await db.select().from(s.persons).where(eq(s.persons.circleId, circleId));
    const byId = new Map(persons.map((x) => [x.id, x]));
    return Promise.all(members.map(async (m) => {
      const person = byId.get(m.personId);
      const name = person ? nameString(await revealPersonNames(this.keys, person)) : '';
      return { personId: m.personId, role: m.role, relationship: m.relationship, scope: m.scope, since: m.since, name };
    }));
  }

  @Post()
  async add(@CurrentUser() p: Principal, @Param('circleId') circleId: string, @Body() b: AddMemberBody) {
    await this.access.assertManager(p, circleId);
    const db = this.router.db(p.region);
    const now = Date.now();
    const personId = `p_${rid()}`;
    const names = await sealedPersonNameColumns(this.keys, p.region, personId, { displayName: b.name, legalFirstName: null, surname: null, maritalName: null });
    await db.insert(s.persons).values({ id: personId, circleId, region: p.region, profileRef: profileReference(p.region), ...names, compliance: regimesFor(p.region), status: 'active', createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now });
    await db.insert(s.memberships).values({ id: `m_${rid()}`, personId, circleId, role: b.role, scope: ['identity'], relationship: b.relationship, since: now, status: 'active', createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now });
    await new GraphRepo(this.router.graph(p.region)).upsertPerson({ id: personId, circleId, nameToken: graphNameToken(this.crypto, p.region, b.name) });
    return { personId, name: b.name, role: b.role, relationship: b.relationship };
  }

  @Delete(':personId')
  async remove(@CurrentUser() p: Principal, @Param('circleId') circleId: string, @Param('personId') personId: string) {
    await this.access.assertManager(p, circleId);
    const db = this.router.db(p.region);
    await db.delete(s.memberships).where(and(eq(s.memberships.circleId, circleId), eq(s.memberships.personId, personId)));
    return { ok: true };
  }
}
