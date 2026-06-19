import { Body, Controller, Get, Post, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { CircleAccess } from '../access/circle-access';
import type { Principal } from '../auth/auth.service';
import * as s from '../db/schema';

// Information Library records — the family's life information filed by category/type.
// Region-routed + circle-scoped: a caller only ever reads/writes their own circle's
// records (the home-region cell), enforced server-side.
interface CreateRecordBody {
  category: string;
  type: string;
  title: string;
  data?: Record<string, unknown>;
  personId?: string;
}

const rid = () => Math.random().toString(36).slice(2, 10);

@Controller('records')
@UseGuards(AuthGuard)
export class RecordsController {
  constructor(private readonly router: RegionRouter, private readonly access: CircleAccess) {}

  /** The caller's circle (owner's family circle), derived from their membership. */
  private async callerCircle(p: Principal): Promise<string> {
    const personId = await this.access.callerPersonId(p);
    const ms = (await this.router.db(p.region).select({ circleId: s.memberships.circleId }).from(s.memberships).where(eq(s.memberships.personId, personId)))[0];
    if (!ms) throw new BadRequestException('No circle for this account');
    return ms.circleId;
  }

  @Get()
  async list(@CurrentUser() p: Principal, @Query('category') category?: string, @Query('type') type?: string) {
    const circleId = await this.callerCircle(p);
    const db = this.router.db(p.region);
    const where = [eq(s.records.circleId, circleId)];
    if (category) where.push(eq(s.records.category, category));
    if (type) where.push(eq(s.records.type, type));
    const rows = await db.select().from(s.records).where(and(...where));
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  }

  /** Per-category/type counts for the circle — powers the library tree badges. */
  @Get('counts')
  async counts(@CurrentUser() p: Principal) {
    const circleId = await this.callerCircle(p);
    const rows = await this.router.db(p.region).select().from(s.records).where(eq(s.records.circleId, circleId));
    const counts: Record<string, number> = {};
    for (const r of rows) counts[`${r.category}.${r.type}`] = (counts[`${r.category}.${r.type}`] ?? 0) + 1;
    return counts;
  }

  @Post()
  async create(@CurrentUser() p: Principal, @Body() body: CreateRecordBody) {
    if (!body.category || !body.type || !body.title?.trim()) {
      throw new BadRequestException('category, type and title are required');
    }
    const circleId = await this.callerCircle(p);
    await this.access.assertMember(p, circleId);
    const now = Date.now();
    const id = `rec_${rid()}`;
    await this.router.db(p.region).insert(s.records).values({
      id, circleId, region: p.region, personId: body.personId ?? null,
      category: body.category, type: body.type, title: body.title.trim(),
      data: body.data ?? {}, createdBy: p.userId, createdAt: now, updatedAt: now,
    });
    return { id, circleId, category: body.category, type: body.type, title: body.title.trim(), data: body.data ?? {}, personId: body.personId ?? null, createdAt: now, updatedAt: now };
  }
}
