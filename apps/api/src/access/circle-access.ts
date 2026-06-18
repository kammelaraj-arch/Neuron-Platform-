import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Membership, CircleRole } from '@anvaya/contracts';
import { canManageCircle, membersOf } from '@anvaya/domain';
import { RegionRouter } from '../db/region-router';
import type { Principal } from '../auth/auth.service';
import * as s from '../db/schema';

// Resolves the caller's identity and enforces circle membership/management — the server-
// side access gate. Region-routed: all reads use the caller's home-region cell.
@Injectable()
export class CircleAccess {
  constructor(private readonly router: RegionRouter) {}

  async callerPersonId(p: Principal): Promise<string> {
    const rows = await this.router.db(p.region).select({ personId: s.users.personId }).from(s.users).where(eq(s.users.id, p.userId));
    const personId = rows[0]?.personId;
    if (!personId) throw new NotFoundException('No person linked to this account');
    return personId;
  }

  async membershipsOf(p: Principal, circleId: string): Promise<Membership[]> {
    const rows = await this.router.db(p.region).select().from(s.memberships).where(eq(s.memberships.circleId, circleId));
    return rows.map((r) => ({ personId: r.personId, circleId: r.circleId, role: r.role as CircleRole, scope: r.scope, since: r.since }));
  }

  async assertMember(p: Principal, circleId: string): Promise<void> {
    const personId = await this.callerPersonId(p);
    const ms = await this.membershipsOf(p, circleId);
    if (!membersOf(ms, circleId).some((m) => m.personId === personId)) {
      throw new ForbiddenException('Not a member of this circle');
    }
  }

  async assertManager(p: Principal, circleId: string): Promise<void> {
    const personId = await this.callerPersonId(p);
    const ms = await this.membershipsOf(p, circleId);
    if (!canManageCircle(ms, circleId, personId)) {
      throw new ForbiddenException('Only an owner or admin can manage this circle');
    }
  }
}
