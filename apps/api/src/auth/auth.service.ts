import { Injectable, ConflictException, UnauthorizedException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { createAccount } from '@anvaya/domain';
import type { RegionCode } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { GraphRepo } from '../graph/graph-repo';
import * as s from '../db/schema';

// Simple registration: display name, email, country (region), mobile, preferred language.
// Password is optional — signup establishes a session immediately; returning-user login
// via password (if set) or OTP (M2). Legal name / surname / etc. are enriched later in the
// profile sections, not at registration.
export interface SignupInput {
  displayName: string;
  email: string;
  region: RegionCode;
  mobile?: string;
  preferredLanguage?: string;
  password?: string;
  orgName?: string;
}

export interface Principal { userId: string; region: RegionCode }

const rid = () => Math.random().toString(36).slice(2, 10);

@Injectable()
export class AuthService {
  constructor(private readonly router: RegionRouter) {}

  async signup(input: SignupInput): Promise<Principal> {
    const region = input.region;
    const db = this.router.db(region);
    const existing = await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.username, input.email));
    if (existing.length) throw new ConflictException('An account with this email already exists');

    const now = Date.now();
    const orgName = input.orgName ?? `${input.displayName}'s family`;
    const acct = createAccount({
      organisationId: `org_${rid()}`, circleId: `c_${rid()}`, ownerPersonId: `p_${rid()}`, userId: `u_${rid()}`,
      orgName, ownerDisplayName: input.displayName, username: input.email, region, now,
    });
    // No password at registration → store an unusable random hash; user sets a password or
    // uses OTP later (mustChangePassword). If a password is supplied, hash it.
    const secret = input.password ?? `nologin_${rid()}${rid()}`;
    const passwordHash = await bcrypt.hash(secret, 10);

    await db.insert(s.organisations).values({ id: acct.organisation.id, name: acct.organisation.name, homeRegion: region, status: 'active', createdAt: now, updatedAt: now });
    await db.insert(s.circles).values({ circleId: acct.circle.circleId, organisationId: acct.organisation.id, circleType: 'family', region, createdAt: now });
    await db.insert(s.persons).values({ id: acct.ownerPersonId, circleId: acct.circle.circleId, region, displayName: input.displayName, mobile: input.mobile ?? null, preferredLanguage: input.preferredLanguage ?? null, attributes: { email: input.email }, createdAt: now, updatedAt: now });
    await db.insert(s.memberships).values({ id: `m_${rid()}`, personId: acct.ownerPersonId, circleId: acct.circle.circleId, role: 'owner', scope: ['*'], relationship: 'self', since: now });
    await db.insert(s.users).values({ id: acct.user.id, organisationId: acct.organisation.id, personId: acct.ownerPersonId, username: input.email, email: input.email, passwordHash, displayName: input.displayName, region, mustChangePassword: input.password === undefined, createdAt: now });

    // Mirror to the knowledge graph — best-effort. Postgres is the source of truth, so a
    // Neo4j hiccup (e.g. still starting up) must never fail a registration.
    try {
      await new GraphRepo(this.router.graph(region)).upsertPerson({ id: acct.ownerPersonId, circleId: acct.circle.circleId, name: input.displayName });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(`graph mirror skipped for ${acct.ownerPersonId}:`, err instanceof Error ? err.message : err);
    }

    return { userId: acct.user.id, region };
  }

  /** Locate the user across configured region cells (control-plane lookup) and verify. */
  async login(email: string, password: string): Promise<Principal> {
    for (const region of this.router.regions()) {
      const rows = await this.router.db(region).select().from(s.users).where(eq(s.users.username, email));
      const user = rows[0];
      if (user && (await bcrypt.compare(password, user.passwordHash))) {
        await this.router.db(region).update(s.users).set({ lastLogin: Date.now() }).where(eq(s.users.id, user.id));
        return { userId: user.id, region };
      }
    }
    throw new UnauthorizedException('Invalid email or password');
  }

  async me(p: Principal): Promise<{ id: string; email: string; displayName: string | null; region: RegionCode; circleId: string | null; personId: string | null }> {
    const rows = await this.router.db(p.region).select().from(s.users).where(eq(s.users.id, p.userId));
    const user = rows[0];
    if (!user) throw new UnauthorizedException();
    const circle = user.personId
      ? (await this.router.db(p.region).select({ circleId: s.memberships.circleId }).from(s.memberships).where(eq(s.memberships.personId, user.personId)))[0]
      : undefined;
    return { id: user.id, email: user.email, displayName: user.displayName, region: p.region, circleId: circle?.circleId ?? null, personId: user.personId ?? null };
  }
}
