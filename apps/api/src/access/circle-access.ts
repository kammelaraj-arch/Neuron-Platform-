import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Membership, CircleRole } from '@anvaya/contracts';
import { canManageCircle, membersOf } from '@anvaya/domain';
import { RegionRouter } from '../db/region-router';
import { AuthService, type Principal } from '../auth/auth.service';
import * as s from '../db/schema';

// Resolves the caller's identity and enforces circle membership/management — the server-
// side access gate. Region-routed: all reads use the caller's home-region cell. A login can
// own several region-accounts; the ACTIVE account (from the session) decides which circle
// and person every request operates on.
@Injectable()
export class CircleAccess {
  constructor(private readonly router: RegionRouter, private readonly auth: AuthService) {}

  /** The person id of the caller's ACTIVE account (not just their default login person). */
  async callerPersonId(p: Principal): Promise<string> {
    const acct = await this.auth.activeAccount(p);
    if (!acct.personId) throw new NotFoundException('No person linked to this account');
    return acct.personId;
  }

  /** The circle of the caller's ACTIVE account. */
  async callerCircle(p: Principal): Promise<string> {
    const acct = await this.auth.activeAccount(p);
    return acct.circleId;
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

  /** Non-throwing manager check — used to compute (not enforce) the caller's permission grant. */
  async isManager(p: Principal, circleId: string): Promise<boolean> {
    const personId = await this.callerPersonId(p);
    const ms = await this.membershipsOf(p, circleId);
    return canManageCircle(ms, circleId, personId);
  }
}
