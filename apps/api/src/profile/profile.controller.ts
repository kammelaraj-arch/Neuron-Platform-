import { Body, Controller, Get, NotFoundException, Param, Patch, UseGuards } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { EnvelopeEnvelope, RegionCode } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { CircleAccess } from '../access/circle-access';
import type { Principal } from '../auth/auth.service';
import { KeyService } from '../crypto/key.service';
import { EncryptionService } from '../crypto/encryption.service';
import { AuditService } from '../audit/audit.service';
import { AuditOperation } from '@anvaya/contracts';
import { revealIdentity } from '../auth/identity';
import { revealPersonNames, sealedPersonNameColumns, nameString, graphNameToken } from './person-names';
import { GraphRepo } from '../graph/graph-repo';
import { nameDobKey, isMinor, canSeeFullProfile, resolveCrud, SELF_VIEW_AGE } from '@anvaya/domain';
import type { PermissionContext, CrudGrant } from '@anvaya/domain';
import * as s from '../db/schema';

const GUARDIAN_FWD = new Set(['parent_of', 'guardian_of']);
const GUARDIAN_REV = new Set(['child_of', 'ward_of']);
// Sensitive profile attributes withheld in a BASIC (non-full-access) view of another member.
const SENSITIVE_ATTRS = new Set(['dob', 'contacts', 'permanentAddress', 'residentialAddress', 'photos', 'akaNames', 'motherTongue', 'languages']);

// A short, human-readable label for WHY the caller has the permissions they do (shown on the
// profile's "Access & permissions" panel so the rule is transparent, not a black box).
function describePermissionRule(f: { isSelf: boolean; isOwner: boolean; callerIsGuardian: boolean; targetIsMinor: boolean; ageYears: number | null; targetHasAccount: boolean }): string {
  if (f.isSelf) {
    if (!f.targetIsMinor) return 'This is your own profile — you have full control.';
    if ((f.ageYears ?? 0) < SELF_VIEW_AGE) return 'This is your own profile, but as a minor under 12 it is managed by your guardian.';
    return 'This is your own profile — as a minor you can view it and maintain your school information.';
  }
  if (f.targetIsMinor && f.callerIsGuardian) return 'You are a guardian of this minor — you have full control of their data.';
  if (f.isOwner) return f.targetHasAccount ? 'They self-manage their own account — you can view their profile; sensitive records need their consent.' : 'You manage this family member — you have full control of their data.';
  return f.targetHasAccount ? 'They self-manage their own account — you have view-only access (sensitive records are hidden).' : 'You can view this family member’s profile.';
}

interface ProfilePatch {
  displayName?: string; legalFirstName?: string; surname?: string; maritalName?: string;
  attributes?: Record<string, unknown>;
}
type Sealed = { __sealed: EnvelopeEnvelope };
const isSealedAttrs = (a: unknown): a is Sealed =>
  typeof a === 'object' && a !== null && '__sealed' in (a as Record<string, unknown>);

@Controller()
@UseGuards(AuthGuard)
export class ProfileController {
  constructor(private readonly router: RegionRouter, private readonly access: CircleAccess, private readonly keys: KeyService, private readonly crypto: EncryptionService, private readonly audit: AuditService) {}

  // Profile attributes (DOB, contacts, addresses, photo, also-known-as…) are sealed at rest
  // under the PERSON's own key, so a DB leak yields only ciphertext. Backward-compatible: legacy
  // plaintext attributes still read, and are sealed on the next save.
  private async revealAttrs(person: { id: string; region: string; attributes: unknown }): Promise<Record<string, unknown>> {
    if (isSealedAttrs(person.attributes)) {
      try { return await this.keys.openJson<Record<string, unknown>>(person.attributes.__sealed, person.region as RegionCode, `person:${person.id}:${person.region}`); }
      catch { return {}; }
    }
    return (person.attributes as Record<string, unknown>) ?? {};
  }
  private async sealAttrs(attrs: Record<string, unknown>, region: RegionCode, personId: string): Promise<Sealed> {
    return { __sealed: await this.keys.sealJson(attrs, region, { scope: 'person', id: personId }, `person:${personId}:${region}`) };
  }

  // The signed-in user's account summary: user + their person + circle.
  @Get('me')
  async me(@CurrentUser() p: Principal) {
    const db = this.router.db(p.region);
    // Identity is in the Common DB; the person row lives in the country cell.
    const user = (await this.router.common().select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    if (!user) throw new NotFoundException();
    const person = user.personId ? (await db.select().from(s.persons).where(eq(s.persons.id, user.personId)))[0] : undefined;
    const circleId = person?.circleId ?? null;
    // Decrypt the person's sealed profile attributes before returning (the wire shape stays
    // plaintext jsonb; only the at-rest column is ciphertext).
    const revealed = person ? { ...person, ...(await revealPersonNames(this.keys, person)), attributes: await this.revealAttrs(person) } : null;
    const ident = revealIdentity(this.crypto, user);
    return {
      user: { id: user.id, email: ident.email, displayName: ident.displayName, region: p.region, accountRef: user.accountRef ?? null },
      person: revealed,
      circleId,
    };
  }

  // Gather the access FACTS for a person, then let the tested domain policies decide. Returns both
  // whether the caller may see the FULL record (canSeeFullProfile) and the raw facts the CRUD
  // permission model (resolveCrud) needs. Server-side authority — the client only renders it.
  private async accessFacts(p: Principal, callerPersonId: string, person: { id: string; circleId: string; region: string; hasAccount: boolean }, attrs: Record<string, unknown>): Promise<{ isSelf: boolean; targetIsMinor: boolean; ageYears: number | null; callerIsGuardian: boolean; full: boolean }> {
    const isSelf = callerPersonId === person.id;
    const dobMs = typeof attrs.dob === 'string' ? Date.parse(attrs.dob) : NaN;
    const ageYears = Number.isNaN(dobMs) ? null : Math.floor((Date.now() - dobMs) / (365.25 * 24 * 60 * 60 * 1000));
    const targetIsMinor = !Number.isNaN(dobMs) && isMinor(dobMs, Date.now(), person.region as RegionCode);
    // The guardian edge needs a DB hit, and only matters when it could change the answer: another
    // member viewing a MINOR (guardians get full view + full CRUD of the minor's data).
    let callerIsGuardian = false;
    if (!isSelf && targetIsMinor) {
      const edges = await this.router.db(p.region).select().from(s.relationshipEdges)
        .where(and(eq(s.relationshipEdges.circleId, person.circleId), eq(s.relationshipEdges.status, 'active')));
      callerIsGuardian = edges.some((e) =>
        (e.fromPersonId === callerPersonId && e.toPersonId === person.id && GUARDIAN_FWD.has(e.type)) ||
        (e.fromPersonId === person.id && e.toPersonId === callerPersonId && GUARDIAN_REV.has(e.type)));
    }
    const full = canSeeFullProfile({ isSelf, targetHasAccount: person.hasAccount, targetIsMinor, callerIsGuardian });
    return { isSelf, targetIsMinor, ageYears, callerIsGuardian, full };
  }

  // Find a Person across cells (a cross-region family member lives in their own region's cell, not
  // necessarily the caller's). Tries the caller's region first, then the others.
  private async findPerson(p: Principal, id: string): Promise<typeof s.persons.$inferSelect | undefined> {
    const order = [p.region, ...this.router.regions().filter((r) => r !== p.region)];
    for (const region of order) {
      const row = (await this.router.db(region).select().from(s.persons).where(eq(s.persons.id, id)))[0];
      if (row) return row;
    }
    return undefined;
  }

  @Get('persons/:id')
  async getPerson(@CurrentUser() p: Principal, @Param('id') id: string) {
    const person = await this.findPerson(p, id);
    if (!person) throw new NotFoundException();
    await this.access.assertMember(p, person.circleId);
    const names = await revealPersonNames(this.keys, person);
    const attrs = await this.revealAttrs(person);
    const me = await this.access.callerPersonId(p);
    const facts = await this.accessFacts(p, me, person, attrs);
    // Audit a SENSITIVE READ: viewing another person's profile (who saw whose record, when).
    if (me !== person.id) {
      void this.audit.record({ region: person.region as RegionCode, entity: 'persons', operation: AuditOperation.read, rowId: id, changedBy: p.userId });
    }
    const minor = facts.targetIsMinor;
    // Field-level CRUD grant (Stage C): gather the facts, let the tested domain policy (resolveCrud)
    // decide. The 'base' grant covers ordinary categories; 'sensitive' covers higher-sensitivity ones
    // (national IDs, documents, finance, health). The client gates its add/edit/delete UI on these.
    const isOwner = await this.access.isManager(p, person.circleId);
    const ctxBase: PermissionContext = { isSelf: facts.isSelf, isOwner, callerIsGuardian: facts.callerIsGuardian, targetHasAccount: person.hasAccount, targetIsMinor: facts.targetIsMinor, targetAgeYears: facts.ageYears, sensitive: false };
    const permissions: CrudGrant = resolveCrud(ctxBase);
    const sensitivePermissions: CrudGrant = resolveCrud({ ...ctxBase, sensitive: true });
    const permissionRule = describePermissionRule({ ...facts, isOwner, targetHasAccount: person.hasAccount });
    const grant = { permissions, sensitivePermissions, permissionRule };
    if (facts.full) return { ...person, ...names, attributes: attrs, access: 'full', minor, ...grant };
    // BASIC view of another adult member: name + non-sensitive fields only; sensitive ones withheld.
    const basicAttrs = Object.fromEntries(Object.entries(attrs).filter(([k]) => !SENSITIVE_ATTRS.has(k)));
    return { ...person, ...names, maritalName: null, attributes: basicAttrs, access: 'basic', minor, ...grant };
  }

  @Patch('persons/:id')
  async updatePerson(@CurrentUser() p: Principal, @Param('id') id: string, @Body() body: ProfilePatch) {
    // Cross-region: a member's Person may live in another cell (their residency region). Find it,
    // then read/seal/write everything in THAT region so encryption + storage stay in-region.
    const person = await this.findPerson(p, id);
    if (!person) throw new NotFoundException();
    const region = person.region as RegionCode;
    const db = this.router.db(region);
    await this.access.assertManager(p, person.circleId);
    const now = Date.now();
    // Merge onto the DECRYPTED existing attributes, then re-seal under the person's key so the
    // column stays ciphertext at rest (a DB leak yields nothing readable).
    const existingAttrs = await this.revealAttrs(person);
    const mergedAttrs = body.attributes !== undefined ? { ...existingAttrs, ...body.attributes } : existingAttrs;
    // Merge onto the DECRYPTED existing names and re-seal under the person's key (plaintext
    // columns scrubbed). Re-sealing on every save also migrates any legacy plaintext row.
    const existingNames = await revealPersonNames(this.keys, person);
    const mergedNames = {
      displayName: body.displayName !== undefined ? body.displayName : existingNames.displayName,
      legalFirstName: body.legalFirstName !== undefined ? body.legalFirstName : existingNames.legalFirstName,
      surname: body.surname !== undefined ? body.surname : existingNames.surname,
      maritalName: body.maritalName !== undefined ? body.maritalName : existingNames.maritalName,
    };
    await db.update(s.persons).set({
      ...(await sealedPersonNameColumns(this.keys, region, id, mergedNames)),
      ...(body.attributes !== undefined ? { attributes: await this.sealAttrs(mergedAttrs, region, id) } : {}),
      updatedBy: p.userId, updatedAt: now,
    }).where(eq(s.persons.id, id));
    const name = nameString(mergedNames);
    if (name) await new GraphRepo(this.router.graph(region)).upsertPerson({ id, circleId: person.circleId, nameToken: graphNameToken(this.crypto, region, name) });

    // Soft (non-blocking) duplicate signal: warn if ANOTHER profile in the same circle shares
    // this name + date of birth (a likely duplicate of the same person). National-ID matches are
    // hard-blocked elsewhere; this is advisory only.
    const key = nameDobKey(name, typeof mergedAttrs.dob === 'string' ? mergedAttrs.dob : undefined);
    let duplicateWarning: string | undefined;
    if (key) {
      const peers = await db.select().from(s.persons).where(eq(s.persons.circleId, person.circleId));
      for (const q of peers) {
        if (q.id === id) continue;
        const qAttrs = await this.revealAttrs(q);
        const qNames = await revealPersonNames(this.keys, q);
        const qKey = nameDobKey(
          nameString(qNames),
          typeof qAttrs.dob === 'string' ? qAttrs.dob : undefined,
        );
        if (qKey === key) { duplicateWarning = 'Another profile with the same name and date of birth already exists in this family — this may be a duplicate.'; break; }
      }
    }
    return { ok: true, ...(duplicateWarning ? { duplicateWarning } : {}) };
  }
}
