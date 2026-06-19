import { Injectable, ConflictException, UnauthorizedException, BadRequestException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { createAccount } from '@anvaya/domain';
import type { RegionCode, EnvelopeEnvelope } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { GraphRepo } from '../graph/graph-repo';
import { EncryptionService } from '../crypto/encryption.service';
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

export interface Principal { userId: string; region: RegionCode; circleId?: string }

export interface AccountSummary { circleId: string; region: RegionCode; label: string; isDefault: boolean }

const rid = () => Math.random().toString(36).slice(2, 10);
const REGIONS: RegionCode[] = ['IN', 'UK', 'US'];

@Injectable()
export class AuthService {
  constructor(private readonly router: RegionRouter, private readonly crypto: EncryptionService) {}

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
    // Register this as the login's default account (the switcher lists user_accounts).
    await db.insert(s.userAccounts).values({ userId: acct.user.id, circleId: acct.circle.circleId, organisationId: acct.organisation.id, personId: acct.ownerPersonId, region, label: orgName, isDefault: true, createdAt: now });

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

  /** Shared-DB handle for control-plane lookups (user_accounts span regions in one cell). */
  private anyDb() {
    return this.router.db(this.router.defaultRegion);
  }

  /** Backfill a default account row for logins created before multi-account existed. */
  private async ensureDefaultAccount(userId: string): Promise<void> {
    const db = this.anyDb();
    const existing = await db.select().from(s.userAccounts).where(eq(s.userAccounts.userId, userId));
    if (existing.length) return;
    const user = (await db.select().from(s.users).where(eq(s.users.id, userId)))[0];
    if (!user?.personId) return;
    const ms = (await db.select({ circleId: s.memberships.circleId }).from(s.memberships).where(eq(s.memberships.personId, user.personId)))[0];
    if (!ms) return;
    await db.insert(s.userAccounts).values({
      userId, circleId: ms.circleId, organisationId: user.organisationId, personId: user.personId,
      region: user.region as RegionCode, label: user.displayName ?? 'My family', isDefault: true, createdAt: Date.now(),
    }).onConflictDoNothing();
  }

  /** Resolve the caller's ACTIVE account (by session circleId, else their default). */
  async activeAccount(p: Principal): Promise<{ circleId: string; personId: string; region: RegionCode; organisationId: string }> {
    await this.ensureDefaultAccount(p.userId);
    const db = this.anyDb();
    const rows = await db.select().from(s.userAccounts).where(eq(s.userAccounts.userId, p.userId));
    if (!rows.length) throw new UnauthorizedException();
    const row = (p.circleId && rows.find((r) => r.circleId === p.circleId)) || rows.find((r) => r.isDefault) || rows[0]!;
    return { circleId: row.circleId, personId: row.personId, region: row.region as RegionCode, organisationId: row.organisationId };
  }

  /** All accounts this login can switch between. */
  async accounts(p: Principal): Promise<AccountSummary[]> {
    await this.ensureDefaultAccount(p.userId);
    const rows = await this.anyDb().select().from(s.userAccounts).where(eq(s.userAccounts.userId, p.userId));
    return rows.map((r) => ({ circleId: r.circleId, region: r.region as RegionCode, label: r.label, isDefault: r.isDefault }));
  }

  /** Create an additional account in another country, owned by the same login. */
  async addAccount(p: Principal, region: RegionCode, label: string): Promise<Principal> {
    if (!REGIONS.includes(region)) throw new BadRequestException('Unknown region');
    const db = this.anyDb();
    const user = (await db.select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    if (!user) throw new UnauthorizedException();
    const now = Date.now();
    const orgId = `org_${rid()}`;
    const circleId = `c_${rid()}`;
    const personId = `p_${rid()}`;
    await db.insert(s.organisations).values({ id: orgId, name: label, homeRegion: region, status: 'active', createdAt: now, updatedAt: now });
    await db.insert(s.circles).values({ circleId, organisationId: orgId, circleType: 'family', region, createdAt: now });
    await db.insert(s.persons).values({ id: personId, circleId, region, displayName: user.displayName, attributes: { email: user.email }, createdAt: now, updatedAt: now });
    await db.insert(s.memberships).values({ id: `m_${rid()}`, personId, circleId, role: 'owner', scope: ['*'], relationship: 'self', since: now });
    await db.insert(s.userAccounts).values({ userId: p.userId, circleId, organisationId: orgId, personId, region, label, isDefault: false, createdAt: now });
    return { userId: p.userId, region, circleId };
  }

  /** Switch the active account; returns the principal to re-issue the session cookie. */
  async switchAccount(p: Principal, circleId: string): Promise<Principal> {
    const rows = await this.anyDb().select().from(s.userAccounts).where(eq(s.userAccounts.userId, p.userId));
    const row = rows.find((r) => r.circleId === circleId);
    if (!row) throw new BadRequestException('Not one of your accounts');
    return { userId: p.userId, region: row.region as RegionCode, circleId: row.circleId };
  }

  async me(p: Principal): Promise<{ id: string; email: string; displayName: string | null; region: RegionCode; circleId: string | null; personId: string | null }> {
    const user = (await this.anyDb().select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    if (!user) throw new UnauthorizedException();
    const acct = await this.activeAccount(p);
    return { id: user.id, email: user.email, displayName: user.displayName, region: acct.region, circleId: acct.circleId, personId: acct.personId };
  }

  /**
   * Change the account's home region (country). Retags every personal row for the
   * caller's circle AND RE-SEALS encrypted record data/files under the new region's AAD
   * (the ciphertext is bound to its region, so a plain retag would make it un-decryptable).
   * Single shared DB today, so reads work before/after; returns the new principal so the
   * caller can re-issue the session cookie.
   */
  async changeRegion(p: Principal, region: RegionCode): Promise<Principal> {
    if (!REGIONS.includes(region)) throw new BadRequestException('Unknown region');
    const db = this.router.db(p.region);
    const user = (await db.select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    if (!user?.personId) throw new UnauthorizedException();
    const ms = (await db.select({ circleId: s.memberships.circleId }).from(s.memberships).where(eq(s.memberships.personId, user.personId)))[0];
    if (!ms) throw new BadRequestException('No circle for this account');
    const circleId = ms.circleId;
    if (region === p.region) return p;

    // Re-seal encrypted records + files for this circle under the new region's AAD.
    const recs = await db.select().from(s.records).where(eq(s.records.circleId, circleId));
    for (const r of recs) {
      const d = r.data as { __sealed?: EnvelopeEnvelope } | null;
      if (d && d.__sealed) {
        try {
          const plain = this.crypto.openJson<Record<string, unknown>>(d.__sealed, `record:${r.id}:${r.region}`);
          const resealed = { __sealed: this.crypto.sealJson(plain, region, `record:${r.id}:${region}`) };
          await db.update(s.records).set({ data: resealed, region }).where(eq(s.records.id, r.id));
          continue;
        } catch {
          /* leave data as-is if it can't be opened */
        }
      }
      await db.update(s.records).set({ region }).where(eq(s.records.id, r.id));
    }
    const files = await db.select().from(s.recordFiles).where(eq(s.recordFiles.circleId, circleId));
    for (const f of files) {
      try {
        const env = JSON.parse(f.dataBase64) as EnvelopeEnvelope;
        if (env && (env as { key?: unknown }).key) {
          const bytes = this.crypto.openText(env, `file:${f.id}:${f.region}`);
          const resealed = JSON.stringify(this.crypto.sealText(bytes, region, `file:${f.id}:${region}`));
          await db.update(s.recordFiles).set({ dataBase64: resealed, region }).where(eq(s.recordFiles.id, f.id));
          continue;
        }
      } catch {
        /* legacy plaintext — just retag */
      }
      await db.update(s.recordFiles).set({ region }).where(eq(s.recordFiles.id, f.id));
    }

    // Retag the rest of the personal rows for the circle.
    await db.update(s.users).set({ region }).where(eq(s.users.id, user.id));
    await db.update(s.persons).set({ region }).where(eq(s.persons.circleId, circleId));
    await db.update(s.circles).set({ region }).where(eq(s.circles.circleId, circleId));
    await db.update(s.organisations).set({ homeRegion: region }).where(eq(s.organisations.id, user.organisationId));
    await db.update(s.connections).set({ region }).where(eq(s.connections.circleId, circleId));

    return { userId: user.id, region };
  }
}
