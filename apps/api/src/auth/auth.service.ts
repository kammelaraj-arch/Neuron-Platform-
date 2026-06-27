import { Injectable, ConflictException, UnauthorizedException, BadRequestException, ForbiddenException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { and, eq, inArray } from 'drizzle-orm';
import { createAccount, accountReference, profileReference, hashToken, effectiveState, transitionRequest } from '@anvaya/domain';
import { ConnectionRequestState } from '@anvaya/contracts';
import type { RegionCode, EnvelopeEnvelope, ConnectionRequestState as ConnReqState } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { GraphRepo } from '../graph/graph-repo';
import { EncryptionService } from '../crypto/encryption.service';
import { KeyService } from '../crypto/key.service';
import { sealedPersonNameColumns, graphNameToken, revealPersonNames, nameString } from '../profile/person-names';
import { regimesFor } from '../db/regime';
import { isLocked as loginLocked, recordFailure, clearAttempts } from '../security/lockout';
import { normalizeEmail, usernameKey, sealedIdentityColumns, revealIdentity } from './identity';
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
  constructor(private readonly router: RegionRouter, private readonly crypto: EncryptionService, private readonly keys: KeyService) {}

  async signup(input: SignupInput): Promise<Principal> {
    const region = input.region;
    // Identity lives in the Common DB (global login); personal data in the country cell.
    const common = this.router.common();
    const db = this.router.db(region);
    // Look up by the blind index (migrated rows) and by plaintext (legacy un-migrated rows).
    const uk = usernameKey(this.crypto, input.email);
    const existing = await common.select({ id: s.users.id }).from(s.users)
      .where(inArray(s.users.username, [uk, input.email, normalizeEmail(input.email)]));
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

    // Personal rows → the home-country cell (residency). The owner authors their own account.
    const by = acct.user.id;
    await db.insert(s.organisations).values({ id: acct.organisation.id, name: acct.organisation.name, homeRegion: region, status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now });
    await db.insert(s.circles).values({ circleId: acct.circle.circleId, organisationId: acct.organisation.id, circleType: 'family', region, status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now });
    const ownerNames = await sealedPersonNameColumns(this.keys, region, acct.ownerPersonId, { displayName: input.displayName, legalFirstName: null, surname: null, maritalName: null });
    await db.insert(s.persons).values({ id: acct.ownerPersonId, circleId: acct.circle.circleId, region, profileRef: profileReference(region), ...ownerNames, mobile: input.mobile ?? null, preferredLanguage: input.preferredLanguage ?? null, attributes: { email: input.email }, compliance: regimesFor(region), status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now });
    await db.insert(s.memberships).values({ id: `m_${rid()}`, personId: acct.ownerPersonId, circleId: acct.circle.circleId, role: 'owner', scope: ['*'], relationship: 'self', since: now, status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now });
    // Identity + routing → the Common DB (global control plane).
    await common.insert(s.users).values({ id: acct.user.id, organisationId: acct.organisation.id, personId: acct.ownerPersonId, accountRef: accountReference(), ...sealedIdentityColumns(this.crypto, acct.user.id, input.email, input.displayName), passwordHash, region, mustChangePassword: input.password === undefined, status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now });
    await common.insert(s.userAccounts).values({ userId: acct.user.id, circleId: acct.circle.circleId, organisationId: acct.organisation.id, personId: acct.ownerPersonId, region, label: orgName, isDefault: true, status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now });

    // Mirror to the knowledge graph — best-effort. Postgres is the source of truth, so a
    // Neo4j hiccup (e.g. still starting up) must never fail a registration.
    try {
      await new GraphRepo(this.router.graph(region)).upsertPerson({ id: acct.ownerPersonId, circleId: acct.circle.circleId, nameToken: graphNameToken(this.crypto, region, input.displayName) });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(`graph mirror skipped for ${acct.ownerPersonId}:`, err instanceof Error ? err.message : err);
    }

    return { userId: acct.user.id, region };
  }

  /** Single global identity lookup in the Common DB (login works for any country account).
   *  Brute-force protected: too many failures for one email triggers a temporary lockout. */
  async login(email: string, password: string): Promise<Principal> {
    const key = (email || '').toLowerCase();
    if (loginLocked(key)) throw new UnauthorizedException('Too many attempts — try again in a few minutes.');
    const common = this.router.common();
    // Look up by blind index (migrated rows) first, then by plaintext (legacy un-migrated rows).
    const uk = usernameKey(this.crypto, email);
    const user = (await common.select().from(s.users)
      .where(inArray(s.users.username, [uk, email, normalizeEmail(email)])))[0];
    if (user && (await bcrypt.compare(password, user.passwordHash))) {
      // A platform admin can HOLD (suspend) an account — block sign-in while it's not active.
      if (user.status && user.status !== 'active') {
        recordFailure(key);
        throw new ForbiddenException('This account has been suspended. Please contact support.');
      }
      clearAttempts(key);
      const patch: Record<string, unknown> = { lastLogin: Date.now() };
      // Lazy migration: seal a legacy row's identity + scrub its plaintext on first login.
      if (!user.emailEnc) Object.assign(patch, sealedIdentityColumns(this.crypto, user.id, email, user.displayName));
      await common.update(s.users).set(patch).where(eq(s.users.id, user.id));
      return { userId: user.id, region: user.region as RegionCode };
    }
    recordFailure(key);
    throw new UnauthorizedException('Invalid email or password');
  }

  /** Control-plane (Common DB) handle: global identity + account→country routing. */
  private common() {
    return this.router.common();
  }

  /** Backfill a default account row for logins created before multi-account existed. */
  private async ensureDefaultAccount(userId: string): Promise<void> {
    const common = this.common();
    const existing = await common.select().from(s.userAccounts).where(eq(s.userAccounts.userId, userId));
    if (existing.length) return;
    const user = (await common.select().from(s.users).where(eq(s.users.id, userId)))[0];
    if (!user?.personId) return;
    // Memberships live in the user's home-country cell.
    const ms = (await this.router.db(user.region as RegionCode).select({ circleId: s.memberships.circleId }).from(s.memberships).where(eq(s.memberships.personId, user.personId)))[0];
    if (!ms) return;
    const ident = revealIdentity(this.crypto, user);
    await common.insert(s.userAccounts).values({
      userId, circleId: ms.circleId, organisationId: user.organisationId, personId: user.personId,
      region: user.region as RegionCode, label: ident.displayName ?? 'My family', isDefault: true,
      status: 'active', createdBy: userId, updatedBy: userId, createdAt: Date.now(), updatedAt: Date.now(),
    }).onConflictDoNothing();
  }

  /** Resolve the caller's ACTIVE account (by session circleId, else their default). */
  async activeAccount(p: Principal): Promise<{ circleId: string; personId: string; region: RegionCode; organisationId: string }> {
    await this.ensureDefaultAccount(p.userId);
    const db = this.common();
    const rows = await db.select().from(s.userAccounts).where(eq(s.userAccounts.userId, p.userId));
    if (!rows.length) throw new UnauthorizedException();
    const row = (p.circleId && rows.find((r) => r.circleId === p.circleId)) || rows.find((r) => r.isDefault) || rows[0]!;
    return { circleId: row.circleId, personId: row.personId, region: row.region as RegionCode, organisationId: row.organisationId };
  }

  /** All accounts this login can switch between. */
  async accounts(p: Principal): Promise<AccountSummary[]> {
    await this.ensureDefaultAccount(p.userId);
    const rows = await this.common().select().from(s.userAccounts).where(eq(s.userAccounts.userId, p.userId));
    return rows.map((r) => ({ circleId: r.circleId, region: r.region as RegionCode, label: r.label, isDefault: r.isDefault }));
  }

  /** Create an additional account in another country, owned by the same login. Personal rows
   *  go to that country's cell; the routing row goes to the Common DB. */
  async addAccount(p: Principal, region: RegionCode, label: string): Promise<Principal> {
    if (!REGIONS.includes(region)) throw new BadRequestException('Unknown region');
    const common = this.common();
    const user = (await common.select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    if (!user) throw new UnauthorizedException();
    const ident = revealIdentity(this.crypto, user);
    const cell = this.router.db(region); // the NEW country's cell
    const now = Date.now();
    const orgId = `org_${rid()}`;
    const circleId = `c_${rid()}`;
    const personId = `p_${rid()}`;
    const by = p.userId;
    await cell.insert(s.organisations).values({ id: orgId, name: label, homeRegion: region, status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now });
    await cell.insert(s.circles).values({ circleId, organisationId: orgId, circleType: 'family', region, status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now });
    const accNames = await sealedPersonNameColumns(this.keys, region, personId, { displayName: ident.displayName, legalFirstName: null, surname: null, maritalName: null });
    await cell.insert(s.persons).values({ id: personId, circleId, region, profileRef: profileReference(region), ...accNames, attributes: { email: ident.email }, compliance: regimesFor(region), status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now });
    await cell.insert(s.memberships).values({ id: `m_${rid()}`, personId, circleId, role: 'owner', scope: ['*'], relationship: 'self', since: now, status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now });
    await common.insert(s.userAccounts).values({ userId: p.userId, circleId, organisationId: orgId, personId, region, label, isDefault: false, status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now });
    // Mirror the new account's owner into the country's knowledge graph (best-effort).
    try {
      await new GraphRepo(this.router.graph(region)).upsertPerson({ id: personId, circleId, nameToken: graphNameToken(this.crypto, region, ident.displayName ?? ident.email) });
    } catch (err) {
      console.warn(`graph mirror skipped for ${personId}:`, err instanceof Error ? err.message : err);
    }
    return { userId: p.userId, region, circleId };
  }

  /** Switch the active account; returns the principal to re-issue the session cookie. */
  async switchAccount(p: Principal, circleId: string): Promise<Principal> {
    const rows = await this.common().select().from(s.userAccounts).where(eq(s.userAccounts.userId, p.userId));
    const row = rows.find((r) => r.circleId === circleId);
    if (!row) throw new BadRequestException('Not one of your accounts');
    return { userId: p.userId, region: row.region as RegionCode, circleId: row.circleId };
  }

  async me(p: Principal): Promise<{ id: string; email: string; displayName: string | null; region: RegionCode; circleId: string | null; personId: string | null }> {
    const user = (await this.common().select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    if (!user) throw new UnauthorizedException();
    const acct = await this.activeAccount(p);
    const ident = revealIdentity(this.crypto, user);
    return { id: user.id, email: ident.email, displayName: ident.displayName, region: acct.region, circleId: acct.circleId, personId: acct.personId };
  }

  /**
   * Move the caller's ACTIVE account to another country — a real CROSS-CELL move: every
   * personal row (org, circle, persons, memberships, connections, records, files) is copied
   * from the old country cell to the new one and deleted from the old, with encrypted records
   * RE-SEALED under the new region's KEK/AAD; the routing row (user_accounts) + the user's
   * region pointer are updated in the Common DB. Returns the new principal so the caller can
   * re-issue the session cookie. (The account switcher is the preferred path; this exists for
   * the Settings "change country" action.)
   */
  async changeRegion(p: Principal, region: RegionCode): Promise<Principal> {
    if (!REGIONS.includes(region)) throw new BadRequestException('Unknown region');
    const acct = await this.activeAccount(p);
    const from = acct.region;
    const circleId = acct.circleId;
    if (region === from) return { userId: p.userId, region, circleId };
    const src = this.router.db(from);
    const dst = this.router.db(region);
    const common = this.common();

    // organisations
    for (const o of await src.select().from(s.organisations).where(eq(s.organisations.id, acct.organisationId))) {
      await dst.insert(s.organisations).values({ ...o, homeRegion: region }).onConflictDoNothing();
      await src.delete(s.organisations).where(eq(s.organisations.id, o.id));
    }
    // circles
    for (const c of await src.select().from(s.circles).where(eq(s.circles.circleId, circleId))) {
      await dst.insert(s.circles).values({ ...c, region }).onConflictDoNothing();
      await src.delete(s.circles).where(eq(s.circles.circleId, c.circleId));
    }
    // persons — re-seal owner-keyed profile data (names + attributes) under the NEW cell's key
    // and AAD (both bind the region), opening the old values with the still-present old-cell key.
    for (const pr of await src.select().from(s.persons).where(eq(s.persons.circleId, circleId))) {
      const owner = { scope: 'person' as const, id: pr.id };
      let namesEnc = pr.namesEnc;
      if (pr.namesEnc) {
        try {
          const plain = await this.keys.openJson<Record<string, unknown>>(pr.namesEnc as EnvelopeEnvelope, from, `person-names:${pr.id}:${from}`);
          namesEnc = await this.keys.sealJson(plain, region, owner, `person-names:${pr.id}:${region}`);
        } catch { /* keep as-is if it can't be opened */ }
      }
      let attributes = pr.attributes;
      const a = pr.attributes as { __sealed?: EnvelopeEnvelope } | null;
      if (a && a.__sealed) {
        try {
          const plain = await this.keys.openJson<Record<string, unknown>>(a.__sealed, from, `person:${pr.id}:${from}`);
          attributes = { __sealed: await this.keys.sealJson(plain, region, owner, `person:${pr.id}:${region}`) };
        } catch { /* keep as-is */ }
      }
      await dst.insert(s.persons).values({ ...pr, namesEnc, attributes, region }).onConflictDoNothing();
      await src.delete(s.persons).where(eq(s.persons.id, pr.id));
    }
    // memberships
    for (const m of await src.select().from(s.memberships).where(eq(s.memberships.circleId, circleId))) {
      await dst.insert(s.memberships).values({ ...m }).onConflictDoNothing();
      await src.delete(s.memberships).where(eq(s.memberships.id, m.id));
    }
    // connections
    for (const c of await src.select().from(s.connections).where(eq(s.connections.circleId, circleId))) {
      await dst.insert(s.connections).values({ ...c, region }).onConflictDoNothing();
      await src.delete(s.connections).where(eq(s.connections.id, c.id));
    }
    // records — re-seal data under the NEW cell's owner key + region AAD. KeyService.openJson
    // routes by envelope scope, so this opens both owner-keyed (circle/person) and legacy
    // region-keyed records; it re-seals under the record's owner in the new cell.
    for (const r of await src.select().from(s.records).where(eq(s.records.circleId, circleId))) {
      let data = r.data;
      const d = r.data as { __sealed?: EnvelopeEnvelope } | null;
      if (d && d.__sealed) {
        try {
          const owner = r.ownerScope === 'person' && r.ownerPersonId ? { scope: 'person' as const, id: r.ownerPersonId } : { scope: 'circle' as const, id: r.circleId };
          const plain = await this.keys.openJson<Record<string, unknown>>(d.__sealed, from, `record:${r.id}:${r.region}`);
          data = { __sealed: await this.keys.sealJson(plain, region, owner, `record:${r.id}:${region}`) };
        } catch { /* keep as-is if it can't be opened */ }
      }
      await dst.insert(s.records).values({ ...r, data, region }).onConflictDoNothing();
      await src.delete(s.records).where(eq(s.records.id, r.id));
    }
    // record files — re-seal bytes under the new region
    for (const f of await src.select().from(s.recordFiles).where(eq(s.recordFiles.circleId, circleId))) {
      let dataBase64 = f.dataBase64;
      try {
        const env = JSON.parse(f.dataBase64) as EnvelopeEnvelope;
        if (env && (env as { key?: unknown }).key) {
          const bytes = this.crypto.openText(env, `file:${f.id}:${f.region}`);
          dataBase64 = JSON.stringify(this.crypto.sealText(bytes, region, `file:${f.id}:${region}`));
        }
      } catch { /* legacy plaintext — copy as-is */ }
      await dst.insert(s.recordFiles).values({ ...f, dataBase64, region }).onConflictDoNothing();
      await src.delete(s.recordFiles).where(eq(s.recordFiles.id, f.id));
    }

    // Control-plane routing (Common DB): retag this account; move the user's pointer if it's
    // their primary person.
    await common.update(s.userAccounts).set({ region }).where(and(eq(s.userAccounts.userId, p.userId), eq(s.userAccounts.circleId, circleId)));
    const user = (await common.select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    if (user?.personId === acct.personId) {
      await common.update(s.users).set({ region }).where(eq(s.users.id, user.id));
    }

    return { userId: p.userId, region, circleId };
  }

  // --- Claim: a managed family member provisions their OWN login from an invite ------------------
  // A guardian/owner invited this person (family.invite → a `claim_managed` connection_request +
  // one-time magic-link token). Here the invitee accepts the link and gets an Account bound to the
  // EXISTING Person — no new person/circle is minted (Principle 0: one human = at most one Account).
  // Cross-region aware: the invite lives in the family's circle region, but the Person may reside in
  // their own country cell; both are located by scanning cells.

  /** Locate a pending claim invite by its magic-link token, scanning every cell (the request lives
   *  in the inviter's circle region). Returns the request row + that region. */
  private async findClaimRequest(token: string): Promise<{ row: typeof s.connectionRequests.$inferSelect; region: RegionCode }> {
    const tokenHash = hashToken(token);
    for (const region of this.router.regions()) {
      const row = (await this.router.db(region).select().from(s.connectionRequests)
        .where(and(eq(s.connectionRequests.tokenHash, tokenHash), eq(s.connectionRequests.kind, 'claim_managed'))))[0];
      if (row) return { row, region };
    }
    throw new BadRequestException('This claim link is invalid or has already been used.');
  }

  /** Find a Person across cells (a cross-region member resides in their own country cell). */
  private async findPersonAcrossCells(id: string): Promise<{ row: typeof s.persons.$inferSelect; region: RegionCode } | undefined> {
    for (const region of this.router.regions()) {
      const row = (await this.router.db(region).select().from(s.persons).where(eq(s.persons.id, id)))[0];
      if (row) return { row, region };
    }
    return undefined;
  }

  /** Read-only invite preview for the public /claim landing: who/what is being claimed. */
  async claimInfo(token: string): Promise<{ personName: string; email: string | null; familyName: string | null }> {
    const { row, region } = await this.findClaimRequest(token);
    const state = effectiveState({ state: row.state as ConnReqState, expiresAt: row.expiresAt }, Date.now());
    if (state !== ConnectionRequestState.pending) {
      throw new BadRequestException(state === ConnectionRequestState.expired
        ? 'This claim link has expired. Ask your family to send a new invitation.'
        : 'This claim link is no longer valid.');
    }
    const found = row.toPersonId ? await this.findPersonAcrossCells(row.toPersonId) : undefined;
    const personName = found ? nameString(await revealPersonNames(this.keys, found.row)) || 'your profile' : 'your profile';
    const email = found ? this.personEmail(found.row) : null;
    // The circle/organisation lives in the invite's (circle) region.
    const circle = (await this.router.db(region).select().from(s.circles).where(eq(s.circles.circleId, row.circleId)))[0];
    const org = circle ? (await this.router.db(region).select().from(s.organisations).where(eq(s.organisations.id, circle.organisationId)))[0] : undefined;
    return { personName, email, familyName: org?.name ?? null };
  }

  private personEmail(person: typeof s.persons.$inferSelect): string | null {
    const fromList = (person.emails ?? [])[0];
    if (fromList) return fromList;
    const attrEmail = (person.attributes as { email?: unknown } | null)?.email;
    return typeof attrEmail === 'string' && attrEmail ? attrEmail : null;
  }

  /**
   * Accept a claim invite and provision the invitee's Account, bound to the EXISTING Person.
   * Steps: validate the token + pending state → locate the Person across cells → enforce
   * Principle 0 (no second account, no existing login for that email) → create the user +
   * user_account in the Common DB pointing at the existing person/circle → raise the Person's
   * assurance to contact_verified + flip hasAccount → mark the request accepted. Returns the
   * Principal so the controller can set the session cookie (auto-login).
   */
  async claimByToken(token: string, password: string): Promise<Principal> {
    if (!password || password.length < 8) throw new BadRequestException('Choose a password of at least 8 characters.');
    const { row, region: circleRegion } = await this.findClaimRequest(token);
    const now = Date.now();
    if (effectiveState({ state: row.state as ConnReqState, expiresAt: row.expiresAt }, now) !== ConnectionRequestState.pending) {
      throw new BadRequestException('This claim link has expired or has already been used.');
    }
    if (!row.toPersonId) throw new BadRequestException('This claim link is not linked to a profile.');
    const found = await this.findPersonAcrossCells(row.toPersonId);
    if (!found) throw new BadRequestException('The profile for this claim no longer exists.');
    const { row: person, region: personRegion } = found;
    if (person.hasAccount) throw new ConflictException('This profile already has an account — please sign in instead.');
    const email = this.personEmail(person);
    if (!email) throw new BadRequestException('This profile has no email address to bind an account to.');

    // Principle 0: one human = at most one Account. Look up any login for this email.
    const common = this.common();
    const uk = usernameKey(this.crypto, email);
    const existingRows = await common.select().from(s.users)
      .where(inArray(s.users.username, [uk, email, normalizeEmail(email)]));
    // A RESERVED, guardian-managed account for THIS person (mustChangePassword, never self-claimed)
    // is the one we claim — set the password and activate self-management on that same row, so no
    // duplicate account is created. A row for a DIFFERENT person means a real human already has an
    // account → refuse (they should sign in / link instead).
    const reserved = existingRows.find((u) => u.personId === person.id && u.mustChangePassword);
    if (!reserved && existingRows.length) throw new ConflictException('An account with this email already exists — please sign in instead.');

    // The Account belongs to the family circle (its region); the Person's personal data stays in
    // their own residency cell and is reached cross-region by the profile/family services.
    const circleDb = this.router.db(circleRegion);
    const circle = (await circleDb.select().from(s.circles).where(eq(s.circles.circleId, row.circleId)))[0];
    if (!circle) throw new BadRequestException('The family for this claim no longer exists.');
    const org = (await circleDb.select().from(s.organisations).where(eq(s.organisations.id, circle.organisationId)))[0];

    const userId = reserved?.id ?? `u_${rid()}`;
    const by = userId;
    const displayName = nameString(await revealPersonNames(this.keys, person)) || email;
    const passwordHash = await bcrypt.hash(password, 10);

    if (reserved) {
      // Claim the reserved account: set a usable password and mark it self-managed.
      await common.update(s.users).set({ passwordHash, mustChangePassword: false, updatedBy: by, updatedAt: now }).where(eq(s.users.id, reserved.id));
    } else {
      await common.insert(s.users).values({
        id: userId, organisationId: circle.organisationId, personId: person.id, accountRef: accountReference(),
        ...sealedIdentityColumns(this.crypto, userId, email, displayName), passwordHash, region: circleRegion,
        mustChangePassword: false, status: 'active', createdBy: by, updatedBy: by, createdAt: now, updatedAt: now,
      });
      await common.insert(s.userAccounts).values({
        userId, circleId: circle.circleId, organisationId: circle.organisationId, personId: person.id,
        region: circleRegion, label: org?.name ?? 'My family', isDefault: true, status: 'active',
        createdBy: by, updatedBy: by, createdAt: now, updatedAt: now,
      });
    }
    // The Person now self-manages, and accepting an emailed link raises identity assurance.
    await this.router.db(personRegion).update(s.persons)
      .set({ hasAccount: true, assuranceLevel: 'contact_verified', updatedBy: by, updatedAt: now })
      .where(eq(s.persons.id, person.id));
    // Close the consent request (guarded transition).
    const next = transitionRequest(effectiveState({ state: row.state as ConnReqState, expiresAt: row.expiresAt }, now), ConnectionRequestState.accepted);
    await circleDb.update(s.connectionRequests)
      .set({ state: next, updatedBy: by, updatedAt: now })
      .where(eq(s.connectionRequests.id, row.id));

    return { userId, region: circleRegion, circleId: circle.circleId };
  }

  /**
   * Provision an Anvaya account for a managed family member, preventing duplicate accounts.
   *
   * Duplicate prevention is keyed on the blind-indexed EMAIL in the global users table:
   *  - no login for that email  → RESERVE a guardian-managed account bound to this person (the
   *    owner already manages the person via the circle; self-management comes later by claiming a
   *    set-password link). Reserving the email makes a second account impossible.
   *  - a login already exists for a DIFFERENT person → a real human is already on Anvaya; we do
   *    NOT create a second account. We raise a `link_account` consent request for them to accept.
   *  - a reserved account already exists for THIS person → idempotent ('already').
   * Returns no_email when the member has no contact to bind to (caller asks for one).
   */
  async provisionManagedAccount(p: Principal, personId: string, shareLevel?: 'basic' | 'full'): Promise<{ status: 'created' | 'already' | 'link_requested' | 'no_email' }> {
    const found = await this.findPersonAcrossCells(personId);
    if (!found) throw new BadRequestException('Member not found.');
    const { row: person, region } = found;
    const email = this.personEmail(person);
    if (!email) return { status: 'no_email' };
    const common = this.common();
    const uk = usernameKey(this.crypto, email);
    const now = Date.now();
    const existing = (await common.select().from(s.users).where(inArray(s.users.username, [uk, email, normalizeEmail(email)])))[0];
    if (existing) {
      if (existing.personId === personId) return { status: 'already' };
      // A real human already holds an account on this email — never duplicate it; ask for consent.
      // The request carries who's asking (fromPersonId → name + photo) and the sharing level the
      // requester offers, so the recipient sees it before accepting.
      const me = (await this.activeAccount(p)).personId;
      await this.router.db(p.region).insert(s.connectionRequests).values({
        id: `cr_${rid()}`, circleId: person.circleId, region: p.region, kind: 'link_account',
        fromPersonId: me, toPersonId: personId, targetCredentialKey: this.crypto.blindIndexPlatform(email),
        shareLevel: shareLevel ?? 'basic',
        state: 'pending', expiresAt: now + 7 * 24 * 3600 * 1000, status: 'active',
        createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
      });
      return { status: 'link_requested' };
    }
    // Reserve the guardian-managed account (no usable password until claimed).
    const circle = (await this.router.db(region).select().from(s.circles).where(eq(s.circles.circleId, person.circleId)))[0];
    const orgId = circle?.organisationId ?? person.circleId;
    const userId = `u_${rid()}`;
    const displayName = nameString(await revealPersonNames(this.keys, person)) || email;
    const passwordHash = await bcrypt.hash(`reserved_${rid()}${rid()}`, 10);
    await common.insert(s.users).values({
      id: userId, organisationId: orgId, personId, accountRef: accountReference(),
      ...sealedIdentityColumns(this.crypto, userId, email, displayName), passwordHash, region,
      mustChangePassword: true, status: 'active', createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
    });
    await common.insert(s.userAccounts).values({
      userId, circleId: person.circleId, organisationId: orgId, personId, region,
      label: displayName, isDefault: true, status: 'active', createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
    });
    return { status: 'created' };
  }

  /** Decrypt a person's sealed attributes (for the photo on a request card). */
  private async openPersonAttrs(person: typeof s.persons.$inferSelect): Promise<Record<string, unknown>> {
    const a = person.attributes as { __sealed?: EnvelopeEnvelope } | null;
    if (a && a.__sealed) {
      try { return await this.keys.openJson<Record<string, unknown>>(a.__sealed, person.region as RegionCode, `person:${person.id}:${person.region}`); }
      catch { return {}; }
    }
    return (person.attributes as Record<string, unknown>) ?? {};
  }

  private async callerEmail(p: Principal): Promise<string | undefined> {
    const user = (await this.common().select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    return user ? revealIdentity(this.crypto, user).email : undefined;
  }

  /** Pending connection requests addressed to the signed-in user (matched by their email's blind
   *  index), with the requester's name + photo + offered sharing level — so they see WHO is asking
   *  before accepting. Scans all cells (a request lives in the requester's circle region). */
  async incomingRequests(p: Principal): Promise<Array<{ id: string; fromName: string; fromPhoto?: string; relationship?: string; shareLevel: string; createdAt: number }>> {
    const email = await this.callerEmail(p);
    if (!email) return [];
    const credKey = this.crypto.blindIndexPlatform(email);
    const now = Date.now();
    const out: Array<{ id: string; fromName: string; fromPhoto?: string; relationship?: string; shareLevel: string; createdAt: number }> = [];
    for (const region of this.router.regions()) {
      const rows = await this.router.db(region).select().from(s.connectionRequests).where(and(
        eq(s.connectionRequests.targetCredentialKey, credKey), eq(s.connectionRequests.kind, 'link_account'),
        eq(s.connectionRequests.status, 'active'), eq(s.connectionRequests.state, 'pending')));
      for (const r of rows) {
        if (r.expiresAt && now >= r.expiresAt) continue;
        const fp = await this.findPersonAcrossCells(r.fromPersonId);
        const fromName = fp ? nameString(await revealPersonNames(this.keys, fp.row)) || 'Someone' : 'Someone';
        let fromPhoto: string | undefined;
        if (fp) { const a = await this.openPersonAttrs(fp.row); if (typeof a.photo === 'string' && a.photo) fromPhoto = a.photo; }
        out.push({ id: r.id, fromName, ...(fromPhoto ? { fromPhoto } : {}), ...(r.relationshipType ? { relationship: r.relationshipType } : {}), shareLevel: r.shareLevel ?? 'basic', createdAt: r.createdAt });
      }
    }
    return out.sort((a, b) => b.createdAt - a.createdAt);
  }

  private async findRequest(id: string): Promise<{ row: typeof s.connectionRequests.$inferSelect; region: RegionCode } | undefined> {
    for (const region of this.router.regions()) {
      const row = (await this.router.db(region).select().from(s.connectionRequests).where(eq(s.connectionRequests.id, id)))[0];
      if (row) return { row, region };
    }
    return undefined;
  }

  /** Accept a connection request addressed to me: confirm the link (the requester's placeholder
   *  for me becomes contact-verified) and close the request. */
  async acceptRequest(p: Principal, id: string): Promise<{ ok: boolean }> {
    const email = await this.callerEmail(p);
    const credKey = email ? this.crypto.blindIndexPlatform(email) : '';
    const found = await this.findRequest(id);
    if (!found) throw new BadRequestException('Request not found.');
    if (found.row.targetCredentialKey !== credKey) throw new ForbiddenException('This request is not addressed to you.');
    const now = Date.now();
    const next = transitionRequest(effectiveState({ state: found.row.state as ConnReqState, expiresAt: found.row.expiresAt }, now), ConnectionRequestState.accepted);
    await this.router.db(found.region).update(s.connectionRequests).set({ state: next, updatedBy: p.userId, updatedAt: now }).where(eq(s.connectionRequests.id, id));
    if (found.row.toPersonId) {
      const ph = await this.findPersonAcrossCells(found.row.toPersonId);
      if (ph) await this.router.db(ph.region).update(s.persons).set({ hasAccount: true, assuranceLevel: 'contact_verified', updatedBy: p.userId, updatedAt: now }).where(eq(s.persons.id, found.row.toPersonId));
    }
    return { ok: true };
  }

  /** Decline a connection request addressed to me. */
  async declineRequest(p: Principal, id: string): Promise<{ ok: boolean }> {
    const email = await this.callerEmail(p);
    const credKey = email ? this.crypto.blindIndexPlatform(email) : '';
    const found = await this.findRequest(id);
    if (!found) throw new BadRequestException('Request not found.');
    if (found.row.targetCredentialKey !== credKey) throw new ForbiddenException('This request is not addressed to you.');
    const now = Date.now();
    const next = transitionRequest(effectiveState({ state: found.row.state as ConnReqState, expiresAt: found.row.expiresAt }, now), ConnectionRequestState.rejected);
    await this.router.db(found.region).update(s.connectionRequests).set({ state: next, updatedBy: p.userId, updatedAt: now }).where(eq(s.connectionRequests.id, id));
    return { ok: true };
  }
}
