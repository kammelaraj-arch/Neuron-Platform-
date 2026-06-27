import { Body, Controller, Delete, Get, Param, Post, UseGuards, BadRequestException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { RelationshipType, type CircleRole } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { CircleAccess } from '../access/circle-access';
import type { Principal } from '../auth/auth.service';
import { KeyService } from '../crypto/key.service';
import { EncryptionService } from '../crypto/encryption.service';
import { FamilyService, type AddFlow, type AddPersonInput } from './family.service';
import { AuthService } from '../auth/auth.service';
import { revealPersonNames, sealedPersonNameColumns, nameString, graphNameToken } from '../profile/person-names';
import { GraphRepo } from '../graph/graph-repo';
import { profileReference } from '@anvaya/domain';
import { regimesFor } from '../db/regime';
import * as s from '../db/schema';

interface AddMemberBody { name: string; relationship: string; role: CircleRole }
const rid = () => Math.random().toString(36).slice(2, 10);

const ADD_FLOWS: AddFlow[] = ['immediate', 'extended', 'social'];
const isRelType = (t: unknown): t is RelationshipType =>
  typeof t === 'string' && (Object.values(RelationshipType) as string[]).includes(t);

@Controller('circles/:circleId/members')
@UseGuards(AuthGuard)
export class FamilyController {
  constructor(private readonly router: RegionRouter, private readonly access: CircleAccess, private readonly keys: KeyService, private readonly crypto: EncryptionService, private readonly family: FamilyService, private readonly auth: AuthService) {}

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

  /** Disconnect a member / friend: remove them from the family roster and deactivate their
   *  relationship edges — the PROFILE and its documents are kept, and the same relationship can be
   *  added again later (re-adding reuses the kept record). A relationship is a link, not the person. */
  @Delete(':personId')
  async remove(@CurrentUser() p: Principal, @Param('circleId') circleId: string, @Param('personId') personId: string) {
    await this.access.assertManager(p, circleId);
    return this.family.disconnectMember(circleId, p, personId);
  }

  // --- Command pipeline: relationship-edge model + kinship + identity-resolution gate ----------

  /** Add a person via one of the three flows (immediate | extended | social), through the
   *  identity-resolution gate (Principle 0 — never duplicates a real human). */
  @Post('relatives')
  async addRelative(
    @CurrentUser() p: Principal,
    @Param('circleId') circleId: string,
    @Body() b: AddPersonInput & { flow?: string },
  ) {
    await this.access.assertMember(p, circleId);
    const flow = (ADD_FLOWS.includes(b.flow as AddFlow) ? b.flow : 'immediate') as AddFlow;
    if (!b.name?.trim()) throw new BadRequestException('A name is required');
    if (flow !== 'social' && b.relationshipType && !isRelType(b.relationshipType)) {
      throw new BadRequestException('Unknown relationship type');
    }
    const related = b.relatedToPersonId ?? (await this.access.callerPersonId(p));
    return this.family.addPerson(circleId, p, flow, { ...b, relatedToPersonId: related });
  }

  /** Caller's relatives in the circle, each with a DERIVED kinship label (English + Indian term). */
  @Get('relatives')
  async relatives(@CurrentUser() p: Principal, @Param('circleId') circleId: string) {
    await this.access.assertMember(p, circleId);
    return this.family.relatives(circleId, p);
  }

  /** The family GRAPH (nodes + edges) for the connected family-tree view. */
  @Get('graph')
  async graph(@CurrentUser() p: Principal, @Param('circleId') circleId: string) {
    await this.access.assertMember(p, circleId);
    return this.family.familyGraph(circleId, p);
  }

  /** The derived kinship label between the caller and one person. */
  @Get('kinship/:personId')
  async kinship(@CurrentUser() p: Principal, @Param('circleId') circleId: string, @Param('personId') personId: string) {
    await this.access.assertMember(p, circleId);
    return this.family.kinshipTo(circleId, p, personId);
  }

  /** Full profile-style detail for one member (revealed names, contacts, DOB, assurance, kinship). */
  @Get(':personId/detail')
  async memberDetail(@CurrentUser() p: Principal, @Param('circleId') circleId: string, @Param('personId') personId: string) {
    await this.access.assertMember(p, circleId);
    return this.family.memberDetail(circleId, p, personId);
  }

  /** RecordMarriage — open a spouse_of edge. */
  @Post('marriage')
  async marriage(@CurrentUser() p: Principal, @Param('circleId') circleId: string, @Body() b: { aId?: string; bId?: string; at?: number }) {
    await this.access.assertManager(p, circleId);
    if (!b.aId || !b.bId) throw new BadRequestException('aId and bId are required');
    const id = await this.family.recordMarriage(circleId, p, b.aId, b.bId, b.at);
    return { edgeId: id };
  }

  /** Invite a managed member to claim & self-manage their own record (returns a one-time link). */
  @Post(':personId/invite')
  async invite(@CurrentUser() p: Principal, @Param('circleId') circleId: string, @Param('personId') personId: string) {
    await this.access.assertManager(p, circleId);
    return this.family.invite(circleId, p, personId);
  }

  /** Provision an Anvaya account for a managed member — reserves the identity (prevents duplicate
   *  accounts) or raises a consent link request if a real human already holds that email. */
  @Post(':personId/account')
  async provisionAccount(@CurrentUser() p: Principal, @Param('circleId') circleId: string, @Param('personId') personId: string, @Body() b: { shareLevel?: 'basic' | 'full' }) {
    await this.access.assertManager(p, circleId);
    return this.auth.provisionManagedAccount(p, personId, b?.shareLevel);
  }

  /** Pending/active invitations in the circle. */
  @Get('invites')
  async invites(@CurrentUser() p: Principal, @Param('circleId') circleId: string) {
    await this.access.assertMember(p, circleId);
    return this.family.invites(circleId, p);
  }

  /** Revoke a pending invitation. */
  @Post('invites/:id/revoke')
  async revokeInvite(@CurrentUser() p: Principal, @Param('circleId') circleId: string, @Param('id') id: string) {
    await this.access.assertManager(p, circleId);
    return this.family.revokeInvite(circleId, p, id);
  }

  /** RecordDivorce — close the active spouse_of edge (never deletes it). */
  @Post('divorce')
  async divorce(@CurrentUser() p: Principal, @Param('circleId') circleId: string, @Body() b: { aId?: string; bId?: string; at?: number }) {
    await this.access.assertManager(p, circleId);
    if (!b.aId || !b.bId) throw new BadRequestException('aId and bId are required');
    return this.family.recordDivorce(circleId, p, b.aId, b.bId, b.at);
  }
}
